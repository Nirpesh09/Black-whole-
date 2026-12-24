import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { validatePasswordPolicy } from "./password-policy";
import { issueEmailVerificationCode } from "./email-verification.functions";
import { botTelemetrySchema } from "./bot-gate.functions";


// supabase-js reports network-level failures (dead/unreachable Supabase
// project) as errors whose `message` is the JSON of a bodyless object, which
// renders to users as a bare "{}". Map anything unreadable to a clear message.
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
  /** Cloudflare Turnstile token from the widget on the form. */
  turnstileToken: z.string().max(4096).optional(),
  /**
   * Set by the form when the Turnstile widget could not mount at all in the
   * visitor's browser (blocked script, privacy/in-app browser, or Cloudflare's
   * challenge host unreachable). Sign-UP may then proceed without a token,
   * because the account is unusable until the emailed 6-digit code is entered
   * and this path is capped far tighter. Sign-IN ignores this flag.
   */
  widgetUnavailable: z.boolean().optional(),
  /**
   * Invisible bot-gate telemetry (interaction counts only). The backend
   * scores it with request signals: low-risk attempts sign in with no
   * checkbox; flagged attempts are sent to the dedicated /verify page.
   */
  botTelemetry: botTelemetrySchema.optional(),
});


const TOO_MANY =
  "Too many attempts from this network. Wait a few minutes and try again.";


/** The single, unlisted entry point administrators must use. */
export const ADMIN_SIGN_IN_PATH = "/auth?admin=1";


export type AuthResult =
  | { ok: true; accessToken: string; refreshToken: string; needsEmailConfirm?: false }
  | { ok: true; needsEmailConfirm: true }
  | { ok: false; error: string; adminPortal?: boolean; needsVerify?: boolean };


/**
 * Server-side sign-up. New accounts must prove ownership of their email
 * with a 6-digit code before they get a session. If the provider already
 * sends its own confirmation email, that flow is used unchanged;
 * otherwise black whole issues and emails its own code.
 */
export const signUpSecure = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => credentials.parse(data))
  .handler(async ({ data }): Promise<AuthResult> => {
    const policyError = validatePasswordPolicy(data.password);
    if (policyError) return { ok: false, error: policyError };

    const { createPublicAuthClient, ipRateLimited, recordLoginAttempt, clientIp } = await import(
      "./auth-guard.server"
    );

    const ip = clientIp(getRequest().headers);
    // Invisible bot gate first: a bot should never reach the provider.
    // Low-risk attempts carry backend clearance and see no checkbox;
    // flagged attempts must complete the dedicated /verify page. The old
    // widget-unavailable escape is subsumed: a normal browser whose
    // Turnstile script is blocked now passes on behaviour, while flagged
    // traffic gets the checkbox page instead of a silent pass.
    {
      const { decideAuthGate } = await import("./bot-gate.server");
      const gate = await decideAuthGate({
        turnstileToken: data.turnstileToken,
        telemetry: data.botTelemetry ?? null,
      });
      if (!gate.ok) {
        return {
          ok: false,
          needsVerify: true,
          error: "One quick security check is needed before you continue.",
        };
      }
    }

    // Ban gate: an IP-banned network or banned email cannot mint accounts.
    {
      const { checkBan, BAN_MESSAGE } = await import("./ban-enforcement.server");
      const verdict = await checkBan({ email: data.email, ip });
      if (verdict.banned) return { ok: false, error: BAN_MESSAGE };
    }

    // Sign-up is rate limited per network so one machine cannot mint accounts.
    if (await ipRateLimited(ip, 10, 60)) return { ok: false, error: TOO_MANY };
    await recordLoginAttempt(data.email, ip, false);

    const supabase = await createPublicAuthClient();
    const { data: result, error } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        data: {
          display_name: data.displayName?.trim() || data.email.split("@")[0],
          full_name: data.displayName?.trim() || undefined,
        },
        emailRedirectTo: `${process.env.SITE_URL || "https://blackwhole.online"}/auth`,
      },
    });

    if (error) return { ok: false, error: error.message };
    await recordLoginAttempt(data.email, ip, true);
    if (result.user) {
      const { recordUserIp } = await import("./ban-enforcement.server");
      await recordUserIp(result.user.id, ip);
    }

    if (!result.session || !result.user) {
      // The provider wants email confirmation before it hands out a session,
      // but the sign-in screen asks for OUR 6-digit code — so issue it here
      // and email it now. Without this the user gets a code modal and no
      // code: the provider's own email carries only a link, never digits.
      if (result.user) {
        try {
          const issued = await issueEmailVerificationCode(data.email, result.user.id);
          if (!issued) {
            console.error("Verification code email failed to send on sign-up; the confirm modal's Resend can recover.");
          }
        } catch (err) {
          console.error("Verification code issue failed on sign-up:", err);
        }
      }
      return { ok: true, needsEmailConfirm: true };
    }

    // The provider auto-confirmed the address and handed back a session, but
    // the account still has to prove it owns the mailbox: issue a 6-digit
    // code and gate the session behind it.
    try {
      const issued = await issueEmailVerificationCode(data.email, result.user.id);
      if (!issued) {
        // The code row exists but the email did not send. Gate anyway: the
        // confirm modal's Resend button can deliver a fresh code, whereas
        // returning a session here strands the unverified user in an
        // /auth <-> /dashboard bounce loop.
        console.error("Verification code email failed to send; gating sign-up behind the code anyway.");
      }
      return { ok: true, needsEmailConfirm: true };
    } catch (err) {
      console.error("Verification code issue failed:", err);
    }
    return { ok: true, needsEmailConfirm: true };
  });


