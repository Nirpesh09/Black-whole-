// Server-only admin helpers. Never import from client components directly.
import type { Database } from "@/integrations/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Throws unless the caller is at least an admin (admin, super admin or owner)
 * AND holds a live admin grant issued by the /secure-admin-access portal.
 */
export async function assertAdmin(
  supabase: SupabaseClient<Database>,
  userId: string,
  min: "moderator" | "admin" = "admin",
): Promise<void> {
  const { requireStaff } = await import("./staff.server");
  await requireStaff(supabase, userId, min);
}
