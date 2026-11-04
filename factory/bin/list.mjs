#!/usr/bin/env node
// Lists every firm the factory has created.

import { c, runCli } from '../lib/util.mjs';
import { loadRegistry, registryFile } from '../lib/registry.mjs';

runCli(async () => {
    const entries = Object.entries(loadRegistry().instances);
    if (!entries.length) {
        console.log(`No firms yet (${registryFile()}). Create one: npm run create-vc -- "ABC Ventures"`);
        return;
    }
    const rows = entries.map(([slug, e]) => [slug, e.firmName, e.supabaseProjectRef || '—', e.supabaseStatus || '', String(e.devPort || ''), e.siteUrl || '']);
    const head = ['slug', 'firm', 'supabase project', 'status', 'port', 'url'];
    const widths = head.map((h, i) => Math.max(h.length, ...rows.map(r => r[i].length)));
    const line = (r) => r.map((v, i) => v.padEnd(widths[i])).join('  ');
    console.log(c.bold(line(head)));
    for (const r of rows) console.log(line(r));
});
