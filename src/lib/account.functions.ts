// Account self-service server functions: password change, onboarding and
// two-factor recovery codes. Split out of security.functions.ts so each
// module stays small; security.functions re-exports everything here, so
// existing imports keep working.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { validatePasswordPolicy } from "./password-policy";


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
