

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


/* ------------------------------------------------------------------ */
/* Email verification codes                                            */
/* ------------------------------------------------------------------ */


/** Six random digits, uniform over the whole 000000-999999 range. */
async function randomSixDigits(): Promise<string> {
  const { randomInt } = await import("node:crypto");
  return String(randomInt(0, 1000000)).padStart(6, "0");
}


/**
 * Creates a fresh 6-digit verification code for the account, invalidates any
 * older live codes for the address, and emails the new one. Returns false
 * when the email could not be sent; callers decide how to degrade.
 */
async function issueEmailVerificationCode(email: string, userId: string): Promise<boolean> {
  const { sha256 } = await import("./auth-guard.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { sendVerificationCodeEmail } = await import("./auth-emails.server");


  const code = await randomSixDigits();
  const now = new Date().toISOString();


  // Consume older live codes so only the newest one is valid.
  await supabaseAdmin
    .from("email_verifications")
    .update({ consumed_at: now })
    .eq("email", email)
    .is("consumed_at", null);


  const { error } = await supabaseAdmin.from("email_verifications").insert({
    user_id: userId,
    email,
    code_hash: sha256(code),
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  });
  if (error) throw new Error(error.message);


  return sendVerificationCodeEmail(email, code);
}


/** Marks the profile verified and sends the welcome email exactly once. */
async function markVerifiedAndWelcome(userId: string, email: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { sendWelcomeEmail } = await import("./auth-emails.server");


  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("email_verified_at")
    .eq("id", userId)
    .maybeSingle();
  if (profile && profile.email_verified_at) return; // already verified once


  await supabaseAdmin
    .from("profiles")
    .update({ email_verified_at: new Date().toISOString() })
    .eq("id", userId);


  void sendWelcomeEmail(email).catch(() => undefined);
}


/** Verifies the 6-digit code and marks the account verified. */
export const verifyEmailSecure = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z
      .object({
        email: z.string().trim().toLowerCase().email("Enter a valid email address."),
        code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your email."),
      })
      .parse(data),
  )
  .handler(async ({ data }): Promise<{ ok: boolean; error?: string }> => {
    const { sha256, ipRateLimited, clientIp, createPublicAuthClient } = await import(
      "./auth-guard.server"
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");


    const ip = clientIp(getRequest().headers);
    if (await ipRateLimited(ip, 20, 15)) return { ok: false, error: TOO_MANY };


    const { data: row } = await supabaseAdmin
      .from("email_verifications")
      .select("*")
      .eq("email", data.email)
      .is("consumed_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();


    if (row) {
      if (row.attempts >= 5) return { ok: false, error: "Too many incorrect codes. Send yourself a new one." };
      if (row.code_hash !== sha256(data.code)) {
        await supabaseAdmin
          .from("email_verifications")
          .update({ attempts: row.attempts + 1 })
          .eq("id", row.id);
        return { ok: false, error: "That code didn't match. Check your email and try again." };
      }
      await supabaseAdmin
        .from("email_verifications")
        .update({ consumed_at: new Date().toISOString() })
        .eq("id", row.id);
      await markVerifiedAndWelcome(row.user_id, data.email);
      return { ok: true };
    }


    // No live code of ours on file: fall back to the provider's own OTP
    // (covers projects where Supabase's confirmation email is enabled).
    const supabase = createPublicAuthClient();
    const { data: otp, error: otpError } = await supabase.auth.verifyOtp({
      email: data.email,
      token: data.code,
      type: "email",
    });
    if (!otpError && otp.user) {
      await markVerifiedAndWelcome(otp.user.id, data.email);
      return { ok: true };
    }
    return { ok: false, error: "That code didn't match. Check your email and try again." };
  });


/** Sends a fresh verification code to an address that has one on file. */
export const resendEmailCode = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z
      .object({ email: z.string().trim().toLowerCase().email("Enter a valid email address.") })
      .parse(data),
  )
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const { ipRateLimited, clientIp, createPublicAuthClient } = await import(
      "./auth-guard.server"
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");


    const ip = clientIp(getRequest().headers);
    if (await ipRateLimited(ip, 6, 15)) return { ok: true }; // silent throttle


    const { data: row } = await supabaseAdmin
      .from("email_verifications")
      .select("user_id")
      .eq("email", data.email)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();


    if (row?.user_id) {
      try {
        await issueEmailVerificationCode(data.email, row.user_id);
      } catch (err) {
        console.error("Verification code resend failed:", err);
      }
      return { ok: true };
    }


    // Never mailed one of our codes: maybe the provider's own email applies.
    const supabase = createPublicAuthClient();
    await supabase.auth.resend({ email: data.email, type: "signup" }).catch(() => undefined);
    return { ok: true };
  });
