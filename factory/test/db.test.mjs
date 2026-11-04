// The database a firm gets: built from its migrations on an empty Postgres
// with Supabase's roles and schemas, then checked for what it contains, who
// can read it, and how its structure compares with the original platform's.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FACTORY_DIR, ROOT_DIR, TEMPLATE_DIR, readJSON } from '../lib/util.mjs';
import { readInstanceConfig } from '../lib/vc-config.mjs';
import { BUNDLE_FILE, MIGRATIONS_DIR, firmDefaults, listMigrations } from '../lib/migrations.mjs';
import { FORBIDDEN } from '../template/transforms.mjs';
import { Postgres, factory, findPgBin, tempDir } from './helpers.mjs';

const bin = findPgBin();
const MEMBER = '11111111-1111-4111-8111-111111111111';
const STRANGER = '22222222-2222-4222-8222-222222222222';

test('a firm\'s database', { skip: !bin && 'no Postgres binaries found (set PG_BIN)' }, async (t) => {
    const pg = new Postgres(bin).start();
    t.after(() => pg.stop());

    const clients = tempDir();
    t.after(() => fs.rmSync(clients, { recursive: true, force: true }));
    const created = factory(['factory/bin/create-vc.mjs', "O'Neill & Orbit Capital", '--admin-email', 'gp@orbit.vc', '--entities', 'Orbit Fund I,Orbit LLP', '--no-install'], { clientsDir: clients });
    assert.equal(created.status, 0, created.out);
    const dir = path.join(clients, 'o-neill-and-orbit-capital');
    const config = readInstanceConfig(dir);
    const org = config.organizationId;
    const migrations = listMigrations(dir);

    const asRole = (db, role, sub, sql) => pg.psql(db, `BEGIN; SET LOCAL ROLE ${role};${sub ? ` SET LOCAL "request.jwt.claim.sub" = '${sub}';` : ''} ${sql}; ROLLBACK;`);
    const publicTables = (db) => pg.rows(db, `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`).map(r => r.tablename);

    await t.test('every migration applies to an empty database, one file at a time', () => {
        pg.createDb('firm');
        for (const m of migrations) pg.psql('firm', null, { file: path.join(dir, MIGRATIONS_DIR, m.file) });
        assert.ok(migrations.length >= 50, `only ${migrations.length} migrations`);
    });

    await t.test('the bundle applies as one transaction and records every version', () => {
        pg.createDb('bundle');
        pg.psql('bundle', null, { file: path.join(dir, BUNDLE_FILE) });
        const recorded = pg.rows('bundle', 'SELECT version FROM supabase_migrations.schema_migrations ORDER BY 1').map(r => r.version);
        assert.deepEqual(recorded, migrations.map(m => m.version));
        assert.deepEqual(publicTables('bundle'), publicTables('firm'));
    });

    await t.test('it starts empty: only this firm\'s organization and workflow defaults', () => {
        const d = firmDefaults();
        const reasons = Object.values(d.rejectionReasons).flat().length;
        const expected = {
            organizations: 1, pipeline_stages: d.pipelineStages.length, industries: d.industries.length,
            rejection_reason_categories: Object.keys(d.rejectionReasons).length, rejection_sub_reasons: reasons,
            investment_vehicles: config.investmentEntities.length + 1, investment_instruments: d.investmentInstruments.length,
        };
        for (const table of publicTables('firm')) {
            const n = Number(pg.psql('firm', `SELECT count(*) FROM public.${table};`));
            assert.equal(n, expected[table] ?? 0, `${table} has ${n} rows`);
        }
        assert.equal(Number(pg.psql('firm', 'SELECT count(*) FROM auth.users;')), 0);
        const [o] = pg.rows('firm', 'SELECT id::text AS id, name, slug FROM public.organizations');
        assert.deepEqual(o, { id: org, name: config.firmName, slug: config.firmSlug });
        const vehicles = pg.rows('firm', 'SELECT name FROM public.investment_vehicles ORDER BY name').map(r => r.name);
        assert.deepEqual(vehicles, ['Orbit Fund I', 'Orbit LLP', 'Syndicate']);
        const orgIds = pg.rows('firm', `SELECT DISTINCT organization_id::text AS o FROM public.pipeline_stages
            UNION SELECT DISTINCT organization_id::text FROM public.industries
            UNION SELECT DISTINCT organization_id::text FROM public.investment_vehicles`).map(r => r.o);
        assert.deepEqual(orgIds, [org], 'every seeded row belongs to this firm');
    });

    await t.test('no name, id or record of the original firm is in the data', () => {
        const dump = pg.psql('firm', `SELECT string_agg(t::text, E'\\n') FROM (
            SELECT row_to_json(o)::text AS t FROM public.organizations o
            UNION ALL SELECT row_to_json(s)::text FROM public.pipeline_stages s
            UNION ALL SELECT row_to_json(i)::text FROM public.industries i
            UNION ALL SELECT row_to_json(r)::text FROM public.rejection_reason_categories r
            UNION ALL SELECT row_to_json(r)::text FROM public.rejection_sub_reasons r
            UNION ALL SELECT row_to_json(v)::text FROM public.investment_vehicles v
            UNION ALL SELECT row_to_json(v)::text FROM public.investment_instruments v
            UNION ALL SELECT row_to_json(d)::text FROM public.deal_source_names d) x;`);
        for (const rx of FORBIDDEN) assert.ok(!rx.test(dump), `data matches ${rx}`);
        assert.equal(Number(pg.psql('firm', 'SELECT count(*) FROM public.deal_source_names;')), 0, 'no named deal-source contacts');
    });

    await t.test('every public table has row-level security on', () => {
        const off = pg.rows('firm', `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity`);
        assert.deepEqual(off, []);
    });

    await t.test('no policy lets every role in unconditionally', () => {
        const open = pg.rows('firm', `SELECT tablename, policyname, roles::text FROM pg_policies
            WHERE schemaname = 'public' AND (qual = 'true' OR with_check = 'true') AND NOT (roles = '{service_role}')`);
        assert.deepEqual(open, []);
    });

    await t.test('the storage bucket exists and is private', () => {
        assert.deepEqual(pg.rows('firm', 'SELECT id, public FROM storage.buckets'), [{ id: 'company-documents', public: false }]);
    });

    // Rows the probes try to reach: a member's profile, a company, the member's
    // Google tokens, a booking link, an audit entry and a notification.
    const seedProbeData = (db, orgId) => pg.psql(db, `
        INSERT INTO public.organizations (id, name, slug) VALUES ('${orgId}', 'Probe Org', 'probe-org') ON CONFLICT (id) DO NOTHING;
        INSERT INTO auth.users (id, email) VALUES ('${MEMBER}', 'member@orbit.vc');
        INSERT INTO public.profiles (id, email, name, role, organization_id) VALUES ('${MEMBER}', 'member@orbit.vc', 'M', 'analyst', '${orgId}')
            ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
        INSERT INTO public.companies (organization_id, company_name, founder_name) VALUES ('${orgId}', 'Probe Co', 'F');
        INSERT INTO public.google_tokens (user_id, organization_id, access_token, refresh_token) VALUES ('${MEMBER}', '${orgId}', 'access', 'refresh');
        INSERT INTO public.booking_tokens (token, user_id) VALUES ('probe-token', '${MEMBER}');
        INSERT INTO public.audit_logs (action) VALUES ('probe');
        INSERT INTO public.notifications (user_id, type, title, message) VALUES ('${MEMBER}', 'comment', 't', 'm');`);

    await t.test('the public anon key reads nothing and cannot write notifications', () => {
        seedProbeData('firm', org);
        for (const table of publicTables('firm')) {
            assert.equal(asRole('firm', 'anon', null, `SELECT count(*) FROM public.${table}`), '0', `anon can read ${table}`);
        }
        assert.throws(() => asRole('firm', 'anon', null, `INSERT INTO public.notifications (user_id, type, title, message) VALUES ('${MEMBER}', 'comment', 'x', 'x')`),
            /row-level security/);
    });

    await t.test('a signed-in stranger with no profile reads nothing', () => {
        for (const table of publicTables('firm')) {
            assert.equal(asRole('firm', 'authenticated', STRANGER, `SELECT count(*) FROM public.${table}`), '0', `a stranger can read ${table}`);
        }
    });

    await t.test('a member still reads their own firm\'s data (behaviour preserved)', () => {
        assert.equal(asRole('firm', 'authenticated', MEMBER, 'SELECT count(*) FROM public.companies'), '1');
        assert.equal(asRole('firm', 'authenticated', MEMBER, 'SELECT count(*) FROM public.organizations'), '1');
        assert.equal(asRole('firm', 'authenticated', MEMBER, 'SELECT count(*) FROM public.pipeline_stages'), String(firmDefaults().pipelineStages.length));
        assert.equal(asRole('firm', 'authenticated', MEMBER, 'SELECT count(*) FROM public.notifications'), '1');
        assert.equal(asRole('firm', 'authenticated', MEMBER, 'SELECT count(*) FROM public.google_tokens'), '0', 'tokens are service-role only');
        assert.equal(asRole('firm', 'service_role', null, 'SELECT count(*) FROM public.google_tokens'), '1');
    });

    await t.test('signing up does not make anyone a member', () => {
        pg.psql('firm', `INSERT INTO auth.users (id, email) VALUES ('${STRANGER}', 'stranger@gmail.com');`);
        assert.equal(pg.psql('firm', `SELECT count(*) FROM public.profiles WHERE id = '${STRANGER}';`), '0');
        assert.equal(pg.psql('firm', `SELECT count(*) FROM pg_trigger WHERE tgname = 'on_auth_user_created';`), '0');
    });

    await t.test('two firms\' seeds share nothing', () => {
        const other = factory(['factory/bin/create-vc.mjs', 'Second Firm', '--no-install'], { clientsDir: clients });
        assert.equal(other.status, 0, other.out);
        const otherDir = path.join(clients, 'second-firm');
        pg.createDb('second');
        pg.psql('second', null, { file: path.join(otherDir, BUNDLE_FILE) });
        const otherOrg = pg.rows('second', 'SELECT id::text AS id, slug FROM public.organizations');
        assert.equal(otherOrg.length, 1);
        assert.notEqual(otherOrg[0].id, org);
        assert.equal(otherOrg[0].slug, 'second-firm');
    });

    // ── Against the original platform's own SQL ──
    const factoryConfig = readJSON(path.join(FACTORY_DIR, 'factory.config.json'));
    const source = path.resolve(ROOT_DIR, factoryConfig.templateSource);
    const manifest = readJSON(path.join(TEMPLATE_DIR, '.template-manifest.json'));
    const originals = Object.keys(manifest.migrations).map(name => path.join(source, 'supabase', `${name}.sql`));
    const haveSource = originals.every(f => fs.existsSync(f));

    await t.test('structure is the original\'s, except the declared hardening', { skip: !haveSource && 'original platform source not present' }, () => {
        pg.createDb('original');
        // The original's own files, read in place and applied in the same order.
        for (const file of originals) pg.psql('original', null, { file });
        pg.createDb('structure');
        for (const m of migrations.filter(m => !m.file.endsWith('_vc_firm_seed.sql'))) pg.psql('structure', null, { file: path.join(dir, MIGRATIONS_DIR, m.file) });

        // pg_dump 17.6+ wraps its output in \restrict / \unrestrict with a random key.
        const statements = (sql) => new Set(sql.split(/;\s*\n/)
            .map(s => s.replace(/^--.*$/gm, '').replace(/^\\(un)?restrict .*$/gm, '').replace(/\s+/g, ' ').trim()).filter(Boolean));
        const orig = statements(pg.dumpSchema('original'));
        const mine = statements(pg.dumpSchema('structure'));
        const onlyOriginal = [...orig].filter(s => !mine.has(s)).sort();
        const onlyTemplate = [...mine].filter(s => !orig.has(s)).sort();

        const hardened = [
            ['audit_logs', 'Service role full access on audit_logs'], ['booking_tokens', 'Service role full access on booking_tokens'],
            ['company_feedback', 'Service role full access on company_feedback'], ['company_notes', 'Service role full access on company_notes'],
            ['company_scores', 'Service role full access on company_scores'], ['google_tokens', 'Service role full access on google_tokens'],
            ['ingested_emails', 'Authenticated users can insert ingested emails'], ['notifications', 'System can insert notifications'],
        ];
        assert.equal(onlyTemplate.length, hardened.length, `unexpected template-only statements:\n${onlyTemplate.join('\n')}`);
        for (const [table, name] of hardened) {
            const head = `CREATE POLICY "${name}" ON public.${table} (FOR [A-Z]+ )?`;
            assert.ok(onlyTemplate.some(s => new RegExp(`^${head}TO service_role `).test(s)), `${name} not scoped to service_role`);
            assert.ok(onlyOriginal.some(s => new RegExp(`^${head}(USING|WITH CHECK) `).test(s)), `${name} missing from the original`);
        }
        const rest = onlyOriginal.filter(s => !s.startsWith('CREATE POLICY'));
        assert.equal(rest.length, 1, `unexpected original-only statements:\n${rest.join('\n')}`);
        assert.match(rest[0], /^CREATE FUNCTION public\.handle_new_user\(\)/);
    });

    await t.test('the original\'s gaps are real (what the hardening closes)', { skip: !haveSource && 'original platform source not present' }, () => {
        seedProbeData('original', '00000000-0000-0000-0000-000000000001');
        // With no role on the policy, the public anon key reads stored Google OAuth tokens.
        assert.equal(asRole('original', 'anon', null, 'SELECT count(*) FROM public.google_tokens'), '1');
        assert.equal(asRole('original', 'anon', null, 'SELECT count(*) FROM public.booking_tokens'), '1');
        // And any new auth user is handed a profile — membership — by the trigger.
        pg.psql('original', `INSERT INTO auth.users (id, email) VALUES ('${STRANGER}', 'stranger@gmail.com');`);
        assert.equal(pg.psql('original', `SELECT count(*) FROM public.profiles WHERE id = '${STRANGER}';`), '1');
    });
});
