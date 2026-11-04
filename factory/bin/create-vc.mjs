#!/usr/bin/env node
// Creates a new, fully independent VC firm instance.
//
//   npm run create-vc -- "ABC Ventures"
//   npm run create-vc -- "ABC Ventures" --admin-email partner@abcventures.com \
//       --domain abcventures.com --primary-color "#0f766e" --tagline "Backing bold founders"
//
// The firm gets its own copy of the platform in vc-clients/<slug>/, its own
// configuration and branding, its own generated secrets, its own migrations
// and seed, and — when SUPABASE_ACCESS_TOKEN is set — its own new Supabase
// project, provisioned and verified. Without a token it is prepared for a
// project you create by hand; it never falls back to any existing project.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
    FACTORY_DIR, TEMPLATE_DIR, c, copyTree, parseArgs, randomSecret, readJSON, runCli, updateEnvFile,
} from '../lib/util.mjs';
import { buildConfig, writeInstanceConfig } from '../lib/vc-config.mjs';
import { writeBrandAssets } from '../lib/branding.mjs';
import { writeBundle, writeFirmSeed } from '../lib/migrations.mjs';
import { assertSlugAvailable, instanceDir, loadRegistry, nextDevPort, upsertInstance } from '../lib/registry.mjs';
import { MANIFEST, scanForbidden } from '../lib/template-sync.mjs';
import { renderInstanceReadme } from '../lib/instance-readme.mjs';
import { provisionInstance } from '../lib/provision.mjs';

const USAGE = `usage: npm run create-vc -- "<Firm Name>" [options]

  --slug <slug>              URL-safe id (default: from the name)
  --admin-email <email>      first admin's Google account (comma-separate several)
  --short-name <abbr>        abbreviation used in labels (default: initials)
  --tagline <text>           shown on the login page
  --support-email <email>    contact on the privacy and terms pages
  --domain <domain>          the firm's email domain (pipeline@<domain> becomes the ingest inbox)
  --pipeline-email <email>   the inbox Gmail ingestion watches
  --primary-color <#hex>     --secondary-color <#hex>
  --logo <file.svg|png>      the firm's own logo (default: a generated mark)
  --entities "A LLP,B Fund"  the firm's investing entities (default: the firm name)
  --currency INR|AED|USD     currency of those entities (default INR)
  --site-url <url>           production URL (default http://localhost:<port>)
  --no-whatsapp              leave out the WhatsApp bot (switchable later: features.whatsapp in vc-config.ts)
  --port <n>                 local dev port (default: next free from 3101)
  --no-provision             do not create a Supabase project even if SUPABASE_ACCESS_TOKEN is set
  --supabase-org <slug>      --region <code>   (provisioning)
  --no-install               skip npm ci`;

// Never copied from the template into a firm: installs, build output, local env.
const SKIP = (rel) => /^(node_modules|\.next|out|build|coverage)(\/|$)/.test(rel)
    || /^\.[a-z]+-test(\/|$)/.test(rel) || /\.tsbuildinfo$/.test(rel) || rel === 'next-env.d.ts'
    || (/^\.env/.test(rel) && rel !== '.env.example') || rel === MANIFEST;

// Files that carry the firm's own name; the inherited-code scan skips them.
const FIRM_FILES = (rel) => /^(src\/lib\/vc-config\.ts|README\.md|package(-lock)?\.json|supabase\/bundle\.sql|supabase\/migrations\/\d+_vc_firm_seed\.sql|public\/assets\/.*|src\/app\/icon\.svg)$/.test(rel);

