// Provisions a firm's own Supabase project end to end: create it, wait for it,
// fetch its keys, apply the schema, configure auth, and prove the result is
// this firm's and empty.
//
// Resumable: the project ref is pinned into the instance the moment the
// project exists, so a run that fails halfway picks up the same project next
// time instead of creating another.

import path from 'node:path';
import { PROJECT_REF, c, decodeJwtPayload, randomSecret, updateEnvFile } from './util.mjs';
import { readInstanceConfig, writeInstanceConfig } from './vc-config.mjs';
import { assertProjectAvailable, getInstance, upsertInstance } from './registry.mjs';
import { listMigrations, MIGRATION_LEDGER_SQL, recordMigrationSql } from './migrations.mjs';
import { SupabaseManagementApi } from './supabase-api.mjs';

const rowsOf = (result) => (Array.isArray(result) ? result : Array.isArray(result?.result) ? result.result : []);

export async function chooseOrganization(api, requested, log) {
    if (requested) return requested;
    const orgs = await api.listOrganizations();
    if (orgs.length === 1) {
        log(`  using Supabase organization "${orgs[0].name}" (${orgs[0].slug || orgs[0].id})`);
        return orgs[0].slug || orgs[0].id;
    }
    throw new Error(`Your token can see ${orgs.length} Supabase organizations; choose one with --supabase-org <slug>:\n  ${orgs.map(o => `${o.slug || o.id}  (${o.name})`).join('\n  ')}`);
}

/** Applies every migration the project has not recorded yet, each in its own transaction. */
export async function applyMigrations(api, ref, instanceDir, log = () => {}) {
    await api.runQuery(ref, MIGRATION_LEDGER_SQL);
    const applied = new Set(rowsOf(await api.runQuery(ref, 'SELECT version FROM supabase_migrations.schema_migrations;')).map(r => r.version));
    const pending = listMigrations(instanceDir).filter(m => !applied.has(m.version));
    for (const m of pending) {
        try {
            await api.runQuery(ref, `BEGIN;\n${m.sql}\n;\n${recordMigrationSql(m)}\nCOMMIT;`);
        } catch (err) {
            throw new Error(`Migration ${m.file} failed: ${err.message}`);
        }
        log(`  applied ${m.file}`);
    }
    return { applied: pending.length, alreadyApplied: applied.size };
}

/** Asks the new database whose it is, and whether it is empty. */
export async function verifyProvisioned(api, ref, config) {
    const orgs = rowsOf(await api.runQuery(ref, 'SELECT id::text AS id, slug FROM public.organizations ORDER BY slug;'));
    if (orgs.length !== 1 || orgs[0].id !== config.organizationId || orgs[0].slug !== config.firmSlug) {
        throw new Error(`Project ${ref} holds organizations ${JSON.stringify(orgs)}, expected only ${config.firmSlug} (${config.organizationId})`);
    }
    const counts = rowsOf(await api.runQuery(ref, `SELECT
        (SELECT count(*) FROM public.companies)::int AS companies,
        (SELECT count(*) FROM public.profiles)::int AS profiles,
        (SELECT count(*) FROM auth.users)::int AS users;`))[0] || {};
    for (const [k, v] of Object.entries(counts)) {
        if (Number(v) !== 0) throw new Error(`Project ${ref} is not empty: ${v} ${k}`);
    }
    return counts;
}

export async function provisionInstance(slug, opts = {}) {
    const log = opts.log || console.log;
    const api = opts.api || new SupabaseManagementApi({ token: opts.token || process.env.SUPABASE_ACCESS_TOKEN });
    const inst = getInstance(slug);
    const envFile = path.join(inst.dir, '.env.local');
    let config = readInstanceConfig(inst.dir);
    let ref = config.supabaseProjectRef;

    if (ref === 'local') throw new Error(`${slug} is pinned to a local Supabase; provisioning creates hosted projects only`);

    if (ref) {
        assertProjectAvailable(ref, slug);
        log(`Resuming ${config.firmName}: already pinned to project ${ref}`);
    } else {
        const organizationSlug = await chooseOrganization(api, opts.supabaseOrg || process.env.SUPABASE_ORG_SLUG, log);
        const region = opts.region || process.env.SUPABASE_REGION || 'ap-south-1';
        const dbPass = randomSecret(24);
        log(`Creating Supabase project "${config.firmName}" in ${region}…`);
        const project = await api.createProject({ name: config.firmName.slice(0, 60), organizationSlug, dbPass, region });
        ref = project.ref || project.id;
        if (!PROJECT_REF.test(ref || '')) throw new Error(`Supabase returned an unexpected project ref: ${JSON.stringify(project)}`);
        assertProjectAvailable(ref, slug);

        // Pin first, before anything else can fail.
        config = { ...config, supabaseProjectRef: ref };
        writeInstanceConfig(inst.dir, config);
        upsertInstance(slug, { supabaseProjectRef: ref, supabaseStatus: 'creating' });
        updateEnvFile(envFile, { NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`, SUPABASE_DB_PASSWORD: dbPass });
        log(`  ${c.green('✔')} project ${ref} created and pinned to ${slug}`);
    }

    await api.waitForHealthy(ref, { onStatus: s => log(`  status: ${s}`), intervalMs: opts.pollMs ?? 5000 });

    const keys = await api.getApiKeys(ref);
    for (const [label, key, role] of [['anon', keys.anon, 'anon'], ['service', keys.serviceRole, 'service_role']]) {
        const p = decodeJwtPayload(key);
        if (p && (p.ref !== ref || p.role !== role)) throw new Error(`The ${label} key Supabase returned is for ${p.ref}/${p.role}, not ${ref}/${role}`);
    }
    updateEnvFile(envFile, {
        NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: keys.anon,
        SUPABASE_SERVICE_ROLE_KEY: keys.serviceRole,
    });
    log(`  ${c.green('✔')} API keys written to ${path.relative(process.cwd(), envFile)}`);

    const { applied, alreadyApplied } = await applyMigrations(api, ref, inst.dir, (m) => log(c.dim(m)));
    log(`  ${c.green('✔')} schema: ${applied} migrations applied${alreadyApplied ? ` (${alreadyApplied} already present)` : ''}`);

    const siteUrl = (opts.siteUrl || inst.siteUrl || `http://localhost:${inst.devPort}`).replace(/\/+$/, '');
    const allow = [...new Set([siteUrl, `http://localhost:${inst.devPort}`])].map(u => `${u}/**`).join(',');
    const auth = { site_url: siteUrl, uri_allow_list: allow };
    const gid = opts.googleClientId || process.env.GOOGLE_CLIENT_ID_FOR_NEW_FIRM;
    const gsecret = opts.googleClientSecret || process.env.GOOGLE_CLIENT_SECRET_FOR_NEW_FIRM;
    if (gid && gsecret) Object.assign(auth, { external_google_enabled: true, external_google_client_id: gid, external_google_secret: gsecret });
    await api.updateAuthConfig(ref, auth);
    log(`  ${c.green('✔')} auth: site URL ${siteUrl}${gid && gsecret ? ', Google sign-in enabled' : ' (Google sign-in still needs this firm\'s OAuth client — see the README)'}`);

    const counts = await verifyProvisioned(api, ref, config);
    log(`  ${c.green('✔')} verified: the database holds only ${config.firmSlug}'s organization, and ${counts.companies ?? 0} companies, ${counts.profiles ?? 0} profiles, ${counts.users ?? 0} users`);

    upsertInstance(slug, { supabaseProjectRef: ref, supabaseStatus: 'ready', provisionedAt: new Date().toISOString(), siteUrl });
    return { ref, siteUrl };
}
