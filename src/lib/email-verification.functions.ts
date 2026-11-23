// Email verification codes: the 6-digit two-step check for new accounts.
// Split out of security.functions.ts so each module stays small;
// security.functions re-exports everything here, so existing imports of
// "@/lib/security.functions" keep working.
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";


const TOO_MANY =
  "Too many attempts from this network. Wait a few minutes and try again.";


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
export async function issueEmailVerificationCode(
  email: string,
  userId: string,
): Promise<boolean> {
  const { sha256 } = await import("./auth-guard.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { sendVerificationCodeEmail } = await import("./auth-emails.server");

  const code = await randomSixDigits();
  const now = new Date().toISOString();

  // Per-code salt (audit 2.3): the old code stored an unsalted SHA-256 of
  // a 6-digit code — trivially brute-forceable offline if the table ever
  // leaked (1M possibilities). The hash is now SHA-256(salt + ":" +
  // code) with a fresh 128-bit salt per code (column code_salt,
  // migration 20261115000002).
  const { randomBytes } = await import("node:crypto");
  const salt = randomBytes(16).toString("hex");

  // Consume older live codes so only the newest one is valid.
  await supabaseAdmin
    .from("email_verifications")
    .update({ consumed_at: now })
    .eq("email", email)
    .is("consumed_at", null);

  const { error } = await supabaseAdmin.from("email_verifications").insert({
    user_id: userId,
    email,
    code_hash: sha256(`${salt}:${code}`),
    code_salt: salt,
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  } as never);
  if (error) throw new Error(error.message);

  return sendVerificationCodeEmail(email, code);
}


/** Marks verification complete; welcome is sent after successful sign-in. */
async function markVerifiedAndWelcome(userId: string, email: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("email_verified_at")
    .eq("id", userId)
    .maybeSingle();
  if (profile && profile.email_verified_at) return;

  await supabaseAdmin
    .from("profiles")
    .update({ email_verified_at: new Date().toISOString() })
    .eq("id", userId);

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
      if (row.attempts >= 5) {
        return { ok: false, error: "Too many incorrect codes. Send yourself a new one." };
      }
      // Salted hash (audit 2.3): SHA-256(salt + ":" + code). Rows issued
      // before migration 20261115000002 have no salt — those verify
      // against the legacy unsalted hash. They expire within 15 minutes
      // of the deploy, so the fallback window is tiny by construction.
      const salt = (row as unknown as { code_salt?: string | null }).code_salt ?? null;
      const expected = salt ? sha256(`${salt}:${data.code}`) : sha256(data.code);
      if (row.code_hash !== expected) {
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
    const supabase = await createPublicAuthClient();
    // Signup confirmation codes verify as type "signup"; "email" only
    // covers magic-link OTPs. Try both so a valid code is never rejected
    // for carrying the wrong label.
    for (const otpType of ["signup", "email"] as const) {
      const { data: otp, error: otpError } = await supabase.auth.verifyOtp({
        email: data.email,
        token: data.code,
        type: otpType,
      });
      if (!otpError && otp.user) {
        await markVerifiedAndWelcome(otp.user.id, data.email);
        return { ok: true };
      }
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
    const supabase = await createPublicAuthClient();
    await supabase.auth.resend({ email: data.email, type: "signup" }).catch(() => undefined);
    return { ok: true };
  });
