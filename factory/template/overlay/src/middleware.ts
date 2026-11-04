import { updateSession } from '@/lib/supabase/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import {
    checkSupabaseIsolation, isolationMessage, supabaseEnv, verifyDatabaseIdentity,
} from '@/lib/supabase-guard';
import { VC_CONFIG } from '@/lib/vc-config';

// Nothing is served until this instance has proved it is talking to its own
// Supabase project — see src/lib/supabase-guard.ts. The verdict is kept for
// the life of the isolate, since config cannot change under a running
// deployment; a database that could not be reached is asked again a minute
// later rather than counted as either a pass or a failure.
const UNKNOWN_RETRY_MS = 60_000;
let verdict: { problems: string[]; until: number } | null = null;
let inflight: Promise<string[]> | null = null;
let reported = false;

async function computeVerdict(): Promise<string[]> {
    const env = supabaseEnv();
    const report = await checkSupabaseIsolation(env, { server: true });
    if (!report.ok) {
        verdict = { problems: report.problems, until: Infinity };
        return report.problems;
    }
    const identity = await verifyDatabaseIdentity(env);
    if (identity.status === 'mismatch') {
        const problems = [`Database identity check failed: ${identity.detail}.`];
        verdict = { problems, until: Infinity };
        return problems;
    }
    verdict = { problems: [], until: identity.status === 'unknown' ? Date.now() + UNKNOWN_RETRY_MS : Infinity };
    return [];
}

function isolationProblems(): Promise<string[]> {
    if (verdict && verdict.until > Date.now()) return Promise.resolve(verdict.problems);
    inflight ??= computeVerdict().finally(() => { inflight = null; });
    return inflight;
}

const escapeHtml = (s: string) => s.replace(/[<>&"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch]!));

function refuse(request: NextRequest, problems: string[]) {
    if (!reported) {
        console.error(isolationMessage(problems));
        reported = true;
    }
    // The reasons name project refs and env vars: useful on a developer's
    // machine, not something to hand to the public.
    const shown = process.env.NODE_ENV === 'production' ? [] : problems;
    const message = 'This deployment failed its data-isolation check and is not serving requests.';
    if (request.nextUrl.pathname.startsWith('/api/')) {
        return NextResponse.json({ error: message, problems: shown }, { status: 503 });
    }
    const list = shown.length ? `<ul>${shown.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ul>` : '<p>Details are in the server log.</p>';
    return new NextResponse(
        `<!doctype html><meta charset="utf-8"><title>Service unavailable</title>
<body style="font:15px/1.6 system-ui,sans-serif;max-width:720px;margin:64px auto;padding:0 20px;color:#0f172a">
<h1 style="font-size:22px">Service unavailable</h1><p>${message}</p>${list}</body>`,
        { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } },
    );
}

export async function middleware(request: NextRequest) {
    // A firm without the WhatsApp bot has no WhatsApp API at all — not even the
    // public webhook Meta would call.
    if (!VC_CONFIG.features.whatsapp && request.nextUrl.pathname.startsWith('/api/whatsapp/')) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const problems = await isolationProblems();
    if (problems.length) return refuse(request, problems);
    return await updateSession(request);
}

export const config = {
    matcher: [
        /*
         * Match all request paths except static files and images
         */
        '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
};
