// Invisible bot gate — server side: clearance cookie + auth decision.
//
// Flow:
//   1. Browser collects minimal interaction telemetry (bot-telemetry.ts)
//      and the backend scores it with request signals (bot-gate-shared.ts).
//   2. Low risk  -> backend issues a short-lived signed clearance cookie;
//      the person signs in with NO checkbox anywhere.
//   3. High risk -> auth returns needsVerify; the browser is sent to the
//      dedicated /verify page (only the Cloudflare checkbox). Passing it
//      sets the existing bh_verified cookie + a verified clearance, then
//      redirects back to login.
//   4. Auth accepts ANY of: bh_verified cookie, valid clearance cookie,
//      valid Turnstile token, or a fresh low-risk assessment. Flagged
//      traffic with none of those fails closed into /verify — never into
//      the account.

import { getRequest, setCookie } from "@tanstack/react-start/server";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  scoreBotRisk,
  type BotRiskVerdict,
  type BotTelemetry,
} from "./bot-gate-shared";

const CLEARANCE_COOKIE = "bh_clearance";
/** Low-risk clearance lifetime: long enough to finish signing in. */
export const CLEARANCE_MAX_AGE_SEC = 15 * 60;

export type ClearanceKind = "low-risk" | "challenge-verified";

interface ClearancePayload {
  v: 1;
  kind: ClearanceKind;
  exp: number;
  nonce: string;
  /** Hash binding the clearance to this IP + browser, so a clearance
   *  minted for one client cannot be replayed from another. */
  bind: string;
}

/**
 * Same secret pattern as the site gate: SITE_GATE_SECRET, falling back to
 * TURNSTILE_SECRET_KEY. When neither is set no clearance can be signed —
 * callers then fall back to Turnstile-only (fail closed), exactly as
 * sign-in behaved before this system existed.
 */
function clearanceSecret(): string | null {
  return process.env["SITE_GATE_SECRET"] ?? process.env["TURNSTILE_SECRET_KEY"] ?? null;
}

function bindHash(ip: string | null, userAgent: string): string {
  return createHash("sha256").update(`${ip ?? ""}|${userAgent}`).digest("hex").slice(0, 32);
}

function sign(payloadB64: string, secret: string): string {
  return createHmac("sha256", secret).update(`clearance.${payloadB64}`).digest("hex");
}

