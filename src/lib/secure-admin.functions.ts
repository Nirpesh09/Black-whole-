import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Isolated admin access. Reaching the admin console requires, on the server:
 *   1. a real `admin` row in user_roles (has_role), and
 *   2. a fresh TOTP verification, which mints a short-lived httpOnly grant.
 * A normal signed-in session alone is never sufficient.
 */

export const ADMIN_GRANT_MINUTES = 30;
export const ADMIN_RATE_LIMIT = 5;
export const ADMIN_RATE_WINDOW_MIN = 15;
export const ADMIN_BLOCK_MINUTES = 60;

export type AdminEntryState = {
  isAdmin: boolean;
  isOwner: boolean;
  staffRole: "owner" | "super_admin" | "admin" | "moderator" | null;
  hasMfa: boolean;
  hasBiometric: boolean;
  hasGrant: boolean;
  blocked: boolean;
  blockedMinutes: number;
  attemptsLeft: number;
  knownDevice: boolean;
  ipFlagged: boolean;
  ipReason: string | null;
  gate: "ok" | "host" | "vpn" | "pending" | "allowlist";
  gateMessage: string | null;
};

/** What the admin entry screen should show for this visitor. */
export const getAdminEntryState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ fp: z.string().max(400).nullish() }).parse(d ?? {}))
  .handler(async ({ data, context }): Promise<AdminEntryState> => {
    const admin = await import("./admin-session.server");
    const device = await import("./admin-device.server");
    const request = getRequest();
    const ip = admin.clientIpOf(request.headers);
    const fingerprint = device.fingerprintOf(request.headers, data.fp ?? null);


    const { getStaffRole } = await import("./staff.server");
    const staffRole = await getStaffRole(context.supabase, context.userId);
    const isAdminRow = !!staffRole;
    const isAdmin = !!isAdminRow;

    const block = isAdmin ? await admin.getIpBlock(ip) : 0;
    const attempts = isAdmin ? await admin.recentFailures(ip) : 0;

    const { data: factors } = await context.supabase.auth.mfa.listFactors();
    const hasMfa = (factors?.totp ?? []).some((f) => f.status === "verified");
    const { listCredentials } = await import("./webauthn.server");
    const hasBiometric = (await listCredentials(context.userId)).length > 0;

    const { data: ownerRow } = await context.supabase.rpc("is_owner", {
      _user_id: context.userId,
    });
    const gate = isAdmin
      ? await device.enforceAdminGate({
          headers: request.headers,
          userId: context.userId,
          email: (context.claims?.email as string | undefined) ?? null,
          isOwner: !!ownerRow,
          clientSignal: data.fp ?? null,
        })
      : null;
    const knownDevice = isAdmin ? await device.isKnownDevice(context.userId, fingerprint) : true;
    const intel = gate?.intel ?? null;
    const ipFlagged = !!intel && (intel.vpn || intel.proxy || intel.tor);

    return {
      isAdmin,
      isOwner: !!ownerRow,
      staffRole,
      hasMfa,
      hasBiometric,
      hasGrant: gate?.ok ? await admin.hasValidGrant(context.userId) : false,
      gate: !gate || gate.ok ? "ok" : gate.reason,
      gateMessage: gate && !gate.ok ? gate.error : null,
      blocked: block > 0,
      blockedMinutes: block,
      attemptsLeft: Math.max(0, ADMIN_RATE_LIMIT - attempts),
      knownDevice,
      ipFlagged,
      ipReason: ipFlagged
        ? [intel?.vpn && "VPN", intel?.proxy && "proxy", intel?.tor && "Tor"]
            .filter(Boolean)
            .join(" / ")
        : null,
    };
  });

/**
 * Verifies a TOTP code against the user's enrolled factor and, on success,
 * mints the encrypted 30-minute admin grant cookie.
 */
