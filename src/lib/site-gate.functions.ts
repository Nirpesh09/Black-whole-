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
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { success?: boolean };
  return json.success === true;
}

// ─── Verified session cookie ────────────────────────────────────────────────
// On successful verification the server sets a signed cookie (domain-wide, 12h)
// so the gate is remembered across www/apex, page reloads, and browser restarts.
// The cookie is readable by JS (not httpOnly) so the client gate can check it
// synchronously on load; the signature prevents forgery.

const VERIFIED_COOKIE = "bh_verified";
const VERIFIED_MAX_AGE = 12 * 60 * 60; // 12h

function gateSecret(): string {
  return (
    process.env["SITE_GATE_SECRET"] ??
    process.env["TURNSTILE_SECRET_KEY"] ??
    "dev-only-insecure-secret"
  );
}

function signVerified(timestamp: string): string {
  return createHmac("sha256", gateSecret()).update(`verified.${timestamp}`).digest("hex");
}

/** Set the signed verified cookie after a successful challenge. */
function setVerifiedCookie() {
  const ts = String(Date.now());
  const sig = signVerified(ts);
  // domain=.blackwhole.online covers apex + www + all subdomains
  const isProd = (process.env["NODE_ENV"] ?? "development") === "production";
  setCookie(VERIFIED_COOKIE, `${ts}.${sig}`, {
    path: "/",
    maxAge: VERIFIED_MAX_AGE,
    sameSite: "lax",
    secure: isProd,
    ...(isProd ? { domain: ".blackwhole.online" } : {}),
  });
}

/** True when the value is a validly-signed verified cookie within TTL. */
export function isVerifiedCookieValid(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const [ts, sig] = raw.split(".");
  if (!ts || !sig) return false;
  const age = Date.now() - Number(ts);
  if (!Number.isFinite(age) || age < 0 || age > VERIFIED_MAX_AGE * 1000) return false;
  const expected = signVerified(ts);
  if (sig.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(sig, "utf8"), Buffer.from(expected, "utf8"));
  } catch {
    return false;
  }
}

/** Server function: check if the request has a valid verified cookie. */
export const hasVerifiedSession = createServerFn({ method: "GET" }).handler(async () => {
  const req = getRequest();
  const cookieHeader = req?.headers.get("cookie") ?? "";
  const match = cookieHeader.match(/(?:^|;\s*)bh_verified=([^;]+)/);
  return { verified: isVerifiedCookieValid(match?.[1]) };
});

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
      // Timeout the IP intel check — never let it hang verification
      const intel = await Promise.race([
        ipIntel(ip),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
      ]);
      if (intel && (intel.vpn || intel.proxy || intel.tor)) {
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
    // Remember the verification domain-wide via signed cookie (12h)
    setVerifiedCookie();
    return { ok: true as const };
  });

// ─── Limited (unverified) access ────────────────────────────────────────────
const LIMITED_COOKIE = "bh_limited";
const LIMITED_VALUE = "limited-v1";
const LIMITED_MAX_AGE = 12 * 60 * 60;

function limitedSecret(): string {
  return gateSecret();
}

function signLimited(): string {
  return createHmac("sha256", limitedSecret()).update(LIMITED_VALUE).digest("hex");
}

/** Grant the caller a signed limited-access session cookie. */
export const grantLimitedAccess = createServerFn({ method: "POST" }).handler(async () => {
  const isProd = (process.env["NODE_ENV"] ?? "development") === "production";
  setCookie(LIMITED_COOKIE, `${LIMITED_VALUE}.${signLimited()}`, {
    path: "/",
    maxAge: LIMITED_MAX_AGE,
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    ...(isProd ? { domain: ".blackwhole.online" } : {}),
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
 * For sensitive API routes: visitors on a limited session must present a valid
 * Turnstile token per request. Returns null when allowed, else 403 Response.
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
