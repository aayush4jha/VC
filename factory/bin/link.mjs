#!/usr/bin/env node
// Pins a firm to a Supabase project you created by hand.
//
//   npm run vc:link -- <slug> --ref <project-ref> [--anon-key <key>] [--service-role-key <key>]
//   npm run vc:link -- <slug> --url https://<ref>.supabase.co …
//   npm run vc:link -- <slug> --local          (development against `supabase start`)
//
// Refuses a project that belongs to another firm or to a protected
// deployment, keys issued for a different project, and re-pinning a firm that
// already has a project (its data lives there) unless --force.

import path from 'node:path';
import { PROJECT_REF, c, decodeJwtPayload, parseArgs, projectRefFromUrl, readEnvFile, runCli, updateEnvFile } from '../lib/util.mjs';
import { readInstanceConfig, writeInstanceConfig } from '../lib/vc-config.mjs';
import { assertProjectAvailable, getInstance, upsertInstance } from '../lib/registry.mjs';
import { reusedProtectedCredentials } from '../lib/protected.mjs';

runCli(async () => {
    const { positional, flags } = parseArgs(process.argv.slice(2));
    const slug = positional[0];
    if (!slug) throw new Error('usage: npm run vc:link -- <slug> --ref <project-ref> [--anon-key K] [--service-role-key K]');
    const inst = getInstance(slug);
    const config = readInstanceConfig(inst.dir);
    const envFile = path.join(inst.dir, '.env.local');

    let ref;
    if (flags.local) ref = 'local';
    else {
        ref = flags.ref ? String(flags.ref).trim() : projectRefFromUrl(flags.url);
        if (!PROJECT_REF.test(ref || '')) throw new Error('Give the project as --ref <20-character ref> or --url https://<ref>.supabase.co');
        assertProjectAvailable(ref, slug);
    }

    if (config.supabaseProjectRef && config.supabaseProjectRef !== ref && !flags.force) {
        throw new Error(`${slug} is already pinned to ${config.supabaseProjectRef}; its data lives there. Pass --force only if you are deliberately moving this firm to a new, empty project.`);
    }

    const updates = {};
    if (ref !== 'local') updates.NEXT_PUBLIC_SUPABASE_URL = `https://${ref}.supabase.co`;
    for (const [flag, envKey, role] of [['anonKey', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon'], ['serviceRoleKey', 'SUPABASE_SERVICE_ROLE_KEY', 'service_role']]) {
        if (!flags[flag]) continue;
        const key = String(flags[flag]).trim();
        const p = decodeJwtPayload(key);
        if (p && p.role !== role) throw new Error(`--${flag.replace(/[A-Z]/g, m => '-' + m.toLowerCase())} is a "${p.role}" key, not ${role}`);
        if (p && ref !== 'local' && p.ref !== ref) throw new Error(`That ${role} key was issued for project ${p.ref}, not ${ref}`);
        if (role === 'anon' && key.startsWith('sb_secret_')) throw new Error('The anon key must not be a secret key');
        updates[envKey] = key;
    }
    const reused = reusedProtectedCredentials(updates);
    if (Object.keys(reused).length) throw new Error(`Refusing credentials of a protected deployment: ${Object.entries(reused).map(([k, v]) => `${k} → ${v}`).join(', ')}`);

    // Keys already in .env.local must agree with the project being pinned.
    const env = { ...readEnvFile(envFile), ...updates };
    for (const key of ['NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) {
        const p = decodeJwtPayload(env[key]);
        if (p?.ref && ref !== 'local' && p.ref !== ref) throw new Error(`.env.local's ${key} belongs to ${p.ref}; pass this project's key with the link`);
    }

    writeInstanceConfig(inst.dir, { ...config, supabaseProjectRef: ref });
    if (Object.keys(updates).length) updateEnvFile(envFile, updates);
    upsertInstance(slug, { supabaseProjectRef: ref === 'local' ? null : ref, supabaseStatus: 'linked' });

    console.log(`${c.green('✔')} ${config.firmName} is pinned to ${ref === 'local' ? 'a local Supabase (development only)' : `project ${ref}`}.`);
    if (!env.NEXT_PUBLIC_SUPABASE_ANON_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
        console.log(`${c.yellow('!')} Add the project's anon and service_role keys to ${path.relative(process.cwd(), envFile)} (or re-run with --anon-key / --service-role-key).`);
    }
    console.log(`Apply the schema if you have not: paste ${path.relative(process.cwd(), path.join(inst.dir, 'supabase', 'bundle.sql'))} into the SQL editor, or run npm run vc:migrate -- ${slug}.`);
});
