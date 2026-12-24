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
  opts: { keepExisting?: boolean } = {},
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

  // Consume older live codes so only the newest one is valid — except on a
  // public resend, which anyone can trigger for any address and so must not
  // be able to invalidate the code the real mailbox owner already has.
  if (!opts.keepExisting) {
    await supabaseAdmin
      .from("email_verifications")
      .update({ consumed_at: now })
      .eq("email", email)
      .is("consumed_at", null);
  }

  const { saveVerificationCode } = await import("./email-verification-store.server");
  await saveVerificationCode(supabaseAdmin as never, {
    userId,
    email,
    code,
    salt,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    sha256,
  });

  if (!opts.keepExisting) {
    const { rememberVerification } = await import("./verification-request.server");
    await rememberVerification(email, userId);
  }
  return sendVerificationCodeEmail(email, code);
}


/** Marks verification complete; welcome is sent after successful sign-in. */
async function markVerifiedAndWelcome(userId: string, email: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // Even if the profile was verified before, bind fresh mailbox proof to the current address.

  await supabaseAdmin
    .from("profiles")
    .update({ email_verified_at: new Date().toISOString() })
    .eq("id", userId);

  // Server-only proof of mailbox ownership (users cannot edit app metadata).
  try {
    const { data: found } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (found?.user && found.user.email?.toLowerCase() === email.toLowerCase()) {
      await supabaseAdmin.auth.admin.updateUserById(userId, {
        app_metadata: { ...(found.user.app_metadata ?? {}), bw_email_verified: true, bw_email_verified_address: email.trim().toLowerCase() },
      });
    }
  } catch (err) {
    console.error("Could not record verified-email proof:", err);
  }
}


/** Mint a session for an address that just proved it owns its mailbox.
 * The verification code itself carries no session, so without this the user
 * has to sign in again by hand after verifying — and on a slow connection
 * that second sign-in is exactly where the login loop lived. Reuses the
 * Google bridge's redeem pattern (generateLink magiclink + redeemActionLink):
 * the browser never sees a link, it just receives tokens to store with
 * setSession(). Returns null when minting fails; callers then fall back to
 * manual sign-in, so verification itself never breaks. */
async function mintSessionForVerified(
  email: string,
): Promise<{ accessToken: string; refreshToken: string } | null> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { redeemActionLink } = await import("./github-login.functions");
    const { data: link, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email,
      options: {
        redirectTo: `${process.env.SITE_URL || "https://blackwhole.online"}/auth`,
      },
    });
    const actionLink = (link?.properties?.action_link as string | undefined) || null;
    if (linkError || !actionLink) return null;
    return await redeemActionLink(actionLink);
  } catch {
    return null;
  }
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
  .handler(async ({
    data,
  }): Promise<{ ok: boolean; error?: string; accessToken?: string; refreshToken?: string }> => {
    const { sha256, ipRateLimited, clientIp, createPublicAuthClient } = await import(
      "./auth-guard.server"
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const ip = clientIp(getRequest().headers);
    {
      const { checkBan, BAN_MESSAGE } = await import("./ban-enforcement.server");
      const verdict = await checkBan({ email: data.email, ip });
      if (verdict.banned) return { ok: false, error: BAN_MESSAGE };
    }
    if (await ipRateLimited(ip, 20, 15)) return { ok: false, error: TOO_MANY };
    // Guess limits are kept per network address + email, never on the code
    // row itself, so a stranger's wrong guesses cannot lock the owner out.
    {
      const { data: hits, error: counterError } = await supabaseAdmin.rpc("bw_rate_limit_hit", {
        p_key: `ev-guess:${ip ?? "unknown"}:${data.email}`,
        p_window_ms: 15 * 60_000,
      });
      if (typeof hits === "number" && hits > 6) return { ok: false, error: TOO_MANY };
      if (counterError || typeof hits !== "number") {
        const { checkRateLimit } = await import("./rate-limit");
        const fallback=checkRateLimit(getRequest(),{scope:"verify-email",limit:6,windowMs:15*60_000});
        if(!fallback.ok) return {ok:false,error:TOO_MANY};
      }
    }

    // Any of the few newest live codes is accepted (a public resend keeps
    // earlier codes valid).
    const { data: liveRows } = await supabaseAdmin
      .from("email_verifications")
      .select("*")
      .eq("email", data.email)
      .is("consumed_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(3);
    const rows = liveRows ?? [];
    const row = rows[0];

    if (row) {
      const usable = rows.filter((r) => r.attempts < 5);
      if (usable.length === 0) {
        return { ok: false, error: "Too many incorrect codes. Send yourself a new one." };
      }
      // Salted hash (audit 2.3): SHA-256(salt + ":" + code). Rows without a
      // salt verify against the legacy unsalted hash.
      const match = usable.find((r) => {
        const salt = (r as unknown as { code_salt?: string | null }).code_salt ?? null;
        const expected = salt ? sha256(`${salt}:${data.code}`) : sha256(data.code);
        return r.code_hash === expected;
      });
      if (!match) {
        return { ok: false, error: "That code didn't match. Check your email and try again." };
      }
      // Only the request that consumes the live code may establish a session.
      const { data: claimed, error: claimError } = await supabaseAdmin
        .from("email_verifications")
        .update({ consumed_at: new Date().toISOString() })
        .eq("email", data.email)
        .is("consumed_at", null)
        .gt("expires_at", new Date().toISOString())
        .select("id");
      if (claimError || !claimed?.some(entry=>entry.id===match.id)) {
        return { ok: false, error: "This code is no longer available. Request a new code." };
      }
      await markVerifiedAndWelcome(match.user_id, data.email);
      // The code proved the mailbox: hand the browser a session now instead
      // of sending the user back to sign in again by hand.
      const session = await mintSessionForVerified(data.email);
      return { ok: true, ...(session ?? {}) };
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
        const session = await mintSessionForVerified(data.email);
        return { ok: true, ...(session ?? {}) };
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
    const { pendingVerification } = await import("./verification-request.server");
    const pendingId = await pendingVerification(data.email).catch(() => null);
    if (!pendingId) return {ok:true};
    const { ipRateLimited, clientIp } = await import("./auth-guard.server");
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

    if (row?.user_id === pendingId) {
      // Only for accounts still waiting on verification, and at most a few
      // emails per address per hour, so the action cannot be used to flood
      // someone else's inbox.
      const { data: prof } = await supabaseAdmin
        .from("profiles")
        .select("email_verified_at")
        .eq("id", row.user_id)
        .maybeSingle();
      if (prof?.email_verified_at) return { ok: true };
      const { data: hits, error: hitsError } = await supabaseAdmin.rpc("bw_rate_limit_hit", {
        p_key: `ev-resend:${data.email}`,
        p_window_ms: 60 * 60_000,
      });
      if (typeof hits === "number" && hits > 3) return { ok: true };
      if (hitsError) {
        // Shared counter not installed on this database: count the codes
        // already issued to this address in the last hour instead, so the
        // per-address cap still holds.
        const { tooManyRecentCodes } = await import("./email-verification-store.server");
        const { count } = await supabaseAdmin
          .from("email_verifications")
          .select("id", { count: "exact", head: true })
          .eq("email", data.email)
          .gt("created_at", new Date(Date.now() - 60 * 60_000).toISOString());
        if (tooManyRecentCodes(count)) return { ok: true };
      }
      try {
        await issueEmailVerificationCode(data.email, row.user_id, { keepExisting: true });
      } catch (err) {
        console.error("Verification code resend failed:", err);
      }
      return { ok: true };
    }

    // Respond identically for stale, unrelated and absent requests.
    return { ok: true };
  });
