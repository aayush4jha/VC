// The factory-wide isolation audit. Each instance audits itself
// (scripts/vc-isolation-check.mjs, which ships with it); on top of that, only
// the factory can see across firms: whether two of them share a project, an
// organization id or any secret, and whether one reuses a protected
// deployment's credentials.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readEnvFile, sha256 } from './util.mjs';
import { readInstanceConfig } from './vc-config.mjs';
import { instanceDir, loadRegistry } from './registry.mjs';
import { reusedProtectedCredentials } from './protected.mjs';

// Values that may legitimately be the same in two firms' env files.
const SHAREABLE = new Set(['NEXT_PUBLIC_SITE_URL', 'NEXT_PUBLIC_APP_URL', 'GOOGLE_REDIRECT_URI', 'WHATSAPP_GRAPH_VERSION']);

export async function auditInstances({ slugs, live = false } = {}) {
    const reg = loadRegistry();
    const all = Object.keys(reg.instances);
    const chosen = slugs?.length ? slugs : all;
    const perInstance = {};
    const crossFirm = [];
    const facts = [];

    for (const slug of chosen) {
        const results = [];
        const dir = instanceDir(slug);
        const entry = reg.instances[slug];
        if (!entry) { results.push({ level: 'error', message: `not in the registry` }); perInstance[slug] = results; continue; }
        if (!fs.existsSync(dir)) { results.push({ level: 'error', message: `directory missing: ${dir}` }); perInstance[slug] = results; continue; }

        const checker = path.join(dir, 'scripts', 'vc-isolation-check.mjs');
        if (!fs.existsSync(checker)) results.push({ level: 'error', message: 'scripts/vc-isolation-check.mjs is missing' });
        else {
            const { checkInstance } = await import(pathToFileURL(checker).href);
            results.push(...(await checkInstance(dir, { live })).results);
        }

        let config = null;
        try { config = readInstanceConfig(dir); } catch (e) { results.push({ level: 'error', message: e.message }); }
        if (config) {
            if (config.firmSlug !== slug) results.push({ level: 'error', message: `config slug "${config.firmSlug}" does not match its directory "${slug}"` });
            if (config.organizationId !== entry.organizationId) results.push({ level: 'error', message: `config organizationId differs from the registry (${entry.organizationId})` });
            const pinned = config.supabaseProjectRef === 'local' ? null : config.supabaseProjectRef;
            if ((pinned || null) !== (entry.supabaseProjectRef || null)) results.push({ level: 'error', message: `config is pinned to ${pinned}, the registry says ${entry.supabaseProjectRef}` });
        }

        const env = readEnvFile(path.join(dir, '.env.local'));
        const reused = reusedProtectedCredentials(env);
        for (const [k, label] of Object.entries(reused)) results.push({ level: 'error', message: `${k} reuses a credential of ${label}` });
        if (!Object.keys(reused).length) results.push({ level: 'ok', message: 'no credential of a protected deployment is reused' });

        facts.push({ slug, config, env });
        perInstance[slug] = results;
    }

    // ── Across firms ──
    const dupes = (label, pick) => {
        const by = new Map();
        for (const f of facts) {
            const v = pick(f);
            if (v == null || v === '') continue;
            by.set(v, [...(by.get(v) || []), f.slug]);
        }
        let found = false;
        for (const [v, owners] of by) {
            if (owners.length > 1) { crossFirm.push({ level: 'error', message: `${owners.join(' and ')} share ${label} ${v}` }); found = true; }
        }
        return found;
    };
    const a = dupes('organizationId', f => f.config?.organizationId);
    const b = dupes('Supabase project', f => (f.config?.supabaseProjectRef === 'local' ? null : f.config?.supabaseProjectRef));

    const secretOwners = new Map();
    for (const f of facts) {
        for (const [k, v] of Object.entries(f.env)) {
            if (!v || v.length < 8 || SHAREABLE.has(k) || /^https?:\/\/(localhost|127\.0\.0\.1)/.test(v)) continue;
            const h = sha256(v);
            secretOwners.set(h, [...(secretOwners.get(h) || []), `${f.slug}:${k}`]);
        }
    }
    let shared = false;
    for (const owners of secretOwners.values()) {
        if (new Set(owners.map(o => o.split(':')[0])).size > 1) {
            crossFirm.push({ level: 'error', message: `the same secret value is used by ${owners.join(', ')} — every firm needs its own` });
            shared = true;
        }
    }
    if (facts.length > 1 && !a && !b && !shared) {
        crossFirm.push({ level: 'ok', message: `${facts.length} firms: no shared project, organization id or secret` });
    }
    return { perInstance, crossFirm };
}
