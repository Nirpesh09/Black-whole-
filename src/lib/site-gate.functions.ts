import { createServerFn } from "@tanstack/react-start";
import { getRequest, setCookie } from "@tanstack/react-start/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** Public Turnstile site key (safe to expose) — empty when not configured. */
export const getSiteGateConfig = createServerFn({ method: "GET" }).handler(async () => ({
  siteKey: process.env["TURNSTILE_SITE_KEY"] ?? "",
}));

/**
 * Verify a Cloudflare Turnstile token server-side.
 * Returns true when Turnstile is not configured (nothing to verify against),
 * so the site keeps working in network-check-only mode.
 */
export async function verifyTurnstileToken(
  token: string,
  remoteIp?: string | null,
): Promise<boolean> {
  const secret = process.env["TURNSTILE_SECRET_KEY"];
  if (!secret) return true;
  if (!token) return false;
  const body = new FormData();
  body.append("secret", secret);
  body.append("response", token);
  if (remoteIp) body.append("remoteip", remoteIp);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
    // A hung Cloudflare API must never hang the verification forever.
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { success?: boolean };
  return json.success === true;
}

/**
 * Visitor gate: blocks VPN / proxy / Tor networks and verifies the
 * Cloudflare Turnstile challenge server-side before the site opens.
 */
export const verifySiteVisitor = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string }) => z.object({ token: z.string().max(4096) }).parse(d))
  .handler(async ({ data }) => {
    const req = getRequest();
    const { clientIp } = await import("./auth-guard.server");
    const { ipIntel } = await import("./admin-device.server");
    const ip = req?.headers ? clientIp(req.headers) : null;

    if (ip) {
      const intel = await ipIntel(ip);
      if (intel.vpn || intel.proxy || intel.tor) {
        const kind = [intel.vpn && "VPN", intel.proxy && "proxy", intel.tor && "Tor"]
          .filter(Boolean)
          .join(" / ");
        return { ok: false as const, reason: "network" as const, message: `${kind} detected. Turn it off and reload to enter Black Hole.` };
      }
    }

    const verified = await verifyTurnstileToken(data.token, ip);
    if (!verified) {
      return { ok: false as const, reason: "challenge" as const, message: "Verification failed. Please try again." };
    }
    return { ok: true as const };
  });

// ─── Limited (unverified) access ────────────────────────────────────────────
// When the Turnstile widget cannot load (CSP/ad-blocker/network), the visitor
// may continue with limited access. The server sets a signed, httpOnly cookie;
// sensitive API routes then require a valid Turnstile token per request
// (see assertVisitorAllowed) until the visitor completes the normal gate.

const LIMITED_COOKIE = "bh_limited";
const LIMITED_VALUE = "limited-v1";
const LIMITED_MAX_AGE = 12 * 60 * 60; // 12h, matches the gate TTL

function limitedSecret(): string {
  return (
    process.env["SITE_GATE_SECRET"] ??
    process.env["TURNSTILE_SECRET_KEY"] ??
    "dev-only-insecure-secret"
  );
}

function signLimited(): string {
  return createHmac("sha256", limitedSecret()).update(LIMITED_VALUE).digest("hex");
}

/** Grant the caller a signed limited-access session cookie. */
export const grantLimitedAccess = createServerFn({ method: "POST" }).handler(async () => {
  setCookie(LIMITED_COOKIE, `${LIMITED_VALUE}.${signLimited()}`, {
    path: "/",
    maxAge: LIMITED_MAX_AGE,
    httpOnly: true,
    sameSite: "lax",
    secure: true,
  });
  return { ok: true as const };
});

/** True when the request carries a validly-signed limited-access cookie. */
export function isLimitedSession(req: Request): boolean {
  const cookieHeader = req.headers.get("cookie") ?? "";
  const match = cookieHeader.match(/(?:^|;\s*)bh_limited=([^;]+)/);
  const raw = match?.[1];
  if (!raw) return false;
  const [value, sig] = raw.split(".");
  if (value !== LIMITED_VALUE || !sig) return false;
  const expected = signLimited();
  if (sig.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(sig, "utf8"), Buffer.from(expected, "utf8"));
  } catch {
    return false;
  }
}

/**
 * For sensitive API routes (build-chat, superagent-chat): visitors on a
 * limited (unverified) session must present a valid Turnstile token with each
 * request via the `x-turnstile-token` header. Returns null when the request is
 * allowed, otherwise a 403 Response.
 */
export async function assertVisitorAllowed(req: Request): Promise<Response | null> {
  if (!isLimitedSession(req)) return null;
  const token = req.headers.get("x-turnstile-token") ?? "";
  const ok = await verifyTurnstileToken(token);
  if (ok) return null;
  return new Response(
    JSON.stringify({
      ok: false,
      error: {
        code: "verification_required",
        message: "Complete the security check to use this feature.",
      },
    }),
    { status: 403, headers: { "Content-Type": "application/json" } },
  );
}
