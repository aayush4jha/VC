#!/usr/bin/env node
// Fills a firm's own database with fictional demo data, or removes it again.
//
//   npm run vc:demo-data -- <slug>                  add (or refresh) the demo data
//   npm run vc:demo-data -- <slug> --remove         delete exactly the demo data
//   npm run vc:demo-data -- <slug> --allow-hosted   also allowed on a hosted project
//
// Writes through the firm's own Supabase API with its own service key, after
// the same checks the app makes: the env must point at the project the firm is
// pinned to, and never at a protected one. A hosted (real) project needs
// --allow-hosted, so demo rows cannot land in a live firm's data by accident.

import path from 'node:path';
import { c, parseArgs, projectRefFromUrl, readEnvFile, runCli } from '../lib/util.mjs';
import { readInstanceConfig } from '../lib/vc-config.mjs';
import { getInstance } from '../lib/registry.mjs';
import { isProtectedRef } from '../lib/protected.mjs';
import { FirmRest, addDemoData, removeDemoData } from '../lib/demo-data.mjs';

runCli(async () => {
    const { positional, flags } = parseArgs(process.argv.slice(2));
    const slug = positional[0];
    if (!slug) throw new Error('usage: npm run vc:demo-data -- <slug> [--remove] [--allow-hosted]');
    const inst = getInstance(slug);
    const config = readInstanceConfig(inst.dir);
    const env = readEnvFile(path.join(inst.dir, '.env.local'));
    const url = env.NEXT_PUBLIC_SUPABASE_URL;
    const key = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error(`${slug}'s .env.local has no Supabase URL / service key — provision or link its project first`);

    const pinned = config.supabaseProjectRef;
    if (!pinned) throw new Error(`${slug} is not pinned to a Supabase project`);
    let local = false;
    if (pinned === 'local') {
        if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(url)) throw new Error(`${slug} is pinned to a local Supabase, but its URL is ${url}`);
        local = true;
    } else {
        const ref = projectRefFromUrl(url);
        if (ref !== pinned) throw new Error(`${slug}'s env points at ${ref}, but the firm is pinned to ${pinned}`);
        if (isProtectedRef(ref)) throw new Error(`Refusing: project ${ref} belongs to a protected deployment`);
        if (!flags.allowHosted) {
            throw new Error(`${slug} is on a hosted project (${ref}) — its real database. Pass --allow-hosted to put demo rows there deliberately.`);
        }
    }

    const api = new FirmRest(url, key);
    const where = local ? `its local Supabase (${url})` : `project ${pinned}`;
    if (flags.remove) {
        console.log(`Removing demo data from ${config.firmName}, ${where}…`);
        await removeDemoData(config, api, { log: m => console.log(c.dim(m)) });
        console.log(`${c.green('✔')} Demo data removed. Anything entered by people is untouched.`);
        return;
    }
    console.log(`Adding demo data to ${config.firmName}, ${where}…`);
    const { counts, admins } = await addDemoData(config, api, { log: m => console.log(c.dim(m)) });
    console.log(c.dim(`  ${Object.entries(counts).map(([t, n]) => `${n} ${t}`).join(', ')}`));
    if (!admins) console.log(`${c.yellow('!')} No admin profile yet, so no notifications were added — sign in once as an admin and re-run.`);
    console.log(`${c.green('✔')} ${config.firmName} now has demo data. Every demo row is tagged; remove it all with: npm run vc:demo-data -- ${slug} --remove`);
});
