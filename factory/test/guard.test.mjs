// The app-side isolation guard (src/lib/supabase-guard.ts), compiled from the
// template with the template's own TypeScript and exercised rule by rule.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { TEMPLATE_DIR, sha256 } from '../lib/util.mjs';
import { renderConfigTs, templateConfig } from '../lib/vc-config.mjs';
import { protectedRefHashes, loadProtected } from '../lib/protected.mjs';
import { fakeJwt, fakeRef, tempDir } from './helpers.mjs';

const tsPath = path.join(TEMPLATE_DIR, 'node_modules', 'typescript');
const haveTs = fs.existsSync(tsPath);
const require = createRequire(import.meta.url);

const REF_A = fakeRef('guardfirma');
const REF_B = fakeRef('guardfirmb');
const PROTECTED = fakeRef('guardprotected');
const ORG = '3f2b6c1e-9a7d-4e5f-8b1c-2d3e4f5a6b7c';

/** Compiles the guard against a given pinned project; returns the module. */
function loadGuard(pinned) {
    const ts = require(tsPath);
    const out = tempDir('vc-guard-');
    const compile = (src) => ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const config = { ...templateConfig(), firmName: 'Guard Firm', firmSlug: 'guard-firm', organizationId: ORG, supabaseProjectRef: pinned };
    fs.writeFileSync(path.join(out, 'vc-config.js'), compile(renderConfigTs(config)));
    fs.writeFileSync(path.join(out, 'supabase-guard.js'), compile(fs.readFileSync(path.join(TEMPLATE_DIR, 'src/lib/supabase-guard.ts'), 'utf8')));
    fs.writeFileSync(path.join(out, 'protected-projects.json'), JSON.stringify({ projectRefSha256: [sha256(PROTECTED)] }));
    return require(path.join(out, 'supabase-guard.js'));
}

const env = (ref, over = {}) => ({
    NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: fakeJwt({ ref, role: 'anon' }),
    SUPABASE_SERVICE_ROLE_KEY: fakeJwt({ ref, role: 'service_role' }),
    NODE_ENV: 'production',
    ...over,
});

