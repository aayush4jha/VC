-- ══════════════════════════════════════════════════════════════
-- VC Platform Factory — security hardening
-- Runs after every migration inherited from the original platform.
-- Safe to run more than once.
-- ══════════════════════════════════════════════════════════════

-- 1. "Service role full access" policies were created without a role, so they
--    applied to every role, anon and authenticated included. The anon key is
--    public by design (it ships in the browser bundle), so anyone holding it
--    could read and write these tables directly over the REST API, including
--    google_tokens, which holds every user's Google OAuth access and refresh
--    tokens.
--
--    The service role bypasses RLS and never needed these policies. Scoping
--    them to service_role keeps their name and intent and closes the hole.
--    The app reaches all six tables only through service-role API routes, so
--    nothing it does changes.
ALTER POLICY "Service role full access on google_tokens"    ON public.google_tokens    TO service_role;
ALTER POLICY "Service role full access on booking_tokens"   ON public.booking_tokens   TO service_role;
ALTER POLICY "Service role full access on audit_logs"       ON public.audit_logs       TO service_role;
ALTER POLICY "Service role full access on company_scores"   ON public.company_scores   TO service_role;
ALTER POLICY "Service role full access on company_feedback" ON public.company_feedback TO service_role;
ALTER POLICY "Service role full access on company_notes"    ON public.company_notes    TO service_role;

-- 2. Notifications and ingested emails accepted an insert from anyone
--    (WITH CHECK (true)), which let an anon-key holder put arbitrary
--    notifications in front of any user. Both are written only by
--    service-role routes.
ALTER POLICY "System can insert notifications"                ON public.notifications   TO service_role;
ALTER POLICY "Authenticated users can insert ingested emails" ON public.ingested_emails TO service_role;

-- 3. on_auth_user_created gave every new auth user a profile row. A profile
--    row is what membership means on this platform (middleware and every API
--    route admit anyone who has one), and Google sign-in creates the auth
--    user before /auth/callback runs, so the trigger let any Google account
--    in as an analyst and bypassed the pending_invites allowlist entirely.
--    /auth/callback and /api/me already create the profile for invited users
--    and super-admins, which is the only path that should.
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();
