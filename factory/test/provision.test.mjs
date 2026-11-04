// Provisioning against a stand-in for the Supabase Management API. Its
// database/query endpoint runs on a real throwaway Postgres, so migrations,
// the migration ledger and the post-provision verification all execute.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT_DIR, readEnvFile, sha256, writeJSON } from '../lib/util.mjs';
import { readInstanceConfig } from '../lib/vc-config.mjs';
import { listMigrations } from '../lib/migrations.mjs';
import { Postgres, factory, fakeJwt, fakeRef, findPgBin, tempDir } from './helpers.mjs';

const bin = findPgBin();
const TOKEN = 'sbp_test_token';

function mockManagementApi(pg) {
    const state = { nextRefs: [], creates: 0, authConfig: {}, health: {} };
    const server = http.createServer(async (req, res) => {
        const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
        if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { message: 'bad token' });
        let raw = '';
        for await (const chunk of req) raw += chunk;
        const body = raw ? JSON.parse(raw) : null;
        const url = new URL(req.url, 'http://x');
        const m = url.pathname.match(/^\/v1\/projects\/([a-z0-9]{20})(\/.*)?$/);
        try {
            if (req.method === 'GET' && url.pathname === '/v1/organizations') return send(200, [{ id: 'org-1', slug: 'test-org', name: 'Test Org' }]);
            if (req.method === 'POST' && url.pathname === '/v1/projects') {
                assert.ok(body.name && body.organization_slug && body.db_pass && body.region_selection?.code, 'create body');
                const ref = state.nextRefs.shift();
                state.creates++;
                if (!pg.rows('postgres', `SELECT 1 FROM pg_database WHERE datname = 'p_${ref}'`).length) pg.createDb(`p_${ref}`);
                state.health[ref] = 0;
                return send(201, { id: ref, ref, name: body.name, status: 'COMING_UP', organization_slug: body.organization_slug });
            }
            if (!m) return send(404, { message: 'not found' });
            const [, ref, sub = ''] = m;
            const db = `p_${ref}`;
            if (req.method === 'GET' && sub === '') {
                state.health[ref] = (state.health[ref] ?? 0) + 1;
                return send(200, { ref, status: state.health[ref] > 1 ? 'ACTIVE_HEALTHY' : 'COMING_UP' });
            }
            if (req.method === 'GET' && sub === '/api-keys') {
                return send(200, [
                    { name: 'anon', type: 'legacy', api_key: fakeJwt({ ref, role: 'anon' }) },
                    { name: 'service_role', type: 'legacy', api_key: fakeJwt({ ref, role: 'service_role' }) },
                ]);
            }
            if (req.method === 'POST' && sub === '/database/query') {
                const q = body.query.trim();
                const single = /^select\b/i.test(q) && !q.replace(/;\s*$/, '').includes(';');
                return send(201, single ? pg.rows(db, q) : (pg.psql(db, q), []));
            }
            if (req.method === 'PATCH' && sub === '/config/auth') {
                state.authConfig[ref] = body;
                return send(200, body);
            }
            return send(404, { message: 'not found' });
        } catch (err) {
            return send(400, { message: err.message });
        }
    });
    return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, state, url: `http://127.0.0.1:${server.address().port}` })));
}

/** Async CLI run — the mock lives in this process, so spawnSync would deadlock it. */
function factoryAsync(args, env) {
    return new Promise(resolve => {
        const child = spawn(process.execPath, args, { cwd: ROOT_DIR, env: { ...process.env, NO_COLOR: '1', ...env } });
        let out = '';
        child.stdout.on('data', d => { out += d; });
        child.stderr.on('data', d => { out += d; });
        child.on('close', status => resolve({ status, out }));
    });
}

