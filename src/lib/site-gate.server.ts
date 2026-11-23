import { getRequest, setCookie } from "@tanstack/react-start/server";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Public Turnstile site key (safe to expose) — empty when not configured. */
export async function getSiteGateConfig() {
  return { siteKey: process.env["TURNSTILE_SITE_KEY"] ?? "" };
}

// ─── Circuit breaker ────────────────────────────────────────────────────────
// Slow or failing external dependencies must not cascade: if the Turnstile API
// or the IP-intel provider fails repeatedly, short-circuit fast instead of
// burning a timeout on every request. Half-open probing lets one request
// through after the cooldown to detect recovery.

type BreakerState = { failures: number; openedAt: number | null };
const breakers = new Map<string, BreakerState>();
const BREAKER_THRESHOLD = 5; // consecutive failures before the circuit opens
const BREAKER_COOLDOWN_MS = 60_000; // how long the circuit stays open

function breakerAllows(key: string): boolean {
  const b = breakers.get(key);
  if (!b || b.openedAt === null) return true;
  if (Date.now() - b.openedAt > BREAKER_COOLDOWN_MS) {
    // Half-open: reset and let one probe through.
    breakers.set(key, { failures: 0, openedAt: null });
    return true;
  }
  return false;
}

function breakerOk(key: string) {
  breakers.set(key, { failures: 0, openedAt: null });
}

function breakerFail(key: string) {
  const b = breakers.get(key) ?? { failures: 0, openedAt: null };
  b.failures += 1;
  if (b.failures >= BREAKER_THRESHOLD) b.openedAt = Date.now();
  breakers.set(key, b);
}

/**
 * Verify a Cloudflare Turnstile token server-side.
 * Fail-closed (audit 2.5): when TURNSTILE_SECRET_KEY is unset there is
 * nothing to verify against, so verification FAILS — the old code
 * returned true, letting limited visitors (and sign-ups/sign-ins) pass
 * with no human check at all whenever the secret was missing. Live
 * requirement: TURNSTILE_SECRET_KEY must be set in Lovable secrets, or
 * sign-up, sign-in and the site gate all refuse.
 * Protected by a circuit breaker: repeated Turnstile API failures short-circuit
 * fast (fail-closed) instead of timing out on every request.
 */
export async function verifyTurnstileToken(
  token: string,
  remoteIp?: string | null,
): Promise<boolean> {
  const secret = process.env["TURNSTILE_SECRET_KEY"];
  if (!secret) return false;
  if (!token) return false;
  // Circuit open → fail fast (closed) instead of timing out again and again.
  if (!breakerAllows("turnstile")) return false;
  try {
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
    const ok = json.success === true;
    if (ok) breakerOk("turnstile");
    else breakerFail("turnstile");
    return ok;
  } catch {
    breakerFail("turnstile");
    return false;
  }
}

// ─── Verified session cookie ────────────────────────────────────────────────
// On successful verification the server sets a signed cookie (domain-wide, 12h)
// so the gate is remembered across www/apex, page reloads, and browser restarts.
// The cookie is readable by JS (not httpOnly) so the client gate can check it
// synchronously on load; the signature prevents forgery.

const VERIFIED_COOKIE = "bh_verified";
const VERIFIED_MAX_AGE = 12 * 60 * 60; // 12h

/**
 * Secret that signs the verified/limited cookies. Fail-closed (audit
 * 2.5): the old literal fallback meant any
 * deployment without SITE_GATE_SECRET minted cookies forgeable with a
 * repo-published value. Throws when neither SITE_GATE_SECRET nor
 * TURNSTILE_SECRET_KEY is set — set one of them in Lovable secrets.
 */
function gateSecret(): string {
  const secret =
    process.env["SITE_GATE_SECRET"] ?? process.env["TURNSTILE_SECRET_KEY"];
  if (!secret) {
    throw new Error(
      "Site gate is not configured: set SITE_GATE_SECRET (or TURNSTILE_SECRET_KEY) in Lovable secrets.",
    );
  }
  return secret;
}

function signVerified(timestamp: string): string {
  return createHmac("sha256", gateSecret()).update(`verified.${timestamp}`).digest("hex");
}

/**
 * Mark this browser verified (signed bh_verified cookie, 12h). Call after a
 * human check succeeds — e.g. at sign-in — so later API calls don't need a
 * fresh challenge per request. One-time verification only.
 */
export function markVerifiedSession() {
  setVerifiedCookie();
}

/** Reuse only a server-validated stamp; challenge tokens are single-use. */
export async function verifyAuthChallenge(token: string, remoteIp?: string | null): Promise<boolean> {
  if ((await hasVerifiedSession()).verified) return true;
  if (!(await verifyTurnstileToken(token, remoteIp))) return false;
  markVerifiedSession();
  return true;
}

