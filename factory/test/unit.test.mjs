// The factory's pure pieces: naming, config, env files, imports, protection.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { initials, parseEnv, projectRefFromUrl, slugify, sha256, sqlString, updateEnvFile } from '../lib/util.mjs';
import { buildConfig, parseConfigTs, renderConfigTs, templateConfig, validateConfig } from '../lib/vc-config.mjs';
import { renderFirmSeed } from '../lib/migrations.mjs';
import { ensureImport } from '../lib/template-sync.mjs';
import { fingerprintEnv, reusedProtectedCredentials } from '../lib/protected.mjs';
import { tempDir } from './helpers.mjs';

test('slugs and initials', () => {
    assert.equal(slugify('ABC Ventures'), 'abc-ventures');
    assert.equal(slugify('  Smith & Jones Capital!! '), 'smith-and-jones-capital');
    assert.equal(slugify('Café Partners'), 'cafe-partners');
    assert.equal(initials('ABC Ventures'), 'AV');
    assert.equal(initials('XYZ Capital Partners'), 'XCP');
    assert.equal(initials('XYZ'), 'XYZ');
    assert.equal(initials('Sequoia'), 'SE');
});

test('config: built from a name, validated, and round-tripped through the TypeScript file', () => {
    const c = buildConfig({ firmName: 'ABC Ventures', adminEmail: 'A@ABC.com, b@abc.com', domain: 'abc.com' });
    assert.equal(c.firmSlug, 'abc-ventures');
    assert.deepEqual(c.superAdminEmails, ['a@abc.com', 'b@abc.com']);
    assert.equal(c.pipelineEmail, 'pipeline@abc.com');
    assert.deepEqual(c.investmentEntities, [{ name: 'ABC Ventures', currency: 'INR' }]);
    assert.match(c.organizationId, /^[0-9a-f-]{36}$/);
    assert.equal(c.supabaseProjectRef, null);
    assert.notEqual(buildConfig({ firmName: 'ABC Ventures' }).organizationId, c.organizationId, 'a fresh organization id every time');
    assert.deepEqual(parseConfigTs(renderConfigTs(c)), c);
    assert.deepEqual(parseConfigTs(renderConfigTs(templateConfig())), templateConfig());
});

test('config: refuses what would break or leak', () => {
    assert.throws(() => buildConfig({ firmName: '' }), /firm name is required/);
    assert.throws(() => buildConfig({ firmName: 'A "Quoted" Firm' }), /may not contain quotes/);
    assert.throws(() => buildConfig({ firmName: 'X <script>' }), /angle brackets/);
    assert.throws(() => buildConfig({ firmName: 'Fine', primaryColor: 'red' }), /hex colour/);
    assert.throws(() => buildConfig({ firmName: 'Fine', entities: 'Syndicate' }), /added automatically/);
    assert.throws(() => validateConfig({ ...templateConfig(), supabaseProjectRef: 'https://x.supabase.co' }), /20-character project ref/);
    assert.throws(() => parseConfigTs('export const VC_CONFIG = {};'), /markers are missing/);
});

test('seed SQL escapes every value', () => {
    const c = buildConfig({ firmName: "O'Brien Capital", entities: "O'Brien Fund I" });
    const sql = renderFirmSeed(c).split('\n').filter(l => !l.startsWith('--')).join('\n');
    assert.match(sql, /'O''Brien Capital'/);
    assert.match(sql, /'O''Brien Fund I'/);
    assert.doesNotMatch(sql, /[^']'Brien/, 'no unescaped quote in any statement');
    assert.equal(sqlString("a'b"), "'a''b'");
});

test('env files: parsed tolerantly, updated in place', () => {
    assert.deepEqual(parseEnv('A=1\n# c\nB = "two"\nexport C=3 # trailing\nGMAIL_USER =x@y.z'), { A: '1', B: 'two', C: '3', GMAIL_USER: 'x@y.z' });
    const file = path.join(tempDir(), '.env');
    fs.writeFileSync(file, '# header\nA=1\nB=\n');
    updateEnvFile(file, { B: 'b', C: 'c' });
    assert.equal(fs.readFileSync(file, 'utf8'), '# header\nA=1\nB=b\nC=c\n');
    assert.equal((fs.statSync(file).mode & 0o777).toString(8), '600', 'secrets file is private');
});

test('project refs come only from real project URLs', () => {
    assert.equal(projectRefFromUrl('https://abcdefghijklmnopqrst.supabase.co'), 'abcdefghijklmnopqrst');
    assert.equal(projectRefFromUrl('https://abcdefghijklmnopqrst.supabase.co.evil.com'), null);
    assert.equal(projectRefFromUrl('http://localhost:54321'), null);
    assert.equal(projectRefFromUrl('not a url'), null);
});

test('imports are merged, or placed after the last import', () => {
    assert.equal(ensureImport("import { A } from '@/lib/vc-config';\nx();", ['B'], '@/lib/vc-config'), "import { A, B } from '@/lib/vc-config';\nx();");
    assert.equal(ensureImport("import x from 'x';\nimport {\n  y,\n} from 'y';\ncode();", ['C'], './c'), "import x from 'x';\nimport {\n  y,\n} from 'y';\nimport { C } from './c';\ncode();");
    assert.equal(ensureImport("'use client';\ncode();", ['C'], './c'), "'use client';\nimport { C } from './c';\ncode();");
    assert.equal(ensureImport('import a from "a";\n', ['C'], './c'), 'import a from "a";\nimport { C } from "./c";\n', 'keeps the file\'s quote style');
});

test('protection: fingerprints only secrets, and recognises them anywhere', () => {
    const fp = fingerprintEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', GEMINI_API_KEY: 'gemini-secret-value',
        GOOGLE_REDIRECT_URI: 'http://localhost:3000/api/auth/google/callback', SHORT: 'x',
    });
    assert.deepEqual(fp.projectRefSha256, [sha256('abcdefghijklmnopqrst')]);
    assert.deepEqual(fp.credentialSha256.map(c => c.env).sort(), ['GEMINI_API_KEY', 'NEXT_PUBLIC_SUPABASE_URL']);
    const data = { deployments: [{ label: 'Original', ...fp }] };
    assert.deepEqual(reusedProtectedCredentials({ SOMETHING_ELSE: 'gemini-secret-value' }, data), { SOMETHING_ELSE: 'Original (GEMINI_API_KEY)' });
    assert.deepEqual(reusedProtectedCredentials({ X: 'https://abcdefghijklmnopqrst.supabase.co/rest' }, data), { X: 'Original (Supabase project)' });
    assert.deepEqual(reusedProtectedCredentials({ GEMINI_API_KEY: 'a-different-key' }, data), {});
});
