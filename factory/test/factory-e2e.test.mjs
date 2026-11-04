// End to end: create firms with the real CLI, link them, audit them, and —
// unless VC_SKIP_BUILD=1 — build one, run it, and try to run it wrong.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { FACTORY_DIR, ROOT_DIR, TEMPLATE_DIR, readEnvFile, readJSON, sha256, updateEnvFile, writeJSON } from '../lib/util.mjs';
import { readInstanceConfig } from '../lib/vc-config.mjs';
import { scanForbidden } from '../lib/template-sync.mjs';
import { factory, fakeJwt, fakeRef, tempDir } from './helpers.mjs';

const REF_A = fakeRef('etwoefirma');
const REF_B = fakeRef('etwoefirmb');
const PROTECTED = fakeRef('etwoeprotected');
const LEAKED = 'leaked-credential-of-protected-deployment-0001';

test('the factory, end to end', async (t) => {
    const clients = tempDir();
    const extra = path.join(tempDir(), 'protected.json');
    writeJSON(extra, { deployments: [{ label: 'test-protected', projectRefSha256: [sha256(PROTECTED)], credentialSha256: [{ env: 'GEMINI_API_KEY', sha256: sha256(LEAKED) }] }] });
    const run = (args, env = {}) => factory(args, { clientsDir: clients, env: { VC_EXTRA_PROTECTED_FILE: extra, ...env } });
    t.after(() => fs.rmSync(clients, { recursive: true, force: true }));

    const A = path.join(clients, 'abc-ventures');
    const B = path.join(clients, 'xyz-capital');

    await t.test('creates a firm from just its name', () => {
        const r = run(['factory/bin/create-vc.mjs', 'ABC Ventures', '--admin-email', 'gp@abcventures.com', '--domain', 'abcventures.com',
            '--primary-color', '#0f766e', '--secondary-color', '#14b8a6', '--tagline', 'Backing bold founders', '--support-email', 'hello@abcventures.com', '--no-install']);
        assert.equal(r.status, 0, r.out);
        const c = readInstanceConfig(A);
        assert.equal(c.firmName, 'ABC Ventures');
        assert.equal(c.firmSlug, 'abc-ventures');
        assert.equal(c.shortName, 'AV');
        assert.equal(c.primaryColor, '#0f766e');
        assert.deepEqual(c.superAdminEmails, ['gp@abcventures.com']);
        assert.equal(c.pipelineEmail, 'pipeline@abcventures.com');
        assert.equal(c.supabaseProjectRef, null, 'never pre-pinned to anything');
        const logo = fs.readFileSync(path.join(A, 'public/assets/logo.svg'), 'utf8');
        assert.match(logo, />AV</);
        assert.match(logo, /#0f766e/);
        assert.ok(fs.existsSync(path.join(A, 'src/app/icon.svg')));
        assert.equal(readJSON(path.join(A, 'package.json')).name, 'abc-ventures-platform');
    });

    await t.test('a second firm shares nothing with the first', () => {
        const r = run(['factory/bin/create-vc.mjs', 'XYZ Capital', '--no-install']);
        assert.equal(r.status, 0, r.out);
        const [a, b] = [readInstanceConfig(A), readInstanceConfig(B)];
        assert.notEqual(a.organizationId, b.organizationId);
        const [ea, eb] = [readEnvFile(path.join(A, '.env.local')), readEnvFile(path.join(B, '.env.local'))];
        assert.notEqual(ea.CRON_SECRET, eb.CRON_SECRET);
        assert.notEqual(ea.WHATSAPP_VERIFY_TOKEN, eb.WHATSAPP_VERIFY_TOKEN);
        assert.notEqual(ea.NEXT_PUBLIC_SITE_URL, eb.NEXT_PUBLIC_SITE_URL, 'each runs on its own port');
        assert.equal(eb.NEXT_PUBLIC_SUPABASE_URL, '', 'no Supabase project until it gets its own');
        const pa = readJSON(path.join(A, 'package.json')).scripts.dev;
        const pb = readJSON(path.join(B, 'package.json')).scripts.dev;
        assert.notEqual(pa, pb);
    });

    await t.test('no trace of the original firm in either', () => {
        for (const dir of [A, B]) {
            const hits = scanForbidden(dir, { skip: (rel) => /^(src\/lib\/vc-config\.ts|README\.md)$/.test(rel) });
            assert.deepEqual(hits, []);
        }
    });

    await t.test('refuses bad input and duplicates', () => {
        assert.notEqual(run(['factory/bin/create-vc.mjs', 'ABC Ventures', '--no-install']).status, 0, 'duplicate slug');
        assert.match(run(['factory/bin/create-vc.mjs', 'Colour Co', '--primary-color', 'teal', '--no-install']).out, /hex colour/);
        assert.match(run(['factory/bin/create-vc.mjs', 'Mail Co', '--admin-email', 'not-an-email', '--no-install']).out, /not an email/);
        assert.equal(fs.existsSync(path.join(clients, 'colour-co')), false, 'nothing left behind by a refused create');
    });

    await t.test('links each firm to its own project only', () => {
        const keys = (ref) => ['--anon-key', fakeJwt({ ref, role: 'anon' }), '--service-role-key', fakeJwt({ ref, role: 'service_role' })];
        const ok = run(['factory/bin/link.mjs', 'abc-ventures', '--ref', REF_A, ...keys(REF_A)]);
        assert.equal(ok.status, 0, ok.out);
        assert.equal(readInstanceConfig(A).supabaseProjectRef, REF_A);

        assert.match(run(['factory/bin/link.mjs', 'xyz-capital', '--ref', REF_A]).out, /already belongs to "abc-ventures"/);
        assert.match(run(['factory/bin/link.mjs', 'xyz-capital', '--ref', PROTECTED]).out, /protected deployment/);
        assert.match(run(['factory/bin/link.mjs', 'xyz-capital', '--ref', REF_B, ...keys(REF_A)]).out, /issued for project/);
        assert.match(run(['factory/bin/link.mjs', 'xyz-capital', '--ref', REF_B, '--anon-key', fakeJwt({ ref: REF_B, role: 'service_role' })]).out, /not anon/);
        assert.match(run(['factory/bin/link.mjs', 'abc-ventures', '--ref', REF_B]).out, /already pinned/, 'no silent re-pin');
        assert.equal(readInstanceConfig(B).supabaseProjectRef, null);
    });

    await t.test('the isolation audit passes', () => {
        const r = run(['factory/bin/check-isolation.mjs']);
        assert.equal(r.status, 0, r.out);
    });

    // Each tamper must be caught, and is undone afterwards.
    const tamper = (name, apply, expect) => t.test(`the audit catches ${name}`, () => {
        const undo = apply();
        try {
            const r = run(['factory/bin/check-isolation.mjs']);
            assert.notEqual(r.status, 0, `not caught:\n${r.out}`);
            assert.match(r.out, expect);
        } finally { undo(); }
    });
    const editEnv = (dir, values) => () => {
        const file = path.join(dir, '.env.local');
        const before = fs.readFileSync(file, 'utf8');
        updateEnvFile(file, values);
        return () => fs.writeFileSync(file, before);
    };

    await tamper('a secret shared between firms', editEnv(B, { CRON_SECRET: readEnvFile(path.join(A, '.env.local')).CRON_SECRET }), /same secret value is used by/);
    await tamper('an env pointing at another firm\'s project', editEnv(A, { NEXT_PUBLIC_SUPABASE_URL: `https://${REF_B}.supabase.co` }), /points at/);
    await tamper('a credential reused from a protected deployment', editEnv(B, { GEMINI_API_KEY: LEAKED }), /reuses a credential of test-protected/);
    await tamper('a service-role key in a NEXT_PUBLIC_ variable', editEnv(A, { NEXT_PUBLIC_SUPABASE_ANON_KEY: fakeJwt({ ref: REF_A, role: 'service_role' }) }), /not an anon/);
    await tamper('the service-role key in client code', () => {
        const file = path.join(A, 'src/components/Leak.tsx');
        fs.writeFileSync(file, "'use client';\nexport const k = process.env.SUPABASE_SERVICE_ROLE_KEY;\n");
        return () => fs.rmSync(file);
    }, /client component references SUPABASE_SERVICE_ROLE_KEY/);
    await tamper('a table without row-level security', () => {
        const file = path.join(A, 'supabase/migrations/29990101000000_unsafe.sql');
        fs.writeFileSync(file, 'CREATE TABLE public.unsafe (id int);\n');
        return () => fs.rmSync(file);
    }, /without row-level security: unsafe/);
    await tamper('a policy open to every role', () => {
        const file = path.join(A, 'supabase/migrations/29990101000000_open.sql');
        fs.writeFileSync(file, 'CREATE TABLE public.open_t (id int);\nALTER TABLE public.open_t ENABLE ROW LEVEL SECURITY;\nCREATE POLICY "anyone" ON public.open_t FOR ALL USING (true);\n');
        return () => fs.rmSync(file);
    }, /open to every role/);

    // ── Build and run (slow) ──
    const templateModules = path.join(TEMPLATE_DIR, 'node_modules');
    const skipBuild = process.env.VC_SKIP_BUILD === '1' ? 'VC_SKIP_BUILD=1' : !fs.existsSync(templateModules) && 'template has no node_modules';

    await t.test('a firm builds, passes its own suites, and serves its own brand', { skip: skipBuild, timeout: 900_000 }, async (tt) => {
        try { execFileSync('cp', ['-Rc', templateModules, path.join(A, 'node_modules')]); }
        catch { fs.symlinkSync(templateModules, path.join(A, 'node_modules'), 'dir'); }
        const nextBin = path.join(A, 'node_modules', '.bin', 'next');
        const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' };

        const build = spawnSync(nextBin, ['build'], { cwd: A, env, encoding: 'utf8' });
        assert.equal(build.status, 0, build.stdout + build.stderr);

        const suites = spawnSync('npm', ['test'], { cwd: A, env, encoding: 'utf8' });
        assert.equal(suites.status, 0, suites.stdout.slice(-3000));
        assert.equal((suites.stdout.match(/\d+ passed, 0 failed/g) || []).length, 25, 'all 25 platform suites');

        const self = spawnSync(process.execPath, ['scripts/vc-isolation-check.mjs'], { cwd: A, env, encoding: 'utf8' });
        assert.equal(self.status, 0, self.stdout);
        assert.match(self.stdout, /browser bundle: none of \d+ secret values appear in \.next\/static/);

        // Every page and API route of the original platform is in the build.
        const factoryConfig = readJSON(path.join(FACTORY_DIR, 'factory.config.json'));
        const source = path.resolve(ROOT_DIR, factoryConfig.templateSource);
        const built = new Set(Object.values(readJSON(path.join(A, '.next', 'app-path-routes-manifest.json'))));
        if (fs.existsSync(source)) {
            const routes = execFileSync('git', ['-C', source, 'ls-files', 'src/app'], { encoding: 'utf8' }).split('\n')
                .filter(f => /\/(page\.tsx|route\.ts)$/.test(f))
                .map(f => f.replace(/^src\/app/, '').replace(/\/(page\.tsx|route\.ts)$/, '') || '/');
            const missing = routes.filter(r => !built.has(r));
            assert.deepEqual(missing, [], 'routes of the original missing from the build');
            assert.ok(routes.length >= 85);
        }
        // The bundled middleware (whatever chunks the bundler split it into) carries the guard.
        const manifest = readJSON(path.join(A, '.next', 'server', 'middleware-manifest.json'));
        const mwFiles = Object.values(manifest.middleware || {}).flatMap(m => m.files || []);
        assert.ok(mwFiles.length, 'a middleware is built');
        const mw = mwFiles.map(f => fs.readFileSync(path.join(A, '.next', f), 'utf8')).join('\n');
        assert.match(mw, /failed its data-isolation check/, 'the middleware enforces the guard');

        const port = readJSON(path.join(A, 'package.json')).scripts.start.match(/-p (\d+)/)[1];
        const server = spawn(nextBin, ['start', '-p', port], { cwd: A, env });
        let log = '';
        server.stdout.on('data', d => { log += d; });
        server.stderr.on('data', d => { log += d; });
        tt.after(() => server.kill('SIGTERM'));
        const base = `http://127.0.0.1:${port}`;
        for (let i = 0; i < 120; i++) {
            try { await fetch(`${base}/api/version`); break; } catch { await new Promise(r => setTimeout(r, 500)); }
        }
        const login = await fetch(`${base}/login`, { redirect: 'manual' });
        const html = await login.text();
        assert.equal(login.status, 200, log);
        assert.match(html, /ABC Ventures/);
        assert.match(html, /--primary:#0f766e/);
        assert.match(html, /\/assets\/logo\.svg/);
        assert.match(html, /<title>ABC Ventures — Deal Flow Management<\/title>/);
        assert.doesNotMatch(html, /dholakia/i);
        const api = await fetch(`${base}/api/db`, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
        assert.equal(api.status, 401, 'no session, no data');
        const logo = await fetch(`${base}/assets/logo.svg`);
        assert.equal(logo.status, 200);
    });

    await t.test('the same build will not start against another firm\'s project', { skip: skipBuild, timeout: 120_000 }, () => {
        const nextBin = path.join(A, 'node_modules', '.bin', 'next');
        const r = spawnSync(nextBin, ['start', '-p', '3999'], {
            cwd: A, encoding: 'utf8', timeout: 60_000,
            env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: `https://${REF_B}.supabase.co`, NEXT_PUBLIC_SUPABASE_ANON_KEY: fakeJwt({ ref: REF_B, role: 'anon' }), SUPABASE_SERVICE_ROLE_KEY: fakeJwt({ ref: REF_B, role: 'service_role' }) },
        });
        assert.notEqual(r.status, 0);
        assert.match(r.stdout + r.stderr, /isolation check failed/);
    });

    await t.test('a firm with no project of its own will not build', { skip: skipBuild, timeout: 120_000 }, () => {
        fs.symlinkSync(path.join(A, 'node_modules'), path.join(B, 'node_modules'), 'dir');
        const r = spawnSync(path.join(B, 'node_modules', '.bin', 'next'), ['build'], { cwd: B, encoding: 'utf8', timeout: 90_000, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' } });
        assert.notEqual(r.status, 0);
        assert.match(r.stdout + r.stderr, /not linked to a Supabase project/);
    });
});
