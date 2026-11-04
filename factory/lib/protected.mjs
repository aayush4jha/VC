// Deployments no factory-made instance may ever connect to or reuse
// credentials from — the original Dholakia Ventures platform first of all.
//
// Only SHA-256 fingerprints are stored, never the values: the factory can
// recognise a protected project ref or a protected API key when it sees one,
// without itself holding a copy that could leak.

import fs from 'node:fs';
import path from 'node:path';
import { FACTORY_DIR, projectRefFromUrl, readJSON, sha256, writeJSON } from './util.mjs';

export const PROTECTED_FILE = path.join(FACTORY_DIR, 'protected.json');

// Values that are not secrets and legitimately repeat across deployments
// (every local install has the same redirect URI), so fingerprinting them
// would flag every instance.
const NOT_SECRET = new Set([
    'GOOGLE_REDIRECT_URI', 'NEXT_PUBLIC_SITE_URL', 'NEXT_PUBLIC_APP_URL', 'WHATSAPP_GRAPH_VERSION',
]);

/**
 * The protected deployments. VC_EXTRA_PROTECTED_FILE can name a second file
 * whose deployments are ADDED (tests use it); nothing can remove one.
 */
export function loadProtected() {
    const data = readJSON(PROTECTED_FILE, { deployments: [] });
    const extra = process.env.VC_EXTRA_PROTECTED_FILE;
    if (extra && fs.existsSync(extra)) data.deployments = [...data.deployments, ...readJSON(extra).deployments];
    return data;
}

export function protectedRefHashes(data = loadProtected()) {
    return new Set(data.deployments.flatMap(d => d.projectRefSha256 || []));
}

export function isProtectedRef(ref, data) {
    return !!ref && protectedRefHashes(data).has(sha256(ref));
}

/** env var name -> label of the protected deployment whose credential it reuses. */
export function reusedProtectedCredentials(env, data = loadProtected()) {
    const byHash = new Map();
    for (const d of data.deployments) {
        for (const h of d.projectRefSha256 || []) byHash.set(h, `${d.label} (Supabase project)`);
        for (const cred of d.credentialSha256 || []) byHash.set(cred.sha256, `${d.label} (${cred.env})`);
    }
    const hits = {};
    for (const [key, value] of Object.entries(env)) {
        if (!value || NOT_SECRET.has(key)) continue;
        const candidates = [value];
        const ref = projectRefFromUrl(value);
        if (ref) candidates.push(ref);
        for (const v of candidates) {
            const label = byHash.get(sha256(v));
            if (label) { hits[key] = label; break; }
        }
    }
    return hits;
}

/**
 * Fingerprints a deployment's env file. Reads it, hashes it, prints nothing
 * secret, and never writes to the deployment.
 */
export function fingerprintEnv(envValues) {
    const refs = new Set();
    const creds = [];
    for (const [key, value] of Object.entries(envValues)) {
        if (!value || NOT_SECRET.has(key)) continue;
        if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(value) || value.length < 8) continue;
        const ref = projectRefFromUrl(value);
        if (ref) refs.add(sha256(ref));
        creds.push({ env: key, sha256: sha256(value) });
    }
    return { projectRefSha256: [...refs], credentialSha256: creds };
}

export function addProtectedDeployment(label, envValues, extra = {}) {
    const data = readJSON(PROTECTED_FILE, { deployments: [] });
    const fp = fingerprintEnv(envValues);
    if (fp.projectRefSha256.length === 0) {
        throw new Error('No Supabase project URL found in that env file (NEXT_PUBLIC_SUPABASE_URL)');
    }
    const existing = data.deployments.find(d => d.label === label);
    const entry = { label, ...extra, ...fp, recordedAt: new Date().toISOString() };
    if (existing) Object.assign(existing, entry);
    else data.deployments.push(entry);
    data.note = 'SHA-256 fingerprints of deployments that factory-made instances must never connect to or reuse credentials from. Values are not stored.';
    writeJSON(PROTECTED_FILE, data);
    return entry;
}

/** The subset shipped inside every app (project refs only — credential fingerprints stay in the factory). */
export function appProtectedProjects(data = loadProtected()) {
    return {
        note: 'SHA-256 of Supabase project refs this platform must never connect to. Checked at build, at boot and on every request.',
        projectRefSha256: [...protectedRefHashes(data)].sort(),
    };
}

export function writeAppProtectedProjects(appDir, data = readJSON(PROTECTED_FILE, { deployments: [] })) {
    const file = path.join(appDir, 'src', 'lib', 'protected-projects.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeJSON(file, appProtectedProjects(data));
}
