import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { validatePasswordPolicy } from "./password-policy";

// supabase-js reports network-level failures (dead/unreachable Supabase
// project) as errors whose `message` is the JSON of a bodyless object, which
// renders to users as a bare "{}". Map anything unreadable to a clear message
// instead of leaking it to the sign-in form.
function readableAuthError(error: unknown): string | null {
  const raw =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message?: unknown }).message ?? "")
      : "";
  const cleaned = raw.trim();
  if (!cleaned || cleaned === "{}" || cleaned === "[object Object]") {
    return "The login service is unreachable right now. Please try again in a moment.";
  }
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|network/i.test(cleaned)) {
    return "The login service is unreachable right now. Please try again in a moment.";
  }
  return cleaned;
}


const credentials = z.object({
  // Normalised server-side so "  Me@Example.COM " and "me@example.com" are the
  // same account for lockout counting as well as for the provider.
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(5)
    .max(255)
    .email("Enter a valid email address."),
  password: z.string().min(1).max(200),
  displayName: z.string().trim().min(2).max(80).optional(),
});

const TOO_MANY =
  "Too many attempts from this network. Wait a few minutes and try again.";

/** The single, unlisted entry point administrators must use. */
export const ADMIN_SIGN_IN_PATH = "/auth?admin=1";

export type AuthResult =
  | { ok: true; accessToken: string; refreshToken: string; needsEmailConfirm?: false }
  | { ok: true; needsEmailConfirm: true }
  | { ok: false; error: string; adminPortal?: boolean };

/**
 * Server-side sign-up. The password policy is enforced here (and by the
 * provider's leaked-password check), never only in the browser.
 */
export const signUpSecure = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => credentials.parse(data))
  .handler(async ({ data }): Promise<AuthResult> => {
    const policyError = validatePasswordPolicy(data.password);
    if (policyError) return { ok: false, error: policyError };

    const { createPublicAuthClient, ipRateLimited, recordLoginAttempt, clientIp } = await import(
      "./auth-guard.server"
    );

    // Sign-up is rate limited per network so one machine cannot mint accounts
    // in bulk. The threshold is deliberately tighter than the sign-in one.
    const ip = clientIp(getRequest().headers);
    if (await ipRateLimited(ip, 10, 60)) return { ok: false, error: TOO_MANY };
    await recordLoginAttempt(data.email, ip, false);

    const supabase = createPublicAuthClient();
    const { data: result, error } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        data: {
          display_name: data.displayName?.trim() || data.email.split("@")[0],
          full_name: data.displayName?.trim() || undefined,
        },
      },
    });

    if (error) return { ok: false, error: error.message };
    // Clears the failure marker written above so a successful sign-up never
    // counts towards the new account's lockout window.
    await recordLoginAttempt(data.email, ip, true);
    if (!result.session) return { ok: true, needsEmailConfirm: true };
    return {
      ok: true,
      accessToken: result.session.access_token,
      refreshToken: result.session.refresh_token,
    };
  });

/**
 * Server-side sign-in with real account lockout: 10 failed attempts within
 * 15 minutes locks the account, tracked in the database (not the browser).
 */
export const signInSecure = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    credentials
      .omit({ displayName: true })
      .extend({ adminPortal: z.boolean().optional() })
      .parse(data),
  )
  .handler(async ({ data }): Promise<AuthResult> => {
    const {
      createPublicAuthClient,
      lockoutMinutesRemaining,
      recordLoginAttempt,
      clientIp,
      ipRateLimited,
    } = await import("./auth-guard.server");

    const ip = clientIp(getRequest().headers);
    if (await ipRateLimited(ip)) return { ok: false, error: TOO_MANY };
    const locked = await lockoutMinutesRemaining(data.email);
    if (locked > 0) {
      return {
        ok: false,
        error: `Too many failed attempts. This account is locked for ${locked} more minute${locked === 1 ? "" : "s"}.`,
      };
    }

    const supabase = createPublicAuthClient();
    const { data: result, error } = await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });

    if (error || !result.session) {
      await recordLoginAttempt(data.email, ip, false);
      const remaining = await lockoutMinutesRemaining(data.email);
      return {
        ok: false,
        error:
          remaining > 0
            ? `Too many failed attempts. This account is locked for ${remaining} minutes.`
            : (readableAuthError(error) ?? "Invalid email or password."),
      };
    }

    await recordLoginAttempt(data.email, ip, true);

    // Administrators may not sign in through the normal form. The check runs
    // server-side against the real role table, after the password is verified,
    // so it never reveals which addresses are administrators.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: staffRole } = await supabaseAdmin.rpc("staff_role", {
      _user_id: result.user.id,
    });
    const isAdmin = !!staffRole;
    // The admin portal only signs in staff. Ordinary accounts get the same
    // generic refusal, so the portal never confirms which accounts exist.
    if (!isAdmin && data.adminPortal) {
      return { ok: false, error: "This sign-in is for Black Whole staff only." };
    }
    if (isAdmin && !data.adminPortal) {
      return {
        ok: false,
        adminPortal: true,
        error:
          "This is an administrator account. Don't sign in here — use the secure admin entry point.",
      };
    }

    return {
      ok: true,
      accessToken: result.session.access_token,
      refreshToken: result.session.refresh_token,
    };
  });

