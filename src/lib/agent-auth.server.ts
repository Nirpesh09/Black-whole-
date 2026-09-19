// Server-only: build a Supabase client scoped to the request's bearer token.
// Used by the streaming chat server route (raw HTTP, no createServerFn middleware).
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export function userClientFromRequest(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY)!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    },
  );
}
