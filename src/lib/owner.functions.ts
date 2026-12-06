import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Owner-only controls (G4). "Owner" is a real row in public.platform_owners,
 * seeded once in the database — never inferred from a hardcoded frontend
 * value. Every owner action is written to admin_audit_log.
 */
async function assertOwner(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  const { requireStaff } = await import("./staff.server");
  await requireStaff(supabase, userId, "owner");
}

async function audit(adminId: string, action: string, target: string | null, details: object) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("admin_audit_log").insert({
    admin_id: adminId,
    action,
    target_user_id: target,
    details: details as never,
  });
}

export const amIOwner = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc("is_owner", { _user_id: context.userId });
    return {
      isOwner: !!data,
      email: (context.claims?.email as string | undefined) ?? null,
      userId: context.userId,
    };
  });

export type AdminRow = {
  user_id: string;
  email: string;
  created_at: string | null;
  isOwner: boolean;
  role: string;
  lastLogin: string | null;
};

export const listAdmins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminRow[]> => {
    await assertOwner(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: roles }, { data: owners }, { data: users }] = await Promise.all([
      supabaseAdmin.from("user_roles").select("user_id, role, created_at").in("role", ["admin", "super_admin", "moderator"]),
      supabaseAdmin.from("platform_owners").select("user_id"),
      supabaseAdmin.auth.admin.listUsers({ perPage: 1000 }),
    ]);
    const ownerSet = new Set((owners ?? []).map((o) => o.user_id));
    const userMap = new Map((users?.users ?? []).map((u) => [u.id, u]));
    return (roles ?? []).map((r) => ({
      role: ownerSet.has(r.user_id) ? "owner" : r.role,
      user_id: r.user_id,
      email: userMap.get(r.user_id)?.email ?? "(unknown)",
      created_at: r.created_at,
      isOwner: ownerSet.has(r.user_id),
      lastLogin: userMap.get(r.user_id)?.last_sign_in_at ?? null,
    }));
  });

export const grantAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ email: z.string().email(), role: z.enum(["moderator", "admin", "super_admin"]).default("admin") }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: users } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    const target = (users?.users ?? []).find(
      (u) => u.email?.toLowerCase() === data.email.toLowerCase(),
    );
    if (!target) return { ok: false as const, error: "No account with that email address." };
    // Staff roles only go to accounts that proved control of the mailbox.
    // The auth provider's confirmed flag is not proof here (sign-ups can be
    // auto-confirmed), so require our own emailed-code verification, or a
    // Google sign-in whose address Google itself verified.
    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("email_verified_at")
      .eq("id", target.id)
      .maybeSingle();
    const providers = ((target.app_metadata ?? {}) as { providers?: unknown }).providers;
    const viaGoogle =
      Array.isArray(providers) &&
      providers.includes("google") &&
      (target.identities ?? []).some(
        (i) => i.provider === "google" && (i.identity_data as { email_verified?: unknown } | undefined)?.email_verified === true &&
          String((i.identity_data as { email?: unknown }).email ?? "").toLowerCase() === data.email.toLowerCase(),
      );
    if (!target.email_confirmed_at || (!prof?.email_verified_at && !viaGoogle)) {
      return { ok: false as const, error: "That account has not proved it owns this email address yet." };
    }
    // One position per person: clear old staff positions, then set the new one.
    await supabaseAdmin
      .from("user_roles")
      .delete()
      .eq("user_id", target.id)
      .in("role", ["admin", "super_admin", "moderator"]);
    const { error } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: target.id, role: data.role });
    if (error) return { ok: false as const, error: error.message };
    await audit(context.userId, "grant_staff", target.id, { email: data.email, role: data.role });
    return { ok: true as const };
  });

export const revokeAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: isTargetOwner } = await supabaseAdmin
      .from("platform_owners")
      .select("user_id")
      .eq("user_id", data.userId)
      .maybeSingle();
    if (isTargetOwner) return { ok: false as const, error: "The owner account cannot be revoked." };
    const { error } = await supabaseAdmin
      .from("user_roles")
      .delete()
      .eq("user_id", data.userId)
      .in("role", ["admin", "super_admin", "moderator"]);
    if (error) return { ok: false as const, error: error.message };
    await audit(context.userId, "revoke_admin", data.userId, {});
    return { ok: true as const };
  });

/** Full login/anomaly log — owner only, deliberately wider than the admin view. */
export const listAnomalies = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertOwner(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: logins }, { data: devices }] = await Promise.all([
      supabaseAdmin
        .from("admin_login_log")
        .select("id, email, ip_address, user_agent, outcome, detail, created_at")
        .order("created_at", { ascending: false })
        .limit(200),
      supabaseAdmin
        .from("admin_known_devices")
        .select("id, user_id, label, ip, country, first_seen, last_seen")
        .order("last_seen", { ascending: false })
        .limit(100),
    ]);
    return { logins: logins ?? [], devices: devices ?? [] };
  });