/**
 * Password reset, owned end to end by the app: the recovery link is minted
 * server-side and emailed through Black Whole's own mailer (Resend, from
 * noreply@mail.blackwhole.online) — Supabase's reset email is never used.
 * Always answers ok so the form can't be used to probe which emails exist.
 */
export const requestPasswordResetSecure = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ email: z.string().trim().toLowerCase().email() }).parse(data),
  )
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    // Rate limits (audit 2.4): the old code had none here, so anyone could
    // trigger unlimited reset emails for any address — inbox flooding +
    // Resend spend. Per-IP (10/min, same as sign-up) AND per-email
    // (5/15 min via the shared limiter, keyed on the address). Still
    // answers { ok: true } when throttled, so the form can't be used to
    // probe which emails exist or whether a limit tripped.
    const { ipRateLimited, clientIp } = await import("./auth-guard.server");
    const ip = clientIp(getRequest().headers);
    {
      const { checkBan } = await import("./ban-enforcement.server");
      const verdict = await checkBan({ email: data.email, ip });
      if (verdict.banned) return { ok: true }; // silent: no probing oracle
    }
    if (await ipRateLimited(ip, 10, 60)) return { ok: true };
    try {
      const { checkRateLimitShared } = await import("./rate-limit-shared.server");
      const emailVerdict = await checkRateLimitShared(getRequest(), {
        scope: "password-reset-email",
        identity: `email:${data.email}`,
        limit: 5,
        windowMs: 15 * 60_000,
      });
      if (!emailVerdict.ok) return { ok: true };
    } catch (e) {
      // The shared limiter fails open to in-memory when its store is
      // missing; the IP limit above still applies. Never block a real
      // reset on a limiter error — log and continue.
      console.error("[password-reset] email throttle check failed", e);
    }
    const redirectTo = `${process.env.SITE_URL || "https://blackwhole.online"}/reset-password`;
    let sent = false;
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { sendPasswordResetEmail } = await import("./auth-emails.server");
      const { data: linkData, error } = await supabaseAdmin.auth.admin.generateLink({
        type: "recovery",
        email: data.email,
        options: { redirectTo },
      });
      if (!error && linkData?.properties) {
        // The email links to Black Whole's own reset page with the one-time
        // token hash in the fragment; the page redeems it in the background.
        // (Emailing the provider's action link would send the user through
        // the auth provider's domain mid-reset.)
        const base = process.env.SITE_URL || "https://blackwhole.online";
        const hashed = linkData.properties.hashed_token;
        const ownLink = hashed
          ? `${base}/reset-password#token_hash=${encodeURIComponent(hashed)}&type=recovery`
          : linkData.properties.action_link;
        if (ownLink) {
          sent = await sendPasswordResetEmail(data.email, ownLink);
        }
      }
    } catch (err) {
      console.error("Password reset (app mailer) failed:", err);
    }
    if (!sent) {
      // Backup path: if the app-owned route could not deliver (e.g. the
      // server's admin credential is unavailable), let the auth provider
      // send its standard reset email so a real user is never left with
      // nothing. The link still lands on /reset-password.
      try {
        const { createPublicAuthClient } = await import("./auth-guard.server");
        const supabase = await createPublicAuthClient();
        await supabase.auth.resetPasswordForEmail(data.email, { redirectTo });
      } catch (err) {
        console.error("Password reset (provider fallback) failed:", err);
      }
    }
    return { ok: true };
  });


