#!/usr/bin/env node
// Data-isolation audit for this instance.
//
//   npm run check:isolation              config, env, source, build output, migrations
//   npm run check:isolation -- --live    also probes the live project with the public key
//
// It verifies that this firm's deployment can only reach its own Supabase
// project, that no secret can reach a browser, and that every table is
// protected by row-level security. Exits non-zero on any error. Imported by the
// VC Platform Factory's cross-firm check, so it has no dependencies.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const sha256 = (v) => createHash('sha256').update(String(v)).digest('hex');
const PUBLIC_OK = new Set(['NEXT_PUBLIC_SITE_URL', 'NEXT_PUBLIC_APP_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY']);
// Not secrets; may legitimately appear in a browser bundle.
const NOT_SECRET = new Set([...PUBLIC_OK, 'GOOGLE_REDIRECT_URI', 'WHATSAPP_GRAPH_VERSION', 'WHATSAPP_DISPLAY_NUMBER', 'GMAIL_USER', 'GOOGLE_CLIENT_ID']);

export function parseEnv(text) {
    const out = {};
    for (const raw of String(text).split(/\r?\n/)) {
        const m = raw.trim().match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!m || raw.trim().startsWith('#')) continue;
        let v = m[2].trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
        else v = v.replace(/\s+#.*$/, '');
        out[m[1]] = v;
    }
    return out;
}

export function readConfig(dir) {
    const text = fs.readFileSync(path.join(dir, 'src/lib/vc-config.ts'), 'utf8');
    const a = text.indexOf('/* @vc-config:begin */');
    const b = text.indexOf('/* @vc-config:end */');
    if (a < 0 || b < 0) throw new Error('src/lib/vc-config.ts: config markers missing');
    return JSON.parse(text.slice(a + '/* @vc-config:begin */'.length, b));
}

