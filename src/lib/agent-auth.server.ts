// Server-only: build a Supabase client scoped to the request's bearer token.
// Used by the streaming chat server route (raw HTTP, no createServerFn middleware).
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { resolveSupabaseEndpointSync } from "@/lib/supabase-endpoint.server";

export function userClientFromRequest(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  // Same project as the browser client and the admin client: the BW_ own
  // project when configured, otherwise Lovable's env.
  const { url, key } = resolveSupabaseEndpointSync();
  if (!url || !key) throw new Error("Missing Supabase environment variable for account services.");
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
}
