import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Biometric (Face ID / Touch ID / Windows Hello) enrolment and verification.
 * Admins use this instead of TOTP to open the secure console; every check is
 * a real WebAuthn signature verification performed on the server.
 */

export const listMyBiometrics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listCredentials } = await import("./webauthn.server");
    const rows = await listCredentials(context.userId);
    return {
      devices: rows.map((r) => ({
        id: r.id,
        label: r.device_label ?? "Biometric device",
        lastUsedAt: r.last_used_at,
      })),
    };
  });

export const startBiometricRegistration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { generateRegistrationOptions } = await import("@simplewebauthn/server");
    const wa = await import("./webauthn.server");
    const { rpID } = wa.rpFromRequest();
    const existing = await wa.listCredentials(context.userId);
    const email = (context.claims?.email as string | undefined) ?? "warp-user";

    const options = await generateRegistrationOptions({
      rpName: wa.RP_NAME,
      rpID,
      userID: new TextEncoder().encode(context.userId),
      userName: email,
      attestationType: "none",
      excludeCredentials: existing.map((c) => ({ id: c.credential_id })),
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "preferred",
        userVerification: "required",
      },
    });

    await wa.saveChallenge(context.userId, "register", options.challenge);
    return { options };
  });

export const finishBiometricRegistration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ response: z.any(), label: z.string().max(80).optional() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { verifyRegistrationResponse } = await import("@simplewebauthn/server");
    const wa = await import("./webauthn.server");
    const { origin, rpID } = wa.rpFromRequest();

    const expectedChallenge = await wa.takeChallenge(context.userId, "register");
    if (!expectedChallenge) return { ok: false as const, error: "That request expired. Try again." };

    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response: data.response,
        expectedChallenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
      });
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : "Registration failed." };
    }

    if (!verification.verified || !verification.registrationInfo) {
      return { ok: false as const, error: "This device could not be verified." };
    }

    const cred = verification.registrationInfo.credential;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("webauthn_credentials").insert({
      user_id: context.userId,
      credential_id: cred.id,
      public_key: wa.toBase64Url(cred.publicKey),
      counter: cred.counter,
      transports: cred.transports ?? [],
      device_label: data.label?.trim() || "This device",
    });
    if (error) return { ok: false as const, error: "Could not save this device." };
    return { ok: true as const };
  });

export const removeBiometric = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("webauthn_credentials")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    return { ok: true as const };
  });

export const startBiometricVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { generateAuthenticationOptions } = await import("@simplewebauthn/server");
    const wa = await import("./webauthn.server");
    const { rpID } = wa.rpFromRequest();
    const creds = await wa.listCredentials(context.userId);
    if (!creds.length) return { ok: false as const, error: "No biometric device is registered." };

    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: "required",
      allowCredentials: creds.map((c) => ({
        id: c.credential_id,
        transports: (c.transports ?? []) as AuthenticatorTransport[],
      })),
    });
    await wa.saveChallenge(context.userId, "auth", options.challenge);
    return { ok: true as const, options };
  });

/** Verifies a biometric assertion and, for admins, mints the console grant. */
export const finishBiometricVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ response: z.any(), grantAdmin: z.boolean().optional(), fp: z.string().max(400).nullish() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { verifyAuthenticationResponse } = await import("@simplewebauthn/server");
    const wa = await import("./webauthn.server");
    const admin = await import("./admin-session.server");
    const { getRequest } = await import("@tanstack/react-start/server");
    const request = getRequest();
    const ip = admin.clientIpOf(request.headers);
    const ua = request.headers.get("user-agent");
    const email = (context.claims?.email as string | undefined) ?? null;
    const { origin, rpID } = wa.rpFromRequest();

    const blocked = await admin.getIpBlock(ip);
    if (blocked > 0) return { ok: false as const, error: `Blocked. Try again in ${blocked} minutes.` };

    const expectedChallenge = await wa.takeChallenge(context.userId, "auth");
    if (!expectedChallenge) return { ok: false as const, error: "That request expired. Try again." };

    const creds = await wa.listCredentials(context.userId);
    const stored = creds.find((c) => c.credential_id === data.response?.id);
    if (!stored) return { ok: false as const, error: "Unknown device." };

    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response: data.response,
        expectedChallenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
        credential: {
          id: stored.credential_id,
          publicKey: wa.fromBase64Url(stored.public_key),
          counter: Number(stored.counter),
          transports: (stored.transports ?? []) as AuthenticatorTransport[],
        },
      });
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : "Verification failed." };
    }

    if (!verification.verified) {
      if (data.grantAdmin) {
        await admin.logAttempt({ userId: context.userId, email, ip, ua, outcome: "failed", detail: "biometric rejected" });
        await admin.escalate(ip);
      }
      return { ok: false as const, error: "Biometric check failed." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("webauthn_credentials")
      .update({
        counter: verification.authenticationInfo.newCounter,
        last_used_at: new Date().toISOString(),
      })
      .eq("id", stored.id);

    if (data.grantAdmin) {
      const { getStaffRole } = await import("./staff.server");
      const isAdminRow = !!(await getStaffRole(context.supabase, context.userId));
      if (!isAdminRow) {
        await admin.logAttempt({ userId: context.userId, email, ip, ua, outcome: "denied", detail: "not an admin" });
        await admin.escalate(ip);
        return { ok: false as const, error: "Access denied." };
      }
      const { data: ownerRow } = await context.supabase.rpc("is_owner", { _user_id: context.userId });
      const device = await import("./admin-device.server");
      const gate = await device.enforceAdminGate({
        headers: getRequest().headers, userId: context.userId, email, isOwner: !!ownerRow, clientSignal: data.fp ?? null,
      });
      if (!gate.ok) return { ok: false as const, error: gate.error };
      if (gate.bootstrap) {
        // Owner's first browser (or an owner on an IP-flagged connection): a
        // verified platform biometric (Face ID / fingerprint) on the correct
        // domain is strong enough to trust this browser. The entry is logged
        // and an alert email is sent below.
        await device.rememberDevice(context.userId, gate.fingerprint, ua, ip, gate.intel.country);
        try {
          const { sendTemplateEmail } = await import("./email-templates/send-email");
          await sendTemplateEmail("admin-browser-alert", "parulnirpesh@gmail.com", {
            replyTo: "support@blackwhole.online",
            templateData: {
              email: email ?? undefined, ip, city: gate.intel.city ?? undefined,
              country: gate.intel.country ?? undefined, browser: ua ?? undefined,
              time: new Date().toISOString().replace("T", " ").slice(0, 16),
              vpn: "Not detected", verifyUrl: "https://blackwhole.online/secure-admin-access",
            },
            idempotencyKey: `admin-bootstrap-${context.userId}-${gate.fingerprint}`,
          });
        } catch (e) {
          console.error("bootstrap alert email failed", e instanceof Error ? e.message : e);
        }
      }
      await admin.mintGrant(context.userId);
      await admin.logAttempt({
        userId: context.userId, email, ip, ua, outcome: "success",
        detail: gate.bootstrap ? "biometric · first browser trusted" : "biometric",
      });
    }

    return { ok: true as const };
  });