test('supabase-guard', { skip: !haveTs && 'template has no node_modules (npm ci in vc-platform-template)' }, async (t) => {
    const g = loadGuard(REF_A);

    await t.test('its own project, with its own keys, passes', async () => {
        const r = await g.checkSupabaseIsolation(env(REF_A), { server: true });
        assert.deepEqual(r.problems, []);
        assert.equal(r.projectRef, REF_A);
    });

    await t.test('an instance with no pinned project refuses to run', async () => {
        const r = await loadGuard(null).checkSupabaseIsolation(env(REF_A), { server: true });
        assert.ok(r.problems.some(p => /not linked/.test(p)), r.problems.join('\n'));
    });

    await t.test('another firm\'s project URL is refused', async () => {
        const r = await g.checkSupabaseIsolation(env(REF_B), { server: true });
        assert.equal(r.ok, false);
        assert.ok(r.problems.some(p => p.includes(`points at project ${REF_B}`)));
    });

    await t.test('keys issued for another project are refused', async () => {
        const r = await g.checkSupabaseIsolation(env(REF_A, {
            NEXT_PUBLIC_SUPABASE_ANON_KEY: fakeJwt({ ref: REF_B, role: 'anon' }),
            SUPABASE_SERVICE_ROLE_KEY: fakeJwt({ ref: REF_B, role: 'service_role' }),
        }), { server: true });
        assert.ok(r.problems.some(p => /ANON_KEY was issued for project/.test(p)));
        assert.ok(r.problems.some(p => /SERVICE_ROLE_KEY was issued for project/.test(p)));
    });

    await t.test('a service-role or secret key in a NEXT_PUBLIC_ variable is refused', async () => {
        const jwt = await g.checkSupabaseIsolation(env(REF_A, { NEXT_PUBLIC_SUPABASE_ANON_KEY: fakeJwt({ ref: REF_A, role: 'service_role' }) }), { server: false });
        assert.ok(jwt.problems.some(p => /"service_role" key/.test(p)));
        const secret = await g.checkSupabaseIsolation(env(REF_A, { NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_secret_abc123' }), { server: false });
        assert.ok(secret.problems.some(p => /holds a secret key/.test(p)));
    });

    await t.test('a service key that is not one is refused', async () => {
        const same = env(REF_A);
        same.SUPABASE_SERVICE_ROLE_KEY = same.NEXT_PUBLIC_SUPABASE_ANON_KEY;
        const r = await g.checkSupabaseIsolation(same, { server: true });
        assert.ok(r.problems.some(p => /same value as the anon key/.test(p)));
        assert.ok(r.problems.some(p => /"anon" key, not service_role/.test(p)));
    });

    await t.test('a protected project is refused — by URL, by key, or by pin', async () => {
        const byUrl = await g.checkSupabaseIsolation(env(PROTECTED), { server: true });
        assert.ok(byUrl.problems.some(p => /protected deployment/.test(p)));
        const byKey = await g.checkSupabaseIsolation(env(REF_A, { NEXT_PUBLIC_SUPABASE_ANON_KEY: fakeJwt({ ref: PROTECTED, role: 'anon' }) }), { server: false });
        assert.ok(byKey.problems.some(p => /protected deployment/.test(p)));
        const pinned = await loadGuard(PROTECTED).checkSupabaseIsolation(env(PROTECTED), { server: true });
        assert.equal(pinned.ok, false, 'even an instance pinned to it, with matching keys, is refused');
        assert.ok(pinned.problems.some(p => /protected deployment/.test(p)));
    });

    await t.test('a missing environment is refused, never defaulted', async () => {
        const r = await g.checkSupabaseIsolation({ NODE_ENV: 'production' }, { server: true });
        assert.ok(r.problems.some(p => /NEXT_PUBLIC_SUPABASE_URL is not set/.test(p)));
        assert.ok(r.problems.some(p => /SUPABASE_SERVICE_ROLE_KEY is not set/.test(p)));
    });

    await t.test('a client cannot be constructed for another project', () => {
        assert.doesNotThrow(() => g.assertSupabaseTarget(`https://${REF_A}.supabase.co`));
        assert.throws(() => g.assertSupabaseTarget(`https://${REF_B}.supabase.co`), /pinned to/);
        assert.throws(() => g.assertSupabaseTarget(undefined), /pinned to/);
        assert.throws(() => loadGuard(null).assertSupabaseTarget(`https://${REF_A}.supabase.co`), /not linked/);
    });

    await t.test('a local Supabase is for development only', async () => {
        const local = loadGuard('local');
        const dev = await local.checkSupabaseIsolation({ ...env(REF_A), NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321', NODE_ENV: 'development' }, { server: false });
        assert.deepEqual(dev.problems, []);
        const prod = await local.checkSupabaseIsolation({ ...env(REF_A), NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321' }, { server: false });
        assert.ok(prod.problems.some(p => /only be used in development/.test(p)));
        const hosted = await local.checkSupabaseIsolation({ ...env(REF_A), NODE_ENV: 'development' }, { server: false });
        assert.ok(hosted.problems.some(p => /pinned to a local Supabase/.test(p)));
    });

    await t.test('the database is asked whose it is', async () => {
        const realFetch = globalThis.fetch;
        const respond = (status, body) => { globalThis.fetch = async () => new Response(JSON.stringify(body), { status }); };
        try {
            respond(200, [{ id: ORG, slug: 'guard-firm' }]);
            assert.equal((await g.verifyDatabaseIdentity(env(REF_A))).status, 'match');
            respond(200, []);
            assert.equal((await g.verifyDatabaseIdentity(env(REF_A))).status, 'empty');
            respond(200, [{ id: '9d1c2b3a-0000-4000-8000-000000000001', slug: 'another-firm' }]);
            const other = await g.verifyDatabaseIdentity(env(REF_A));
            assert.equal(other.status, 'mismatch');
            assert.match(other.detail, /another-firm/);
            respond(200, [{ id: ORG, slug: 'renamed' }]);
            assert.equal((await g.verifyDatabaseIdentity(env(REF_A))).status, 'mismatch');
            respond(404, { message: 'relation does not exist' });
            assert.equal((await g.verifyDatabaseIdentity(env(REF_A))).status, 'unknown');
            globalThis.fetch = async () => { throw new Error('getaddrinfo ENOTFOUND'); };
            assert.equal((await g.verifyDatabaseIdentity(env(REF_A))).status, 'unknown');
        } finally {
            globalThis.fetch = realFetch;
        }
    });

    await t.test('the shipped app lists every project the factory protects', () => {
        const shipped = JSON.parse(fs.readFileSync(path.join(TEMPLATE_DIR, 'src/lib/protected-projects.json'), 'utf8')).projectRefSha256;
        const factory = [...protectedRefHashes(loadProtected())];
        assert.ok(factory.length >= 1, 'the factory protects at least the original platform');
        assert.deepEqual([...shipped].sort(), [...factory].sort());
    });
});