export const unlockAdminConsole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ code: z.string().min(6).max(20), fp: z.string().max(400).nullish() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const admin = await import("./admin-session.server");
    const request = getRequest();
    const ip = admin.clientIpOf(request.headers);
    const ua = request.headers.get("user-agent");
    const email = (context.claims?.email as string | undefined) ?? null;

    const { getStaffRole } = await import("./staff.server");
    const staffRole = await getStaffRole(context.supabase, context.userId);
    const isAdminRow = !!staffRole;
    if (!isAdminRow) {
      await admin.logAttempt({ userId: context.userId, email, ip, ua, outcome: "denied", detail: "not an admin" });
      await admin.escalate(ip);
      return { ok: false as const, error: "Access denied." };
    }

    const blocked = await admin.getIpBlock(ip);
    if (blocked > 0) {
      return { ok: false as const, error: `Blocked. Try again in ${blocked} minutes.` };
    }

    const { data: ownerRow } = await context.supabase.rpc("is_owner", { _user_id: context.userId });
    const device = await import("./admin-device.server");
    const gate = await device.enforceAdminGate({
      headers: request.headers, userId: context.userId, email, isOwner: !!ownerRow, clientSignal: data.fp ?? null,
    });
    if (!gate.ok) return { ok: false as const, error: gate.error };

    const { data: factors } = await context.supabase.auth.mfa.listFactors();
    const factor = (factors?.totp ?? []).find((f) => f.status === "verified");
    if (!factor) {
      await admin.logAttempt({ userId: context.userId, email, ip, ua, outcome: "denied", detail: "no verified TOTP factor" });
      return { ok: false as const, error: "Enrol two-factor authentication before using the admin console.", needsMfa: true };
    }

    const code = data.code.trim().replace(/\s/g, "");
    let verified = false;

    if (/^\d{6}$/.test(code)) {
      const { data: challenge, error: challengeError } = await context.supabase.auth.mfa.challenge({
        factorId: factor.id,
      });
      if (!challengeError && challenge) {
        const { error: verifyError } = await context.supabase.auth.mfa.verify({
          factorId: factor.id,
          challengeId: challenge.id,
          code,
        });
        verified = !verifyError;
      }
    } else {
      verified = await admin.consumeRecoveryCode(context.userId, code);
    }

    if (!verified) {
      await admin.logAttempt({ userId: context.userId, email, ip, ua, outcome: "failed", detail: "bad 2FA code" });
      const failures = await admin.escalate(ip);
      return {
        ok: false as const,
        error:
          failures >= ADMIN_RATE_LIMIT
            ? `Too many attempts. This IP is blocked for ${ADMIN_BLOCK_MINUTES} minutes.`
            : "Incorrect code.",
      };
    }

    // G2/G3: correct password + correct 2FA is still not enough from an
    // unrecognised device or a VPN/proxy/Tor exit. Both require a real emailed
    // step-up code before any grant is minted. Non-owners on a VPN/proxy/Tor
    // exit are blocked outright by the gate; the owner is routed to the
    // step-up below instead of being locked out by an IP-intelligence flag.
    const fingerprint = gate.fingerprint;
    const intel = gate.intel;

    if (gate.bootstrap) {
      const reason = "owner's first trusted browser";
      await admin.logAttempt({
        userId: context.userId,
        email,
        ip,
        ua,
        outcome: "denied",
        detail: `step-up required: ${reason}${intel.country ? ` from ${intel.country}` : ""}`,
      });
      if (!email) {
        return { ok: false as const, error: "No email on this account for step-up verification." };
      }
      const sent = await device.startStepUp({
        userId: context.userId,
        email,
        fingerprint,
        reason,
        ip,
      });
      return {
        ok: false as const,
        stepUp: true as const,
        reason,
        location: intel.country,
        error: sent.sent
          ? `Extra check required (${reason}). We emailed a one-time code to ${email}.`
          : `Extra check required (${reason}), but the code could not be sent: ${sent.error}`,
      };
    }

    await device.rememberDevice(context.userId, fingerprint, ua, ip, intel.country);
    await admin.mintGrant(context.userId);
    await admin.logAttempt({
      userId: context.userId,
      email,
      ip,
      ua,
      outcome: "success",
      detail: intel.country ? `known device · ${intel.country}` : "known device",
    });
    return { ok: true as const };
  });

