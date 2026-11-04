#!/usr/bin/env node
// Creates (or resumes) a firm's own Supabase project via the Management API.
//
//   SUPABASE_ACCESS_TOKEN=sbp_… npm run vc:provision -- <slug> \
//       [--supabase-org <org-slug>] [--region ap-south-1] [--site-url https://…] \
//       [--google-client-id … --google-client-secret …]

import { c, parseArgs, runCli } from '../lib/util.mjs';
import { provisionInstance } from '../lib/provision.mjs';

runCli(async () => {
    const { positional, flags } = parseArgs(process.argv.slice(2));
    const slug = positional[0];
    if (!slug) throw new Error('usage: npm run vc:provision -- <slug> [--supabase-org <slug>] [--region <code>]');
    const { ref, siteUrl } = await provisionInstance(slug, {
        supabaseOrg: flags.supabaseOrg, region: flags.region, siteUrl: flags.siteUrl,
        googleClientId: flags.googleClientId, googleClientSecret: flags.googleClientSecret,
    });
    console.log(`\n${c.green('✔')} ${slug} has its own Supabase project ${ref}. Run it: cd vc-clients/${slug} && npm run dev  →  ${siteUrl}`);
});