/** Mint a signed clearance token (pure; exported for tests). */
export function mintClearance(
  kind: ClearanceKind,
  ip: string | null,
  userAgent: string,
  secret: string,
  now = Date.now(),
): string {
  const payload: ClearancePayload = {
    v: 1,
    kind,
    exp: now + CLEARANCE_MAX_AGE_SEC * 1000,
    nonce: randomBytes(12).toString("hex"),
    bind: bindHash(ip, userAgent),
  };
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${b64}.${sign(b64, secret)}`;
}

/** Verify a clearance token (pure; exported for tests). */
export function verifyClearanceToken(
  raw: string | null | undefined,
  ip: string | null,
  userAgent: string,
  secret: string | null,
  now = Date.now(),
): ClearanceKind | null {
  if (!raw || !secret) return null;
  const [b64, sig] = raw.split(".");
  if (!b64 || !sig) return null;
  const expected = sign(b64, secret);
  if (sig.length !== expected.length) return null;
  try {
    if (!timingSafeEqual(Buffer.from(sig, "utf8"), Buffer.from(expected, "utf8"))) return null;
  } catch {
    return null;
  }
  let payload: ClearancePayload;
  try {
    payload = JSON.parse(Buffer.from(b64, "base64url").toString("utf8")) as ClearancePayload;
  } catch {
    return null;
  }
  if (payload.v !== 1) return null;
  if (payload.kind !== "low-risk" && payload.kind !== "challenge-verified") return null;
  if (!Number.isFinite(payload.exp) || payload.exp <= now) return null;
  if (payload.bind !== bindHash(ip, userAgent)) return null;
  return payload.kind;
}

function setClearanceCookie(kind: ClearanceKind, ip: string | null, userAgent: string): boolean {
  const secret = clearanceSecret();
  if (!secret) return false;
  const isProd = (process.env["NODE_ENV"] ?? "development") === "production";
  const hostname = new URL(getRequest().url).hostname;
  const sharedDomain = hostname === "blackwhole.online" || hostname.endsWith(".blackwhole.online");
  setCookie(CLEARANCE_COOKIE, mintClearance(kind, ip, userAgent, secret), {
    path: "/",
    maxAge: CLEARANCE_MAX_AGE_SEC,
    sameSite: "lax",
    httpOnly: true,
    secure: isProd,
    ...(isProd && sharedDomain ? { domain: ".blackwhole.online" } : {}),
  });
  return true;
}

function readClearanceCookie(ip: string | null, userAgent: string): ClearanceKind | null {
  const cookieHeader = getRequest()?.headers.get("cookie") ?? "";
  const match = cookieHeader.match(/(?:^|;\s*)bh_clearance=([^;]+)/);
  return verifyClearanceToken(match?.[1], ip, userAgent, clearanceSecret());
}

/** Auth attempts from this IP in the last 15 min (velocity signal). */
async function ipAttempts15m(ip: string | null): Promise<number> {
  if (!ip) return 0;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 15 * 60_000).toISOString();
    const { count } = await supabaseAdmin
      .from("login_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip_address", ip)
      .gte("created_at", since);
    return count ?? 0;
  } catch {
    return 0; // velocity is one signal; never block auth on its lookup
  }
}

export interface BotAssessment extends BotRiskVerdict {
  /** Clearance cookie was issued (low risk + secret configured). */
  cleared: boolean;
}

/**
 * Score the current request. Low risk issues the clearance cookie so the
 * following sign-in/sign-up/OAuth start needs no checkbox. Decision +
 * reasons are logged (no email, no raw IP beyond existing auth logs) so
 * thresholds can be tuned from real traffic.
 */
export async function assessBotRisk(telemetry: BotTelemetry | null): Promise<BotAssessment> {
  const req = getRequest();
  const { clientIp } = await import("./auth-guard.server");
  const ip = clientIp(req.headers);
  const userAgent = req.headers.get("user-agent") ?? "";
  const verdict = scoreBotRisk(
    {
      userAgent,
      acceptLanguage: req.headers.get("accept-language"),
      ipAttempts15m: await ipAttempts15m(ip),
    },
    telemetry,
  );
  const cleared = !verdict.challenge && setClearanceCookie("low-risk", ip, userAgent);
  console.info("[bot-gate] assessment", {
    score: verdict.score,
    challenge: verdict.challenge,
    reasons: verdict.reasons,
    cleared,
  });
  return { ...verdict, cleared };
}

export type AuthGateDecision =
  | { ok: true; via: "verified-cookie" | "clearance" | "turnstile" | "low-risk" }
  | { ok: false; needsVerify: true; score: number; reasons: string[] };

/**
 * The single human-check decision for sign-in/sign-up. Accepts a valid
 * Turnstile token OR backend clearance (previously issued low-risk,
 * challenge-verified, or a fresh low-risk assessment of this attempt).
 * Flagged traffic with none of those must complete /verify first.
 */
export async function decideAuthGate(input: {
  turnstileToken?: string;
  telemetry?: BotTelemetry | null;
}): Promise<AuthGateDecision> {
  const req = getRequest();
  const { clientIp } = await import("./auth-guard.server");
  const ip = clientIp(req.headers);
  const userAgent = req.headers.get("user-agent") ?? "";
  const gate = await import("./site-gate.server");

  if ((await gate.hasVerifiedSession()).verified) return { ok: true, via: "verified-cookie" };
  if (readClearanceCookie(ip, userAgent)) return { ok: true, via: "clearance" };
  if (input.turnstileToken && (await gate.verifyTurnstileToken(input.turnstileToken, ip))) {
    gate.markVerifiedSession();
    setClearanceCookie("challenge-verified", ip, userAgent);
    return { ok: true, via: "turnstile" };
  }

  const assessment = await assessBotRisk(input.telemetry ?? null);
  if (!assessment.challenge) {
    // Low risk but no secret configured means no clearance could be
    // signed; the assessment itself still vouches for THIS attempt only
    // when a secret exists to bind it — otherwise fail closed to /verify
    // exactly as sign-in did before (Turnstile secret unset = refuse).
    if (assessment.cleared) return { ok: true, via: "low-risk" };
    return { ok: false, needsVerify: true, score: assessment.score, reasons: ["gate-not-configured"] };
  }
  return {
    ok: false,
    needsVerify: true,
    score: assessment.score,
    reasons: assessment.reasons,
  };
}

/**
 * /verify page completion: verify the checkbox token through the existing
 * Turnstile path, remember the browser (bh_verified, 12h) and issue a
 * challenge-verified clearance so the return to /auth needs no re-check.
 */
export async function completeBotChallenge(token: string): Promise<{ ok: boolean }> {
  const req = getRequest();
  const { clientIp } = await import("./auth-guard.server");
  const ip = clientIp(req.headers);
  const userAgent = req.headers.get("user-agent") ?? "";
  const gate = await import("./site-gate.server");
  const ok = await gate.verifyAuthChallenge(token, ip);
  if (ok) setClearanceCookie("challenge-verified", ip, userAgent);
  console.info("[bot-gate] challenge completion", { ok });
  return { ok };
}