/** Enforces the policy when a signed-in user changes their password. */
export const changePasswordSecure = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ password: z.string().max(200) }).parse(data))
  .handler(async ({ data, context }) => {
    const policyError = validatePasswordPolicy(data.password);
    if (policyError) return { ok: false as const, error: policyError };
    const { error } = await context.supabase.auth.updateUser({ password: data.password });
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

/* ------------------------------------------------------------------ */
/* Onboarding                                                          */
/* ------------------------------------------------------------------ */

export const USER_ROLES = [
  "Founder / entrepreneur",
  "Developer / engineer",
  "Designer",
  "Marketer",
  "Student / learning",
] as const;

export const REFERRAL_SOURCES = [
  "Google search",
  "YouTube",
  "X / Twitter",
  "Friend or colleague",
  "TikTok / Instagram",
  "Other",
] as const;

export const getOnboardingStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("profiles")
      .select("display_name, user_role, referral_source, onboarding_completed_at")
      .eq("id", context.userId)
      .maybeSingle();
    return {
      completed: !!data?.onboarding_completed_at,
      displayName: data?.display_name ?? null,
    };
  });

export const completeOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        displayName: z.string().trim().min(2).max(60),
        userRole: z.enum(USER_ROLES),
        referralSource: z.enum(REFERRAL_SOURCES),
        referralSourceOther: z.string().trim().max(120).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    if (data.referralSource === "Other" && !data.referralSourceOther) {
      return { ok: false as const, error: "Tell us where you heard about Black Whole." };
    }
    const { error } = await context.supabase
      .from("profiles")
      .update({
        display_name: data.displayName,
        user_role: data.userRole,
        referral_source: data.referralSource,
        referral_source_other: data.referralSourceOther ?? null,
        onboarding_completed_at: new Date().toISOString(),
      })
      .eq("id", context.userId);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

/* ------------------------------------------------------------------ */
/* Two-factor recovery codes                                           */
/* ------------------------------------------------------------------ */

/** Generates 10 fresh single-use codes, replacing any unused ones. */
export const generateRecoveryCodes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { sha256, randomCode } = await import("./auth-guard.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    await supabaseAdmin.from("mfa_recovery_codes").delete().eq("user_id", context.userId).is("used_at", null);

    const codes = Array.from({ length: 10 }, () => randomCode());
    const { error } = await supabaseAdmin.from("mfa_recovery_codes").insert(
      codes.map((code) => ({ user_id: context.userId, code_hash: sha256(code) })),
    );
    if (error) return { ok: false as const, error: error.message, codes: [] as string[] };
    return { ok: true as const, codes };
  });

export const countRecoveryCodes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { count } = await context.supabase
      .from("mfa_recovery_codes")
      .select("id", { count: "exact", head: true })
      .is("used_at", null);
    return { remaining: count ?? 0 };
  });

/** Consumes one recovery code. Returns true only when a live code matched. */
export const useRecoveryCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ code: z.string().max(40) }).parse(data))
  .handler(async ({ data, context }) => {
    const { sha256 } = await import("./auth-guard.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const hash = sha256(data.code.trim().toUpperCase());
    const { data: row } = await supabaseAdmin
      .from("mfa_recovery_codes")
      .select("id")
      .eq("user_id", context.userId)
      .eq("code_hash", hash)
      .is("used_at", null)
      .maybeSingle();
    if (!row) return { ok: false as const };
    await supabaseAdmin
      .from("mfa_recovery_codes")
      .update({ used_at: new Date().toISOString() })
      .eq("id", row.id);
    return { ok: true as const };
  });
