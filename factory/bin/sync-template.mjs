#!/usr/bin/env node
// Re-derives vc-platform-template/ from the original platform's current git
// HEAD, applying factory/template/transforms.mjs and overlay/.
//
//   npm run template:sync                 from the source in factory/factory.config.json
//   npm run template:sync -- --source <app dir> [--force]
//
// The source is only read. Run it whenever the original gains features you
// want new firms to have; existing firms are not touched.

import path from 'node:path';
import { FACTORY_DIR, ROOT_DIR, c, parseArgs, readJSON, runCli } from '../lib/util.mjs';
import { syncTemplate } from '../lib/template-sync.mjs';

runCli(async () => {
    const { flags } = parseArgs(process.argv.slice(2));
    const factoryConfig = readJSON(path.join(FACTORY_DIR, 'factory.config.json'));
    const source = flags.source ? path.resolve(flags.source) : path.resolve(ROOT_DIR, factoryConfig.templateSource);
    syncTemplate({ source, force: !!flags.force, log: (m) => console.log(m.startsWith('  ') ? c.dim(m) : m) });
    console.log(`${c.green('✔')} Template is in sync. New firms created from now on get it; existing firms are unchanged.`);
});
