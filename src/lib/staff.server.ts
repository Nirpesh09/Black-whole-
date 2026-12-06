// Server-only staff positions. Source of truth: public.staff_role(uid), which
// reads platform_owners and user_roles in the database — never client input.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type StaffRole = "owner" | "super_admin" | "admin" | "moderator";
const RANK: Record<StaffRole, number> = { moderator: 1, admin: 2, super_admin: 3, owner: 4 };

export async function getStaffRole(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<StaffRole | null> {
  const { data, error } = await supabase.rpc("staff_role", { _user_id: userId });
  if (error) throw new Error("Authorization check failed");
  const role = (data as StaffRole | null) ?? null;
  // A banned or suspended staff account holds no staff position anywhere.
  if (role && role !== "owner") {
    const { isAccountBlocked } = await import("./moderation.server");
    if (await isAccountBlocked(userId)) return null;
  }
  return role;
}

export function atLeast(role: StaffRole | null, min: StaffRole): boolean {
  return !!role && RANK[role] >= RANK[min];
}

/** Throws unless the caller holds at least `min` AND a live admin-portal grant. */
export async function requireStaff(
  supabase: SupabaseClient<Database>,
  userId: string,
  min: StaffRole,
): Promise<StaffRole> {
  const role = await getStaffRole(supabase, userId);
  if (!atLeast(role, min)) throw new Error("FORBIDDEN");
  // A suspended or banned staff account loses every staff power immediately,
  // even with a still-live portal grant. The owner is never locked out here.
  if (role !== "owner") {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: mod, error: modErr } = await supabaseAdmin
      .from("account_moderation")
      .select("status, suspended_until")
      .eq("user_id", userId)
      .maybeSingle();
    if (modErr) throw new Error("Authorization check failed");
    const blocked =
      mod?.status === "banned" ||
      (mod?.status === "suspended" &&
        (!mod.suspended_until || new Date(mod.suspended_until).getTime() > Date.now()));
    if (blocked) throw new Error("FORBIDDEN");
  }
  const { hasValidGrant } = await import("./admin-session.server");
  if (!(await hasValidGrant(userId))) {
    throw new Error("ADMIN_GRANT_REQUIRED: sign in through the admin portal");
  }
  return role!;
}
