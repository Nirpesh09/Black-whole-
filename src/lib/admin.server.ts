// Server-only admin helpers. Never import from client components directly.
import type { Database } from "@/integrations/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Throws unless the caller holds the admin role AND a live admin grant issued
 * by the isolated /secure-admin-access entry point (role + fresh 2FA).
 */
export async function assertAdmin(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  const { data, error } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  if (error) throw new Error("Authorization check failed");
  if (!data) throw new Error("FORBIDDEN");

  const { hasValidGrant } = await import("./admin-session.server");
  if (!(await hasValidGrant(userId))) {
    throw new Error("ADMIN_GRANT_REQUIRED: verify two-factor at /secure-admin-access");
  }
}
