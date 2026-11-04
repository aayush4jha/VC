#!/usr/bin/env node
// Records a deployment as protected: no instance may connect to its Supabase
// project or reuse any of its credentials.
//
//   npm run vc:protect -- --label "Dholakia Ventures" --env-file ../Dholakia/dealflow-app/.env.local
//
// Reads the env file and stores SHA-256 fingerprints only. It never writes to
// the protected deployment and prints no secret values.

import fs from 'node:fs';
import path from 'node:path';
import { c, parseArgs, parseEnv, runCli } from '../lib/util.mjs';
import { addProtectedDeployment, PROTECTED_FILE } from '../lib/protected.mjs';

runCli(async () => {
    const { flags } = parseArgs(process.argv.slice(2));
    if (!flags.label || !flags.envFile) {
        throw new Error('usage: npm run vc:protect -- --label "<name>" --env-file <path to its .env>');
    }
    const file = path.resolve(flags.envFile);
    if (!fs.existsSync(file)) throw new Error(`env file not found: ${file}`);

    const entry = addProtectedDeployment(flags.label, parseEnv(fs.readFileSync(file, 'utf8')));
    console.log(`${c.green('✔')} Protected "${entry.label}": ${entry.projectRefSha256.length} project ref and ${entry.credentialSha256.length} credential fingerprints recorded in ${path.relative(process.cwd(), PROTECTED_FILE)}`);
    console.log(c.dim('  Run npm run template:sync so the app-side guard picks up the new project fingerprint.'));
});
