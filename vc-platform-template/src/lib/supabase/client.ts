import { createBrowserClient } from '@supabase/ssr';
import { assertSupabaseTarget } from '@/lib/supabase-guard';
import { SESSION_COOKIE } from '@/lib/vc-config';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export function createClient() {
    assertSupabaseTarget(SUPABASE_URL);
    return createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY, { cookieOptions: { name: SESSION_COOKIE } });
}
