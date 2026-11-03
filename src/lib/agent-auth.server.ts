// Server-only: build a Supabase client scoped to the request's bearer token.
// Used by the streaming chat server route (raw HTTP, no createServerFn middleware).
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export function userClientFromRequest(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  // Same project as the browser client and the admin client: follow the env.
  const url = process.env.SUPABASE_URL!;
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "";
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
}
