#!/usr/bin/env node
// Applies a firm's pending migrations to its own project.
//
//   SUPABASE_ACCESS_TOKEN=sbp_… npm run vc:migrate -- <slug>
//   npm run vc:migrate -- <slug> --bundle      only rewrite supabase/bundle.sql
//
// Applied versions are recorded where the Supabase CLI keeps them, so
// `supabase db push` agrees afterwards.

import path from 'node:path';
import { c, parseArgs, runCli } from '../lib/util.mjs';
import { readInstanceConfig } from '../lib/vc-config.mjs';
import { assertProjectAvailable, getInstance } from '../lib/registry.mjs';
import { writeBundle } from '../lib/migrations.mjs';
import { applyMigrations } from '../lib/provision.mjs';
import { SupabaseManagementApi } from '../lib/supabase-api.mjs';

runCli(async () => {
    const { positional, flags } = parseArgs(process.argv.slice(2));
    const slug = positional[0];
    if (!slug) throw new Error('usage: npm run vc:migrate -- <slug> [--bundle]');
    const inst = getInstance(slug);
    const config = readInstanceConfig(inst.dir);

    const bundle = writeBundle(inst.dir, config);
    if (flags.bundle) {
        console.log(`${c.green('✔')} ${path.relative(process.cwd(), bundle)} — paste it into ${config.firmName}'s own project's SQL editor.`);
        return;
    }
    const ref = config.supabaseProjectRef;
    if (!ref || ref === 'local') throw new Error(`${slug} is not pinned to a hosted Supabase project. Link one first: npm run vc:link -- ${slug} --ref <ref>`);
    assertProjectAvailable(ref, slug);

    const api = new SupabaseManagementApi({ token: process.env.SUPABASE_ACCESS_TOKEN });
    const { applied, alreadyApplied } = await applyMigrations(api, ref, inst.dir, (m) => console.log(c.dim(m)));
    console.log(`${c.green('✔')} ${applied} migration(s) applied to ${ref}${alreadyApplied ? `; ${alreadyApplied} were already there` : ''}.`);
});