runCli(async () => {
    const { positional, flags } = parseArgs(process.argv.slice(2));
    if (flags.help || positional.length === 0) {
        console.log(USAGE);
        if (!flags.help) process.exitCode = 1;
        return;
    }
    if (!fs.existsSync(path.join(TEMPLATE_DIR, MANIFEST))) {
        throw new Error('vc-platform-template/ has not been generated yet. Run npm run template:sync first.');
    }
    const manifest = readJSON(path.join(TEMPLATE_DIR, MANIFEST));
    const factoryConfig = readJSON(path.join(FACTORY_DIR, 'factory.config.json'));

    const config = buildConfig({ firmName: positional.join(' '), ...flags });
    assertSlugAvailable(config.firmSlug);
    if (Object.values(loadRegistry().instances).some(e => e.organizationId === config.organizationId)) {
        throw new Error('Generated an organization id already in use — run again');
    }

    const port = Number(flags.port || nextDevPort(factoryConfig.defaults?.firstDevPort || 3101));
    const siteUrl = String(flags.siteUrl || `http://localhost:${port}`).replace(/\/+$/, '');
    const dir = instanceDir(config.firmSlug);

    console.log(`\n${c.bold(`Creating ${config.firmName}`)} ${c.dim(`(${config.firmSlug})`)}`);

    // 1. The complete platform, from the vetted template.
    copyTree(TEMPLATE_DIR, dir, SKIP);
    console.log(`  ${c.green('✔')} platform copied from the template (source ${manifest.source.commit.slice(0, 10)})`);

    // 2. Identity and branding.
    config.logo = writeBrandAssets(dir, config, flags.logo ? path.resolve(String(flags.logo)) : null);
    writeInstanceConfig(dir, config);
    console.log(`  ${c.green('✔')} config written: src/lib/vc-config.ts (organization ${config.organizationId})`);

    // 3. Database structure + this firm's seed.
    writeFirmSeed(dir, config);
    writeBundle(dir, config);
    console.log(`  ${c.green('✔')} migrations ready: supabase/migrations/ and supabase/bundle.sql`);

    // 4. Package identity and a port of its own, so firms run side by side locally.
    const pkgFile = path.join(dir, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
    pkg.name = `${config.firmSlug}-platform`;
    pkg.scripts.dev = `next dev -p ${port}`;
    pkg.scripts.start = `next start -p ${port}`;
    fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');
    const lockFile = path.join(dir, 'package-lock.json');
    if (fs.existsSync(lockFile)) {
        const lock = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
        lock.name = pkg.name;
        if (lock.packages?.['']) lock.packages[''].name = pkg.name;
        fs.writeFileSync(lockFile, JSON.stringify(lock, null, 2) + '\n');
    }

    // 5. Its own environment, with its own generated secrets. Supabase keys are
    //    filled by provisioning or vc:link — never copied from anywhere.
    const envFile = path.join(dir, '.env.local');
    fs.copyFileSync(path.join(dir, '.env.example'), envFile);
    updateEnvFile(envFile, {
        NEXT_PUBLIC_SUPABASE_URL: '',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
        SUPABASE_SERVICE_ROLE_KEY: '',
        NEXT_PUBLIC_SITE_URL: siteUrl,
        NEXT_PUBLIC_APP_URL: siteUrl,
        GOOGLE_REDIRECT_URI: `${siteUrl}/api/auth/google/callback`,
        CRON_SECRET: randomSecret(32),
        WHATSAPP_VERIFY_TOKEN: randomSecret(16),
    });
    console.log(`  ${c.green('✔')} .env.local created with fresh secrets (CRON_SECRET, WHATSAPP_VERIFY_TOKEN)`);

    upsertInstance(config.firmSlug, {
        firmName: config.firmName,
        organizationId: config.organizationId,
        supabaseProjectRef: null,
        supabaseStatus: 'not-provisioned',
        devPort: port,
        siteUrl,
        templateCommit: manifest.source.commit,
        createdAt: new Date().toISOString(),
    });

    // 6. Nothing of the original firm may have come along.
    const hits = scanForbidden(dir, { skip: FIRM_FILES });
    if (hits.length) throw new Error(`The new instance contains data of the original firm — stopping:\n  ${hits.slice(0, 10).join('\n  ')}`);
    console.log(`  ${c.green('✔')} scanned: no names, IDs or project refs of the original firm`);

    fs.writeFileSync(path.join(dir, 'README.md'), renderInstanceReadme({ config, port, siteUrl, provisioned: false }));

    // 7. Dependencies.
    if (flags.install !== false) {
        console.log(c.dim('  installing dependencies (npm ci)…'));
        const r = spawnSync('npm', ['ci', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: dir, stdio: 'inherit' });
        if (r.status !== 0) console.log(`  ${c.yellow('!')} npm ci failed — run it yourself in ${dir}`);
        else console.log(`  ${c.green('✔')} dependencies installed`);
    }

    // 8. Its own Supabase project.
    let provisioned = false;
    if (flags.provision !== false && process.env.SUPABASE_ACCESS_TOKEN) {
        console.log(`\n${c.bold('Provisioning a new Supabase project')} ${c.dim('(SUPABASE_ACCESS_TOKEN is set; pass --no-provision to skip)')}`);
        await provisionInstance(config.firmSlug, {
            supabaseOrg: flags.supabaseOrg, region: flags.region || factoryConfig.defaults?.region, siteUrl,
            log: (m) => console.log(m),
        });
        provisioned = true;
        fs.writeFileSync(path.join(dir, 'README.md'), renderInstanceReadme({ config: { ...config }, port, siteUrl, provisioned: true }));
    }

    const rel = path.relative(process.cwd(), dir) || dir;
    console.log(`\n${c.green('✔')} ${c.bold(config.firmName)} is ready at ${rel}\n`);
    if (!config.superAdminEmails.length) {
        console.log(`${c.yellow('!')} No admin email given. Add one to superAdminEmails in ${rel}/src/lib/vc-config.ts before the first sign-in.\n`);
    }
    if (!provisioned) {
        console.log(`${c.bold('Next: give it its own Supabase project')} (no SUPABASE_ACCESS_TOKEN, so none was created)
  1. Create a NEW project at https://supabase.com/dashboard/new — never reuse another firm's.
  2. Link it:       npm run vc:link -- ${config.firmSlug} --ref <project-ref> --anon-key <anon> --service-role-key <service_role>
  3. Apply schema:  paste ${rel}/supabase/bundle.sql into the project's SQL editor
                    (or: SUPABASE_ACCESS_TOKEN=… npm run vc:migrate -- ${config.firmSlug})
  4. Auth: Site URL ${siteUrl}, redirect ${siteUrl}/**, and Google sign-in with this firm's OAuth client.
  Or set SUPABASE_ACCESS_TOKEN and run: npm run vc:provision -- ${config.firmSlug}\n`);
    }
    console.log(`Run it:  cd ${rel} && npm run dev   →  ${siteUrl}`);
    console.log(`Check:   npm run vc:check -- ${config.firmSlug}`);
});