/** Set the signed verified cookie after a successful challenge. */
function setVerifiedCookie() {
  const ts = String(Date.now());
  const sig = signVerified(ts);
  // domain=.blackwhole.online covers apex + www + all subdomains
  const isProd = (process.env["NODE_ENV"] ?? "development") === "production";
  const hostname = new URL(getRequest().url).hostname;
  const sharedDomain = hostname === "blackwhole.online" || hostname.endsWith(".blackwhole.online");
  setCookie(VERIFIED_COOKIE, `${ts}.${sig}`, {
    path: "/",
    maxAge: VERIFIED_MAX_AGE,
    sameSite: "lax",
    secure: isProd,
    ...(isProd && sharedDomain ? { domain: ".blackwhole.online" } : {}),
  });
}

/** True when the value is a validly-signed verified cookie within TTL. */
export function isVerifiedCookieValid(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const [ts, sig] = raw.split(".");
  if (!ts || !sig) return false;
  const age = Date.now() - Number(ts);
  if (!Number.isFinite(age) || age < 0 || age > VERIFIED_MAX_AGE * 1000) return false;
  // gateSecret() throws when unconfigured — a cookie can never be valid
  // then, so deny instead of crashing the request.
  let expected: string;
  try {
    expected = signVerified(ts);
  } catch {
    return false;
  }
  if (sig.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(sig, "utf8"), Buffer.from(expected, "utf8"));
  } catch {
    return false;
  }
}

/** Server function: check if the request has a valid verified cookie. */
export async function hasVerifiedSession() {
  const req = getRequest();
  const cookieHeader = req?.headers.get("cookie") ?? "";
  const match = cookieHeader.match(/(?:^|;\s*)bh_verified=([^;]+)/);
  return { verified: isVerifiedCookieValid(match?.[1]) };
}

/**
 * Visitor gate: blocks VPN / proxy / Tor networks and verifies the
 * Cloudflare Turnstile challenge server-side before the site opens.
 */
export async function verifySiteVisitor(data: { token: string }) {
    const req = getRequest();
    const { clientIp } = await import("./auth-guard.server");
    const { ipIntel } = await import("./admin-device.server");
    const ip = req?.headers ? clientIp(req.headers) : null;

    if (ip) {
      // Circuit breaker + timeout: a down/slow IP-intel provider must never
      // cascade into hung verifications. When the circuit is open the check is
      // skipped (fail-open on intel — the Turnstile challenge still applies).
      let intel: { vpn?: boolean; proxy?: boolean; tor?: boolean } | null = null;
      if (breakerAllows("ipintel")) {
        try {
          intel = await Promise.race([
            ipIntel(ip).then(
              (r) => {
                breakerOk("ipintel");
                return r as { vpn?: boolean; proxy?: boolean; tor?: boolean };
              },
              (e) => {
                breakerFail("ipintel");
                throw e;
              },
            ),
            new Promise<null>((resolve) =>
              setTimeout(() => {
                breakerFail("ipintel");
                resolve(null);
              }, 5000),
            ),
          ]);
        } catch {
          intel = null; // breakerFail already recorded in the rejection handler
        }
      }
      if (intel && (intel.vpn || intel.proxy || intel.tor)) {
        const kind = [intel.vpn && "VPN", intel.proxy && "proxy", intel.tor && "Tor"]
          .filter(Boolean)
          .join(" / ");
        return { ok: false as const, reason: "network" as const, message: `${kind} detected. Turn it off and reload to enter Black Whole.` };
      }
    }

    const verified = await verifyTurnstileToken(data.token, ip);
    if (!verified) {
      return { ok: false as const, reason: "challenge" as const, message: "Verification failed. Please try again." };
    }
    // Remember the verification domain-wide via signed cookie (12h)
    setVerifiedCookie();
    return { ok: true as const };
  }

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
export async function grantLimitedAccess() {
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
}

/** True when the request carries a validly-signed limited-access cookie. */
export function isLimitedSession(req: Request): boolean {
  const cookieHeader = req.headers.get("cookie") ?? "";
  const match = cookieHeader.match(/(?:^|;\s*)bh_limited=([^;]+)/);
  const raw = match?.[1];
  if (!raw) return false;
  const [value, sig] = raw.split(".");
  if (value !== LIMITED_VALUE || !sig) return false;
  // gateSecret() throws when unconfigured — deny instead of crashing.
  let expected: string;
  try {
    expected = signLimited();
  } catch {
    return false;
  }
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
  // One-time verification (at login, or via the site-wide gate) sets the
  // signed bh_verified cookie: a verified browser never re-proves itself
  // per request. Honour it before the limited-session token path — the
  // per-request token is only the fallback for unverified limited sessions.
  const cookieHeader = req.headers.get("cookie") ?? "";
  const verifiedMatch = cookieHeader.match(/(?:^|;\s*)bh_verified=([^;]+)/);
  if (verifiedMatch?.[1] && isVerifiedCookieValid(verifiedMatch[1])) return null;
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
