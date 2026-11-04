import type { NextConfig } from "next";
import { checkSupabaseIsolation, isolationMessage } from "./src/lib/supabase-guard";

const nextConfig: NextConfig = {
  env: {
    // Baked into the client bundle at build time. Compared against the
    // running deployment's own SHA so a tab left open across a deploy can
    // say so instead of quietly showing yesterday's interface.
    NEXT_PUBLIC_BUILD_SHA: process.env.VERCEL_GIT_COMMIT_SHA || 'dev',
  },
};

// The build is the first place a deployment can be caught pointing at the
// wrong Supabase project, before NEXT_PUBLIC_SUPABASE_URL is baked into the
// browser bundle — so a build, a dev server or a start with this firm's
// Supabase env missing or wrong stops here. The service-role key is checked
// when present (Vercel provides it at build time; a CI build may not).
export default async function config(): Promise<NextConfig> {
  const report = await checkSupabaseIsolation({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    NODE_ENV: process.env.NODE_ENV,
  }, { server: !!process.env.SUPABASE_SERVICE_ROLE_KEY });
  if (!report.ok) throw new Error(isolationMessage(report.problems));
  return nextConfig;
}
