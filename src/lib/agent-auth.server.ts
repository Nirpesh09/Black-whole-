// Server-only: build a Supabase client scoped to the request's bearer token.
// Used by the streaming chat server route (raw HTTP, no createServerFn middleware).
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export function userClientFromRequest(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  // Same pinned-live guard as the client bundle and the admin client: the
  // user's session token belongs to the live project, so a paused-project
  // URL here would make getUser() fail and every room call "unauthorized".
  const PAUSED_PROJECT_URL = "https://eaeluuiwakbgtcdlytia.supabase.co";
  const PINNED_LIVE_URL = "https://jmzinowvcsffqcqycsuw.supabase.co";
  const PINNED_LIVE_PUBLISHABLE_KEY = "sb_publishable_HUYpoANGU6U_gS6MVjI_jQ_rUTNa7L8";
  const envUrl = process.env.SUPABASE_URL;
  const url = envUrl === PAUSED_PROJECT_URL ? PINNED_LIVE_URL : envUrl!;
  const key =
    envUrl === PAUSED_PROJECT_URL
      ? PINNED_LIVE_PUBLISHABLE_KEY
      : (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY)!;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
}
