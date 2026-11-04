// Data isolation: this instance talks to exactly one Supabase project — its
// own — and refuses to run against anything else.
//
// Every firm made by the VC Platform Factory gets its own Supabase project.
// The one it belongs to is pinned in src/lib/vc-config.ts (supabaseProjectRef),
// and nothing reaches the database until the environment agrees with it:
//
//   next.config.ts          the build fails when the env points elsewhere
//   src/instrumentation.ts  the server refuses to boot
//   src/middleware.ts       every request is answered 503 instead of served
//   supabase/client|server  a client cannot be constructed for another project
//
// It also refuses any project on the protected list (protected-projects.json):
// the deployments no instance may ever touch, whatever its config says.
//
// Relative imports only, so next.config.ts can load this file at build time.

import { VC_CONFIG } from './vc-config';
import protectedProjects from './protected-projects.json';

export type SupabaseEnv = {
    NEXT_PUBLIC_SUPABASE_URL?: string;
    NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
    SUPABASE_SERVICE_ROLE_KEY?: string;
    NODE_ENV?: string;
};

export interface IsolationReport {
    ok: boolean;
    problems: string[];
    /** The project the env points at, when it could be read. */
    projectRef: string | null;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

/**
 * The variables the guard reads, named one by one. Next.js inlines
 * `process.env.X` property reads (and only those) into edge and browser code,
 * so passing `process.env` itself would see nothing there.
 */
export function supabaseEnv(): SupabaseEnv {
    return {
        NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
        NODE_ENV: process.env.NODE_ENV,
    };
}

/** "https://<project-ref>.supabase.co" -> "<project-ref>"; null for anything else. */
export function projectRefFromUrl(url: string | null | undefined): string | null {
    if (!url) return null;
    try {
        const m = new URL(url).hostname.match(/^([a-z0-9]{20})\.supabase\.(co|in)$/);
        return m ? m[1] : null;
    } catch {
        return null;
    }
}

function isLocalUrl(url: string | null | undefined): boolean {
    if (!url) return false;
    try {
        return LOCAL_HOSTS.has(new URL(url).hostname);
    } catch {
        return false;
    }
}

/** Payload of a legacy (JWT) Supabase key; null for the newer sb_* keys. */
function jwtPayload(key: string | undefined): Record<string, unknown> | null {
    const parts = (key || '').split('.');
    if (parts.length !== 3) return null;
    try {
        const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        return JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
    } catch {
        return null;
    }
}

const relink = () =>
    `Pin the right project with the factory: npm run vc:link -- ${VC_CONFIG.firmSlug} --ref <project-ref>.`;

/**
 * The synchronous checks: is a project pinned, does the env point at it, and
 * is each key the kind of key it claims to be. `server` adds the service-role
 * key, which only exists server-side.
 */
export function checkSupabaseConfig(env: SupabaseEnv, opts: { server: boolean }): IsolationReport {
    const problems: string[] = [];
    const pinned = VC_CONFIG.supabaseProjectRef;
    const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    let ref: string | null = null;

    if (!pinned) {
        problems.push(`${VC_CONFIG.firmName} is not linked to a Supabase project yet (supabaseProjectRef is empty in src/lib/vc-config.ts). ${relink()}`);
    }
    if (!url) problems.push('NEXT_PUBLIC_SUPABASE_URL is not set.');
    if (!anon) problems.push('NEXT_PUBLIC_SUPABASE_ANON_KEY is not set.');

    if (url) {
        if (pinned === 'local') {
            ref = 'local';
            if (!isLocalUrl(url)) problems.push(`This instance is pinned to a local Supabase, but NEXT_PUBLIC_SUPABASE_URL is ${url}.`);
            if (env.NODE_ENV === 'production') problems.push('A local Supabase may only be used in development.');
        } else {
            ref = projectRefFromUrl(url);
            if (!ref) {
                problems.push('NEXT_PUBLIC_SUPABASE_URL must be the project URL, https://<project-ref>.supabase.co.');
            } else if (pinned && ref !== pinned) {
                problems.push(`NEXT_PUBLIC_SUPABASE_URL points at project ${ref}, but ${VC_CONFIG.firmName} is pinned to ${pinned}. This environment belongs to a different deployment.`);
            }
        }
    }

    if (anon) {
        if (anon.startsWith('sb_secret_')) {
            problems.push('NEXT_PUBLIC_SUPABASE_ANON_KEY holds a secret key. Anything NEXT_PUBLIC_ is shipped to every browser; use the anon / publishable key.');
        }
        const p = jwtPayload(anon);
        if (p && p.role !== 'anon') {
            problems.push(`NEXT_PUBLIC_SUPABASE_ANON_KEY is a "${String(p.role)}" key. Anything NEXT_PUBLIC_ is shipped to every browser; use the anon key.`);
        }
        if (p?.ref && pinned && pinned !== 'local' && p.ref !== pinned) {
            problems.push(`NEXT_PUBLIC_SUPABASE_ANON_KEY was issued for project ${String(p.ref)}, not ${pinned}.`);
        }
    }

    if (opts.server) {
        const service = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
        if (!service) {
            problems.push('SUPABASE_SERVICE_ROLE_KEY is not set.');
        } else {
            if (service === anon) problems.push('SUPABASE_SERVICE_ROLE_KEY is the same value as the anon key.');
            if (service.startsWith('sb_publishable_')) problems.push('SUPABASE_SERVICE_ROLE_KEY holds a publishable key, not a secret one.');
            const p = jwtPayload(service);
            if (p && p.role !== 'service_role') problems.push(`SUPABASE_SERVICE_ROLE_KEY is a "${String(p.role)}" key, not service_role.`);
            if (p?.ref && pinned && pinned !== 'local' && p.ref !== pinned) {
                problems.push(`SUPABASE_SERVICE_ROLE_KEY was issued for project ${String(p.ref)}, not ${pinned}.`);
            }
        }
    }

    return { ok: problems.length === 0, problems, projectRef: ref };
}

async function sha256Hex(value: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

const PROTECTED = new Set<string>(protectedProjects.projectRefSha256);

export async function isProtectedProjectRef(ref: string | null | undefined): Promise<boolean> {
    return !!ref && PROTECTED.has(await sha256Hex(ref));
}

/** The synchronous checks, plus the protected-project list. */
export async function checkSupabaseIsolation(env: SupabaseEnv, opts: { server: boolean }): Promise<IsolationReport> {
    const report = checkSupabaseConfig(env, opts);
    const candidates = new Set<string>();
    if (VC_CONFIG.supabaseProjectRef && VC_CONFIG.supabaseProjectRef !== 'local') candidates.add(VC_CONFIG.supabaseProjectRef);
    if (report.projectRef && report.projectRef !== 'local') candidates.add(report.projectRef);
    for (const key of [env.NEXT_PUBLIC_SUPABASE_ANON_KEY, opts.server ? env.SUPABASE_SERVICE_ROLE_KEY : undefined]) {
        const ref = jwtPayload(key)?.ref;
        if (typeof ref === 'string') candidates.add(ref);
    }
    for (const ref of candidates) {
        if (await isProtectedProjectRef(ref)) {
            report.problems.push(`Supabase project ${ref} belongs to a protected deployment. No factory-made instance may connect to it.`);
        }
    }
    report.ok = report.problems.length === 0;
    return report;
}

export async function assertSupabaseIsolation(env: SupabaseEnv, opts: { server: boolean }): Promise<void> {
    const report = await checkSupabaseIsolation(env, opts);
    if (!report.ok) throw new Error(isolationMessage(report.problems));
}

export function isolationMessage(problems: string[]): string {
    return `[${VC_CONFIG.firmSlug}] Supabase isolation check failed — refusing to run:\n  - ${problems.join('\n  - ')}`;
}

/**
 * The cheap check every Supabase client makes before it is constructed:
 * the URL must be this instance's own project. Throws otherwise.
 */
export function assertSupabaseTarget(url: string | null | undefined): void {
    const pinned = VC_CONFIG.supabaseProjectRef;
    if (!pinned) throw new Error(isolationMessage([`${VC_CONFIG.firmName} is not linked to a Supabase project. ${relink()}`]));
    if (pinned === 'local' ? isLocalUrl(url) : projectRefFromUrl(url) === pinned) return;
    throw new Error(isolationMessage([`Refusing to create a Supabase client for ${url || '(no URL)'}: ${VC_CONFIG.firmName} is pinned to ${pinned}.`]));
}

export type IdentityResult =
    | { status: 'match' | 'empty' }
    | { status: 'mismatch'; detail: string }
    | { status: 'unknown'; detail: string };

/**
 * Asks the database itself whose it is. The firm's organizations row is
 * seeded with this instance's own organizationId and slug, so a database
 * holding a different firm's row — keys pasted into the wrong deployment —
 * is caught even when every key is well-formed. A network failure is
 * "unknown", never a pass or a fail: it is retried on the next check.
 */
export async function verifyDatabaseIdentity(env: SupabaseEnv, timeoutMs = 4000): Promise<IdentityResult> {
    const url = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
    const key = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return { status: 'unknown', detail: 'Supabase env not set' };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(`${url}/rest/v1/organizations?select=id,slug`, {
            headers: { apikey: key, Authorization: `Bearer ${key}` },
            signal: controller.signal,
            cache: 'no-store',
        });
        if (!res.ok) return { status: 'unknown', detail: `organizations lookup answered ${res.status} — have the migrations been applied?` };
        const rows = (await res.json()) as { id: string; slug: string }[];
        if (rows.length === 0) return { status: 'empty' };
        const own = rows.find(r => r.id === VC_CONFIG.organizationId);
        if (own && own.slug === VC_CONFIG.firmSlug) return { status: 'match' };
        if (own) return { status: 'mismatch', detail: `the database's organization ${own.id} is "${own.slug}", not "${VC_CONFIG.firmSlug}"` };
        return { status: 'mismatch', detail: `the database belongs to ${rows.map(r => `"${r.slug}"`).join(', ')}, not "${VC_CONFIG.firmSlug}"` };
    } catch (err) {
        return { status: 'unknown', detail: err instanceof Error ? err.message : String(err) };
    } finally {
        clearTimeout(timer);
    }
}
