// Runs once when the server process starts. A deployment whose environment
// points at the wrong Supabase project, or at a protected one, stops here,
// before it can serve a page or touch a row. Middleware enforces the same
// rules per request, for runtimes where a failed boot hook does not stop the
// server outright.

export async function register() {
    if (process.env.NEXT_RUNTIME !== 'nodejs') return;

    const { checkSupabaseIsolation, isolationMessage, supabaseEnv, verifyDatabaseIdentity } =
        await import('./lib/supabase-guard');
    const { VC_CONFIG } = await import('./lib/vc-config');

    const env = supabaseEnv();
    const report = await checkSupabaseIsolation(env, { server: true });
    if (!report.ok) throw new Error(isolationMessage(report.problems));

    const identity = await verifyDatabaseIdentity(env);
    if (identity.status === 'mismatch') {
        throw new Error(isolationMessage([`Database identity check failed: ${identity.detail}.`]));
    }
    if (identity.status === 'unknown') {
        console.warn(`[${VC_CONFIG.firmSlug}] Could not confirm the database identity at boot (${identity.detail}). Middleware keeps checking.`);
    } else {
        console.log(`[${VC_CONFIG.firmSlug}] Supabase isolation verified: project ${report.projectRef}.`);
    }
}
