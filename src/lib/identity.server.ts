// Identity resolution (server) — provider sync plus the tick tier.
//
// Sign-in hands us the provider's claims: Google and GitHub send a name and an
// avatar, email sends neither. This module copies those into the profile once
// (never overwriting a name or photo the user set themselves), records which
// provider the account came from, and resolves the verification tier from the
// service-role-only staff columns.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { RawIdentity } from "@/lib/identity";

type Claims = {
  email?: string;
  user_metadata?: Record<string, unknown>;
  app_metadata?: Record<string, unknown>;
};

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Google/GitHub/etc. from the claims, falling back to the email/password path. */
export function providerFromClaims(claims: Claims): string {
  const provider =
    str((claims.app_metadata as Record<string, unknown> | undefined)?.provider) ??
    str((claims.app_metadata as Record<string, unknown> | undefined)?.providers as unknown as string);
  if (provider) return provider.toLowerCase();
  return claims.email ? "email" : "email";
}

/**
 * Copy the provider's name/photo onto the profile when it is missing.
 * Idempotent: runs on every sign-in, writes only what is empty.
 */
export async function syncProviderIdentity(userId: string, claims: Claims): Promise<void> {
  try {
    const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;
    const provider = providerFromClaims(claims);
    const providerName =
      str(meta.full_name) ?? str(meta.name) ?? str(meta.display_name) ?? str(meta.username);
    const providerAvatar =
      str(meta.avatar_url) ?? str(meta.picture) ?? str(meta.avatar);

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("display_name, avatar_url, auth_provider, provider_synced_at")
      .eq("id", userId)
      .maybeSingle();
    if (!profile) return;

    const patch: Record<string, unknown> = {};
    if (!str(profile.avatar_url) && providerAvatar) patch.avatar_url = providerAvatar;
    if (!str(profile.display_name) && providerName) patch.display_name = providerName;
    if (!str(profile.auth_provider)) patch.auth_provider = provider;
    if (!profile.provider_synced_at) patch.provider_synced_at = new Date().toISOString();
    if (Object.keys(patch).length === 0) return;

    await supabaseAdmin.from("profiles").update(patch as never).eq("id", userId);
  } catch (error) {
    // Identity sync must never block a sign-in.
    console.error("[identity] provider sync failed", error);
  }
}

/** The public-safe identity card for one user. */
export async function resolveIdentity(userId: string): Promise<RawIdentity | null> {
  const [{ data: profile }, roleRes, isAdminRes] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      // NOTE: `plan` is deliberately NOT selected here. The plan is never
      // read from profiles (3.2 Critical: the column was user-writable);
      // it comes from resolveUserPlan, which derives it from subscriptions
      // only. The staff ticks below are trigger-frozen for non-service
      // roles (migration 20261115000002), and staff_role() is the primary
      // source — the profile columns are only a fallback for rows the
      // staff tables have not caught up with.
      .select("display_name, username, avatar_url, auth_provider, is_owner, staff_tier")
      .eq("id", userId)
      .maybeSingle(),
    // platform_owners + user_roles, the existing source of truth for staff.
    supabaseAdmin.rpc("staff_role", { _user_id: userId }),
    supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "admin" }),
  ]);
  const staffRole = (roleRes.data as string | null) ?? null;
  const isAdmin = isAdminRes.data;
  if (!profile) return null;
  const row = profile as {
    display_name?: string | null;
    username?: string | null;
    avatar_url?: string | null;
    auth_provider?: string | null;
    is_owner?: boolean | null;
    staff_tier?: string | null;
  };
  const tick =
    staffRole === "owner" || row.is_owner || row.staff_tier === "owner"
      ? "owner"
      : staffRole === "super_admin" || row.staff_tier === "super_admin"
        ? "super_admin"
        : staffRole === "admin" ||
            staffRole === "moderator" ||
            row.staff_tier === "admin" ||
            isAdmin
          ? "admin"
          : null;
  // One plan everywhere: the effective plan from subscriptions only
  // (resolveUserPlan) — never the profiles row, which is how the chat
  // bubble could read "Free" while the workspace menu read "Pro". A
  // resolveUserPlan failure falls back to "free", never to a stored
  // profile value: a billing read that fails must never grant a paid
  // plan. An owner with no paid plan recorded is the owner plan, not
  // Free.
  const { resolveUserPlan } = await import("@/lib/credits.server");
  const effectivePlan = await resolveUserPlan(userId).catch(() => "free");
  const plan =
    tick === "owner"
      ? effectivePlan !== "free"
        ? effectivePlan
        : "premium"
      : effectivePlan;
  return {
    display_name: row.display_name ?? row.username ?? null,
    avatar_url: row.avatar_url ?? null,
    plan,
    provider: row.auth_provider ?? null,
    tick,
  };
}
