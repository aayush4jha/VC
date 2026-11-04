// The factory's record of every firm it has made: vc-clients/registry.json.
//
// It is what keeps firms apart at creation time — no two may share a slug,
// an organization id, a Supabase project or a dev port — and what the
// cross-firm isolation check walks. Each instance's own src/lib/vc-config.ts
// stays the source of truth for that firm; the registry mirrors it.

import fs from 'node:fs';
import path from 'node:path';
import { clientsDir, readJSON, writeJSON } from './util.mjs';
import { isProtectedRef } from './protected.mjs';

export function registryFile() {
    return path.join(clientsDir(), 'registry.json');
}

export function loadRegistry() {
    return readJSON(registryFile(), { instances: {} });
}

export function saveRegistry(reg) {
    writeJSON(registryFile(), { note: 'Written by the VC Platform Factory. One entry per firm; each firm\'s src/lib/vc-config.ts is authoritative.', ...reg });
}

export function instanceDir(slug) {
    return path.join(clientsDir(), slug);
}

export function getInstance(slug) {
    const reg = loadRegistry();
    const entry = reg.instances[slug];
    if (!entry) {
        const known = Object.keys(reg.instances);
        throw new Error(`No firm "${slug}" in ${registryFile()}.${known.length ? ` Known: ${known.join(', ')}` : ' Create one with npm run create-vc -- "<Firm Name>".'}`);
    }
    return { ...entry, slug, dir: instanceDir(slug) };
}

/** Throws if the slug or its directory is already taken. */
export function assertSlugAvailable(slug) {
    const reg = loadRegistry();
    if (reg.instances[slug]) throw new Error(`A firm with slug "${slug}" already exists (${instanceDir(slug)}). Pass --slug to choose another.`);
    if (fs.existsSync(instanceDir(slug))) throw new Error(`${instanceDir(slug)} already exists but is not registered. Remove it or pass --slug.`);
}

/**
 * The hard rule of the factory: a Supabase project belongs to at most one
 * firm, and never to a protected deployment.
 */
export function assertProjectAvailable(ref, forSlug) {
    if (isProtectedRef(ref)) {
        throw new Error(`Supabase project ${ref} belongs to a protected deployment (the original platform). No instance may use it.`);
    }
    const reg = loadRegistry();
    for (const [slug, entry] of Object.entries(reg.instances)) {
        if (slug !== forSlug && entry.supabaseProjectRef === ref) {
            throw new Error(`Supabase project ${ref} already belongs to "${slug}". Every firm needs its own project.`);
        }
    }
}

export function nextDevPort(first = 3101) {
    const used = new Set(Object.values(loadRegistry().instances).map(e => e.devPort));
    let port = first;
    while (used.has(port)) port++;
    return port;
}

export function upsertInstance(slug, fields) {
    const reg = loadRegistry();
    reg.instances[slug] = { ...(reg.instances[slug] || {}), ...fields, updatedAt: new Date().toISOString() };
    // Defence in depth: the registry itself must never end up shared.
    const seen = { organizationId: new Map(), supabaseProjectRef: new Map(), devPort: new Map() };
    for (const [s, e] of Object.entries(reg.instances)) {
        for (const k of Object.keys(seen)) {
            if (e[k] == null) continue;
            if (seen[k].has(e[k])) throw new Error(`Refusing to save the registry: "${s}" and "${seen[k].get(e[k])}" would share ${k} ${e[k]}`);
            seen[k].set(e[k], s);
        }
    }
    saveRegistry(reg);
    return reg.instances[slug];
}
