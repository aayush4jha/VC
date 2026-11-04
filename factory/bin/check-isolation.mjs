#!/usr/bin/env node
// Audits data isolation for every firm, or the ones named.
//
//   npm run vc:check                    every firm, plus cross-firm checks
//   npm run vc:check -- abc-ventures    one firm
//   npm run vc:check -- --live          also probe each live project with its public key
//
// Exits non-zero if anything could let data cross between firms.

import { c, parseArgs, runCli } from '../lib/util.mjs';
import { auditInstances } from '../lib/isolation.mjs';

const icon = { ok: c.green('✔'), warn: c.yellow('!'), error: c.red('✖') };

runCli(async () => {
    const { positional, flags } = parseArgs(process.argv.slice(2));
    const { perInstance, crossFirm } = await auditInstances({ slugs: positional, live: !!flags.live });
    if (!Object.keys(perInstance).length) {
        console.log('No firms to check yet. Create one: npm run create-vc -- "ABC Ventures"');
        return;
    }
    let errors = 0;
    let warnings = 0;
    for (const [slug, results] of Object.entries(perInstance)) {
        console.log(`\n${c.bold(slug)}`);
        for (const r of results) {
            console.log(`  ${icon[r.level]} ${r.message}`);
            if (r.level === 'error') errors++;
            if (r.level === 'warn') warnings++;
        }
    }
    if (crossFirm.length) {
        console.log(`\n${c.bold('Across firms')}`);
        for (const r of crossFirm) {
            console.log(`  ${icon[r.level]} ${r.message}`);
            if (r.level === 'error') errors++;
        }
    }
    console.log(errors
        ? `\n${c.red(`${errors} isolation error(s)`)}, ${warnings} warning(s)`
        : `\n${c.green('Isolation verified')} — ${warnings} warning(s)`);
    process.exitCode = errors ? 1 : 0;
});