test('provisioning a firm\'s own Supabase project', { skip: !bin && 'no Postgres binaries found (set PG_BIN)' }, async (t) => {
    const pg = new Postgres(bin).start();
    const api = await mockManagementApi(pg);
    const clients = tempDir();
    const extra = path.join(tempDir(), 'protected.json');
    const PROTECTED = fakeRef('provisionprotect');
    writeJSON(extra, { deployments: [{ label: 'test-protected', projectRefSha256: [sha256(PROTECTED)], credentialSha256: [] }] });
    process.env.VC_CLIENTS_DIR = clients;
    process.env.VC_EXTRA_PROTECTED_FILE = extra;
    t.after(() => { api.server.close(); pg.stop(); fs.rmSync(clients, { recursive: true, force: true }); });

    const { provisionInstance } = await import('../lib/provision.mjs');
    const { SupabaseManagementApi } = await import('../lib/supabase-api.mjs');
    const { loadRegistry } = await import('../lib/registry.mjs');
    const client = new SupabaseManagementApi({ token: TOKEN, baseUrl: api.url });
    const quiet = { api: client, log: () => {}, pollMs: 5 };

    const make = (name) => {
        const r = factory(['factory/bin/create-vc.mjs', name, '--no-install', '--no-provision'], { clientsDir: clients, env: { VC_EXTRA_PROTECTED_FILE: extra } });
        assert.equal(r.status, 0, r.out);
    };

    const REF = fakeRef('provisionfirma');

    await t.test('creates, pins, configures and verifies a new project', async () => {
        make('Alpha Capital');
        api.state.nextRefs.push(REF);
        const { ref } = await provisionInstance('alpha-capital', quiet);
        assert.equal(ref, REF);
        assert.equal(api.state.creates, 1);

        const dir = path.join(clients, 'alpha-capital');
        assert.equal(readInstanceConfig(dir).supabaseProjectRef, REF, 'pinned in vc-config.ts');
        const env = readEnvFile(path.join(dir, '.env.local'));
        assert.equal(env.NEXT_PUBLIC_SUPABASE_URL, `https://${REF}.supabase.co`);
        assert.equal(env.NEXT_PUBLIC_SUPABASE_ANON_KEY, fakeJwt({ ref: REF, role: 'anon' }));
        assert.equal(env.SUPABASE_SERVICE_ROLE_KEY, fakeJwt({ ref: REF, role: 'service_role' }));
        assert.ok(env.SUPABASE_DB_PASSWORD?.length >= 32, 'its own database password');

        const entry = loadRegistry().instances['alpha-capital'];
        assert.equal(entry.supabaseProjectRef, REF);
        assert.equal(entry.supabaseStatus, 'ready');

        const recorded = pg.rows(`p_${REF}`, 'SELECT version FROM supabase_migrations.schema_migrations ORDER BY 1').map(r => r.version);
        assert.deepEqual(recorded, listMigrations(dir).map(m => m.version));
        assert.deepEqual(pg.rows(`p_${REF}`, 'SELECT slug FROM public.organizations'), [{ slug: 'alpha-capital' }]);
        assert.equal(api.state.authConfig[REF].site_url, entry.siteUrl);
        assert.match(api.state.authConfig[REF].uri_allow_list, new RegExp(`${entry.siteUrl}/\\*\\*`));
    });

    await t.test('re-running resumes the same project and applies nothing twice', async () => {
        const before = api.state.creates;
        await provisionInstance('alpha-capital', quiet);
        assert.equal(api.state.creates, before, 'no second project');
        const n = pg.rows(`p_${REF}`, 'SELECT count(*)::int AS n FROM supabase_migrations.schema_migrations')[0].n;
        assert.equal(n, listMigrations(path.join(clients, 'alpha-capital')).length);
    });

    await t.test('refuses a project that already belongs to another firm', async () => {
        make('Beta Partners');
        api.state.nextRefs.push(REF);
        await assert.rejects(provisionInstance('beta-partners', quiet), /already belongs to "alpha-capital"/);
        assert.equal(readInstanceConfig(path.join(clients, 'beta-partners')).supabaseProjectRef, null, 'nothing pinned');
    });

    await t.test('refuses a protected deployment\'s project', async () => {
        api.state.nextRefs.push(PROTECTED);
        await assert.rejects(provisionInstance('beta-partners', quiet), /protected deployment/);
        assert.equal(readInstanceConfig(path.join(clients, 'beta-partners')).supabaseProjectRef, null, 'nothing pinned');
    });

    await t.test('create-vc provisions on its own when a token is available', async () => {
        const ref = fakeRef('provisionfirmg');
        api.state.nextRefs.push(ref);
        const r = await factoryAsync(['factory/bin/create-vc.mjs', 'Gamma Ventures', '--no-install'], {
            VC_CLIENTS_DIR: clients, VC_EXTRA_PROTECTED_FILE: extra, SUPABASE_ACCESS_TOKEN: TOKEN, SUPABASE_API_URL: api.url,
        });
        assert.equal(r.status, 0, r.out);
        assert.match(r.out, /verified: the database holds only gamma-ventures's organization/);
        assert.equal(readInstanceConfig(path.join(clients, 'gamma-ventures')).supabaseProjectRef, ref);
    });

    await t.test('the factory audit passes for the provisioned firms', async () => {
        const r = await factoryAsync(['factory/bin/check-isolation.mjs', 'alpha-capital', 'gamma-ventures'], { VC_CLIENTS_DIR: clients, VC_EXTRA_PROTECTED_FILE: extra });
        assert.equal(r.status, 0, r.out);
        assert.match(r.out, /no shared project, organization id or secret/);
    });
});