/**
 * Completes a step-up: verifies the real emailed one-time code, trusts this
 * device and mints the admin grant.
 */
export const verifyAdminStepUp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ code: z.string().min(4).max(12), fp: z.string().max(400).nullish() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const admin = await import("./admin-session.server");
    const device = await import("./admin-device.server");
    const request = getRequest();
    const ip = admin.clientIpOf(request.headers);
    const ua = request.headers.get("user-agent");
    const email = (context.claims?.email as string | undefined) ?? null;
    if (!email) return { ok: false as const, error: "No email on this account." };

    const { getStaffRole } = await import("./staff.server");
    const staffRole = await getStaffRole(context.supabase, context.userId);
    const isAdminRow = !!staffRole;
    if (!isAdminRow) return { ok: false as const, error: "Access denied." };

    const { data: ownerRow } = await context.supabase.rpc("is_owner", { _user_id: context.userId });
    const gate = await device.enforceAdminGate({
      headers: request.headers, userId: context.userId, email, isOwner: !!ownerRow, clientSignal: data.fp ?? null,
    });
    if (!gate.ok) return { ok: false as const, error: gate.error };
    const fingerprint = gate.fingerprint;
    const intel = gate.intel;
    const result = await device.verifyStepUp({
      userId: context.userId,
      email,
      code: data.code,
      fingerprint,
      ip,
      country: intel.country,
      label: ua,
    });
    if (!result.ok) {
      await admin.logAttempt({
        userId: context.userId,
        email,
        ip,
        ua,
        outcome: "failed",
        detail: `step-up failed: ${result.error}`,
      });
      await admin.escalate(ip);
      return { ok: false as const, error: result.error ?? "Verification failed." };
    }

    await admin.mintGrant(context.userId);
    await admin.logAttempt({
      userId: context.userId,
      email,
      ip,
      ua,
      outcome: "success",
      detail: "step-up verified · new device trusted",
    });
    return { ok: true as const };
  });

export const lockAdminConsole = createServerFn({ method: "POST" }).handler(async () => {
  const admin = await import("./admin-session.server");
  await admin.clearGrant();
  return { ok: true as const };
});

/** Admin login log, itself gated by admin role + a live grant. */
export const listAdminLoginLog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await import("./admin-session.server");
    await admin.requireAdminGrant(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("admin_login_log")
      .select("id, email, ip_address, user_agent, outcome, detail, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    return { rows: data ?? [] };
  });

async function requireOwnerGrant(supabase: Parameters<typeof import("./admin-session.server").requireAdminGrant>[0], userId: string) {
  const admin = await import("./admin-session.server");
  await admin.requireAdminGrant(supabase, userId);
  const { data } = await supabase.rpc("is_owner", { _user_id: userId });
  if (!data) throw new Error("FORBIDDEN");
}

/** Owner-only: every admin browser, approved or waiting. */
export const listAdminDevices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireOwnerGrant(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("admin_known_devices")
      .select("id, user_id, label, ip, country, approved, first_seen, last_seen")
      .order("approved", { ascending: true })
      .order("last_seen", { ascending: false })
      .limit(100);
    const ids = [...new Set((data ?? []).map((d) => d.user_id))];
    const emails: Record<string, string> = {};
    // Parallel lookup instead of N sequential admin API round-trips.
    await Promise.all(
      ids.map(async (id) => {
        const { data: u } = await supabaseAdmin.auth.admin.getUserById(id);
        if (u?.user?.email) emails[id] = u.user.email;
      }),
    );
    return { rows: (data ?? []).map((d) => ({ ...d, email: emails[d.user_id] ?? null })) };
  });

/** Owner-only: approve or remove an admin browser. */
export const setAdminDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), action: z.enum(["approve", "remove"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireOwnerGrant(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.action === "approve") {
      await supabaseAdmin
        .from("admin_known_devices")
        .update({ approved: true, approved_by: context.userId, approved_at: new Date().toISOString() })
        .eq("id", data.id);
    } else {
      await supabaseAdmin.from("admin_known_devices").delete().eq("id", data.id);
    }
    return { ok: true as const };
  });