const refFromUrl = (url) => {
    try { return new URL(url).hostname.match(/^([a-z0-9]{20})\.supabase\.(co|in)$/)?.[1] ?? null; } catch { return null; }
};
const jwt = (key) => {
    const p = String(key || '').split('.');
    if (p.length !== 3) return null;
    try { return JSON.parse(Buffer.from(p[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch { return null; }
};

function walk(dir, rel = '', out = []) {
    if (!fs.existsSync(path.join(dir, rel))) return out;
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) { if (e.name !== 'node_modules') walk(dir, r, out); }
        else out.push(r);
    }
    return out;
}

/** Tables, and policies that let everyone in without being scoped to the service role. */
export function analyseMigrations(dir) {
    const mdir = path.join(dir, 'supabase/migrations');
    const files = fs.existsSync(mdir) ? fs.readdirSync(mdir).filter(f => /^\d{14}_.+\.sql$/.test(f)).sort() : [];
    const tables = new Set();
    const rls = new Set();
    const open = new Map();
    const strip = (s) => s.replace(/^public\./i, '').replace(/"/g, '').toLowerCase();
    for (const f of files) {
        const sql = fs.readFileSync(path.join(mdir, f), 'utf8').replace(/--.*$/gm, '');
        for (const m of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?([\w."]+)/gi)) tables.add(strip(m[1]));
        for (const m of sql.matchAll(/alter\s+table\s+([\w."]+)\s+enable\s+row\s+level\s+security/gi)) rls.add(strip(m[1]));
        // Each CREATE POLICY up to its terminating semicolon.
        for (const m of sql.matchAll(/create\s+policy\s+("[^"]+"|\w+)\s+on\s+([\w."]+)([\s\S]*?);/gi)) {
            const name = m[1].replace(/"/g, '');
            const body = m[3];
            const permissive = /using\s*\(\s*true\s*\)|with\s+check\s*\(\s*true\s*\)/i.test(body);
            const scoped = /\bto\s+service_role\b/i.test(body);
            if (permissive && !scoped) open.set(`${strip(m[2])}:${name}`, f);
        }
        for (const m of sql.matchAll(/alter\s+policy\s+("[^"]+"|\w+)\s+on\s+([\w."]+)\s+to\s+service_role/gi)) {
            open.delete(`${strip(m[2])}:${m[1].replace(/"/g, '')}`);
        }
    }
    return { files, tables: [...tables].sort(), withoutRls: [...tables].filter(t => !rls.has(t)).sort(), openPolicies: [...open.keys()] };
}

export async function checkInstance(dir, { envFile, live = false } = {}) {
    const results = [];
    const error = (m) => results.push({ level: 'error', message: m });
    const warn = (m) => results.push({ level: 'warn', message: m });
    const ok = (m) => results.push({ level: 'ok', message: m });

    let config;
    try { config = readConfig(dir); ok(`config: ${config.firmName} (${config.firmSlug})`); }
    catch (e) { error(e.message); return { results, config: null }; }

    const protectedFile = path.join(dir, 'src/lib/protected-projects.json');
    const protectedHashes = new Set(fs.existsSync(protectedFile) ? JSON.parse(fs.readFileSync(protectedFile, 'utf8')).projectRefSha256 : []);
    if (!protectedHashes.size) warn('src/lib/protected-projects.json lists no protected projects');
    const isProtected = (ref) => !!ref && protectedHashes.has(sha256(ref));

    const pinned = config.supabaseProjectRef;
    if (!pinned) warn('not linked to a Supabase project yet — the app refuses to run until it is');
    else if (isProtected(pinned)) error(`pinned to project ${pinned}, which belongs to a protected deployment`);
    else ok(`pinned to Supabase project ${pinned}`);

    // ── Environment ──
    const envPath = envFile || path.join(dir, '.env.local');
    const env = fs.existsSync(envPath) ? parseEnv(fs.readFileSync(envPath, 'utf8')) : {};
    if (!fs.existsSync(envPath)) warn(`${path.basename(envPath)} not found — environment not checked`);
    else {
        const url = env.NEXT_PUBLIC_SUPABASE_URL;
        const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
        const service = env.SUPABASE_SERVICE_ROLE_KEY;
        if (url) {
            const ref = pinned === 'local' ? 'local' : refFromUrl(url);
            if (pinned !== 'local' && !ref) error('NEXT_PUBLIC_SUPABASE_URL is not a https://<ref>.supabase.co project URL');
            else if (pinned && ref !== pinned) error(`NEXT_PUBLIC_SUPABASE_URL points at ${ref}, but the instance is pinned to ${pinned}`);
            if (isProtected(ref)) error(`NEXT_PUBLIC_SUPABASE_URL points at a protected deployment's project`);
        } else warn('NEXT_PUBLIC_SUPABASE_URL is empty');
        if (anon) {
            const p = jwt(anon);
            if (anon.startsWith('sb_secret_') || (p && p.role !== 'anon')) error('NEXT_PUBLIC_SUPABASE_ANON_KEY is not an anon/publishable key — it would ship a privileged key to browsers');
            if (p?.ref && pinned && pinned !== 'local' && p.ref !== pinned) error(`the anon key was issued for project ${p.ref}, not ${pinned}`);
            if (isProtected(p?.ref)) error('the anon key belongs to a protected deployment');
        }
        if (service) {
            const p = jwt(service);
            if (service === anon) error('SUPABASE_SERVICE_ROLE_KEY equals the anon key');
            if (service.startsWith('sb_publishable_') || (p && p.role !== 'service_role')) error('SUPABASE_SERVICE_ROLE_KEY is not a service-role/secret key');
            if (p?.ref && pinned && pinned !== 'local' && p.ref !== pinned) error(`the service-role key was issued for project ${p.ref}, not ${pinned}`);
            if (isProtected(p?.ref)) error('the service-role key belongs to a protected deployment');
        }
        for (const [k, v] of Object.entries(env)) {
            if (!k.startsWith('NEXT_PUBLIC_') || !v || PUBLIC_OK.has(k)) continue;
            const secretMatch = Object.entries(env).find(([k2, v2]) => k2 !== k && !k2.startsWith('NEXT_PUBLIC_') && !NOT_SECRET.has(k2) && v2 === v);
            if (secretMatch) error(`${k} repeats the value of ${secretMatch[0]} — NEXT_PUBLIC_ values are shipped to every browser`);
        }
        if (!results.some(r => r.level === 'error' && /KEY|URL|NEXT_PUBLIC|anon|service/.test(r.message))) ok('environment points only at this firm\'s project');
    }

    // ── Source ──
    const src = walk(dir, 'src').filter(f => /\.(tsx?|jsx?|mjs)$/.test(f));
    let sourceProblems = 0;
    for (const rel of src) {
        const text = fs.readFileSync(path.join(dir, rel), 'utf8');
        const isClient = /^\s*['"]use client['"]/.test(text);
        if (isClient && /SUPABASE_SERVICE_ROLE_KEY/.test(text)) { error(`${rel}: a client component references SUPABASE_SERVICE_ROLE_KEY`); sourceProblems++; }
        // A session cookie named only for the project host is shared by every firm on that host.
        if (/create(Server|Browser)Client\(/.test(text) && !/cookieOptions:\s*\{\s*name:\s*SESSION_COOKIE/.test(text)) {
            error(`${rel}: creates a Supabase session client without the firm's own cookie name (SESSION_COOKIE)`); sourceProblems++;
        }
        for (const m of text.matchAll(/https:\/\/([a-z0-9]{20})\.supabase\.(co|in)/g)) { error(`${rel}: hard-coded Supabase project URL (${m[1]})`); sourceProblems++; }
        if (/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\./.test(text)) { error(`${rel}: contains what looks like a JWT key`); sourceProblems++; }
        for (const token of text.match(/[a-z0-9]{20}/g) || []) {
            if (isProtected(token)) { error(`${rel}: names a protected deployment's project`); sourceProblems++; }
        }
    }
    if (!sourceProblems) ok(`source: ${src.length} files, no service-role key in client code, no hard-coded projects or keys`);

    // ── Build output: nothing secret may reach the browser bundle ──
    const staticDir = path.join(dir, '.next', 'static');
    if (fs.existsSync(staticDir)) {
        const secrets = Object.entries(env).filter(([k, v]) => v && v.length >= 12 && !k.startsWith('NEXT_PUBLIC_') && !NOT_SECRET.has(k));
        let leaked = 0;
        for (const rel of walk(staticDir)) {
            const text = fs.readFileSync(path.join(staticDir, rel), 'utf8');
            for (const [k, v] of secrets) if (text.includes(v)) { error(`.next/static/${rel} contains the value of ${k}`); leaked++; }
            if (/SUPABASE_SERVICE_ROLE_KEY/.test(text) && /service_role/.test(text)) warn(`.next/static/${rel} mentions the service role`);
        }
        if (!leaked) ok(`browser bundle: none of ${secrets.length} secret values appear in .next/static`);
    } else warn('no build output (.next/static) — run a build to check the browser bundle');

    // ── Database structure ──
    const db = analyseMigrations(dir);
    if (!db.files.length) error('supabase/migrations is empty');
    if (db.withoutRls.length) error(`tables without row-level security: ${db.withoutRls.join(', ')}`);
    if (db.openPolicies.length) error(`policies open to every role (USING/WITH CHECK true, not TO service_role): ${db.openPolicies.join(', ')}`);
    if (db.files.length && !db.withoutRls.length && !db.openPolicies.length) ok(`migrations: ${db.files.length} files, ${db.tables.length} tables, all with RLS, no open policies`);
    const seed = db.files.find(f => f.endsWith('_vc_firm_seed.sql'));
    if (!seed) warn('no firm seed migration (*_vc_firm_seed.sql)');
    else {
        const s = fs.readFileSync(path.join(dir, 'supabase/migrations', seed), 'utf8');
        if (!s.includes(`'${config.organizationId}'`) || !s.includes(`'${config.firmSlug}'`)) error(`${seed} does not seed this firm's organization (${config.organizationId}, ${config.firmSlug})`);
        else ok('firm seed creates this firm\'s organization and nothing else\'s');
    }

    // ── Live probe (optional): what can the public key see? ──
    if (live) {
        const url = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
        const ref = refFromUrl(url);
        if (!url || !env.NEXT_PUBLIC_SUPABASE_ANON_KEY) warn('--live: no Supabase URL / anon key to probe with');
        else if (isProtected(ref) || (pinned && ref !== pinned)) error('--live: refusing to probe a project this instance is not pinned to');
        else {
            const anonHeaders = { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.NEXT_PUBLIC_SUPABASE_ANON_KEY}` };
            let readable = 0;
            for (const t of db.tables) {
                const res = await fetch(`${url}/rest/v1/${t}?select=*&limit=1`, { headers: anonHeaders });
                if (res.ok) {
                    const rows = await res.json().catch(() => []);
                    if (Array.isArray(rows) && rows.length) { error(`--live: the public anon key can read rows of ${t}`); readable++; }
                }
            }
            if (!readable) ok(`--live: the public anon key reads no rows from any of ${db.tables.length} tables`);
            if (env.SUPABASE_SERVICE_ROLE_KEY) {
                const svc = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` };
                const orgs = await fetch(`${url}/rest/v1/organizations?select=id,slug`, { headers: svc }).then(r => (r.ok ? r.json() : null)).catch(() => null);
                if (!orgs) warn('--live: could not read organizations with the service key');
                else if (orgs.length === 1 && orgs[0].id === config.organizationId && orgs[0].slug === config.firmSlug) ok('--live: the database holds exactly this firm\'s organization');
                else error(`--live: the database's organizations are ${JSON.stringify(orgs)}, expected only ${config.firmSlug}`);
                const bucket = await fetch(`${url}/storage/v1/bucket/company-documents`, { headers: svc }).then(r => (r.ok ? r.json() : null)).catch(() => null);
                if (bucket && bucket.public === false) ok('--live: storage bucket company-documents is private');
                else if (bucket) error('--live: storage bucket company-documents is PUBLIC');
                else warn('--live: storage bucket company-documents not found (the app creates it on first upload)');
            }
        }
    }
    return { results, config };
}

function print({ results }) {
    const icon = { ok: '\x1b[32m✔\x1b[0m', warn: '\x1b[33m!\x1b[0m', error: '\x1b[31m✖\x1b[0m' };
    for (const r of results) console.log(`  ${icon[r.level]} ${r.message}`);
    const errors = results.filter(r => r.level === 'error').length;
    const warns = results.filter(r => r.level === 'warn').length;
    console.log(errors ? `\n\x1b[31m${errors} error(s)\x1b[0m, ${warns} warning(s)` : `\nisolation checks passed (${warns} warning(s))`);
    return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const args = process.argv.slice(2);
    const envIdx = args.indexOf('--env-file');
    const report = await checkInstance(dir, { live: args.includes('--live'), envFile: envIdx >= 0 ? path.resolve(args[envIdx + 1]) : undefined });
    if (args.includes('--json')) console.log(JSON.stringify(report, null, 2));
    else process.exitCode = print(report) ? 1 : 0;
}