/**
 * Server-side sign-in with real account lockout. An account whose email was
 * never verified gets no session: a fresh code is emailed and the client
 * shows the code entry step.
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
    {
      // Invisible bot gate: clearance / verified cookie / Turnstile token
      // / fresh low-risk assessment pass silently; flagged traffic fails
      // closed into the dedicated /verify checkbox page.
      const { decideAuthGate } = await import("./bot-gate.server");
      const gate = await decideAuthGate({
        turnstileToken: data.turnstileToken,
        telemetry: data.botTelemetry ?? null,
      });
      if (!gate.ok) {
        return {
          ok: false,
          needsVerify: true,
          error: "One quick security check is needed before you continue.",
        };
      }
    }
    if (await ipRateLimited(ip)) return { ok: false, error: "Invalid email or password. If you have made repeated attempts, wait before trying again." };
    // Ban gate (IP/email) before the provider sees the attempt.
    {
      const { checkBan, BAN_MESSAGE } = await import("./ban-enforcement.server");
      const verdict = await checkBan({ email: data.email, ip });
      if (verdict.banned) return { ok: false, error: BAN_MESSAGE };
    }
    const locked = await lockoutMinutesRemaining(data.email);
    if (locked > 0) {
      return {
        ok: false,
        error: "Invalid email or password. If you have made repeated attempts, wait before trying again.",
      };
    }

    const supabase = await createPublicAuthClient();
    const { data: result, error } = await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });

    if (error || !result.session) {
      await recordLoginAttempt(data.email, ip, false);
      return {
        ok: false,
        error: "Invalid email or password. If you have made repeated attempts, wait before trying again.",
      };
    }

    await recordLoginAttempt(data.email, ip, true);

    // Account ban gate: correct password, banned account -> no session.
    {
      const { checkBan, BAN_MESSAGE, recordUserIp } = await import("./ban-enforcement.server");
      const verdict = await checkBan({ userId: result.user.id, email: data.email, ip });
      if (verdict.banned) return { ok: false, error: BAN_MESSAGE };
      await recordUserIp(result.user.id, ip);
    }

    // Administrators may not sign in through the normal form. The check runs
    // server-side against the real role table, after the password is verified.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: staffRole } = await supabaseAdmin.rpc("staff_role", {
      _user_id: result.user.id,
    });
    const isAdmin = !!staffRole;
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

    // The password is right, but this address was never verified with a code.
    // Email a fresh code and gate the session behind it.
    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("email_verified_at")
      .eq("id", result.user.id)
      .maybeSingle();
    if (profileError) return { ok: false, error: "We couldn’t check your email verification. Please try again." };
    if (!profile?.email_verified_at && result.user.app_metadata?.bw_email_verified !== true) {
      try {
        const issued = await issueEmailVerificationCode(data.email, result.user.id);
        if (!issued) {
          console.error("Verification code email failed to send on sign-in; gating anyway (modal Resend can recover).");
        }
        return { ok: true, needsEmailConfirm: true };
      } catch (err) {
        console.error("Verification code issue failed:", err);
        return { ok: true, needsEmailConfirm: true };
      }
    }

    return {
      ok: true,
      accessToken: result.session.access_token,
      refreshToken: result.session.refresh_token,
    };
  });


// The account and verification functions this module has always exported
// live next door now; re-exported so every existing import of
// "@/lib/security.functions" keeps working unchanged.
export * from "./account.functions";
export * from "./email-verification.functions";
