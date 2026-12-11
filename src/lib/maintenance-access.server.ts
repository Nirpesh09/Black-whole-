// ---------------------------------------------------------------------------
// Time-limited access links for a closed site.
//
// While a maintenance window is running the whole site is gated. For urgent
// work the owner can mint a link that opens the site for that one visitor for a
// chosen number of minutes (default 30), without ending the shutdown for anyone
// else. Links are stateless: the token is `<expiry>.<signature>`, where the
// signature is an HMAC over the expiry, so no database row and no cleanup job is
// needed, and a link cannot be extended by editing the URL.
//
// Server-only: it touches secrets. Never import this from client code.
// ---------------------------------------------------------------------------
import { createHmac, timingSafeEqual } from "node:crypto";
import { configuredServiceRoleKey } from "@/lib/supabase-endpoint.server";
import { MAINTENANCE } from "@/lib/maintenance";

/** Emails allowed to mint links. */
export const OWNER_EMAILS = ["parulnirpesh@gmail.com", "dhruvff99legend@gmail.com"];

export const ACCESS_MIN_MINUTES = 5;
export const ACCESS_MAX_MINUTES = 24 * 60;
export const ACCESS_DEFAULT_MINUTES = 30;

/** Secret used to sign links. Falls back to the service role key, which is
 *  already present on the server, so no extra configuration is required. */
function signingSecret(): string {
  const secret = process.env["MAINTENANCE_LINK_SECRET"] || configuredServiceRoleKey();
  // Fail closed: never sign with a value published in source.
  if (!secret) throw new Error("Maintenance links are not configured.");
  return secret;
}

function sign(expiry: string): string {
  return createHmac("sha256", signingSecret()).update(expiry).digest("base64url");
}

/** Mint a token that stops working at `expiresAt` (epoch ms). */
export function mintAccessToken(expiresAt: number): string {
  const expiry = String(Math.floor(expiresAt));
  return `${expiry}.${sign(expiry)}`;
}

export interface AccessCheck {
  valid: boolean;
  expiresAt: number;
  reason?: string;
}

/** Verify a token. Constant-time compare, and never throws. */
export function verifyAccessToken(token: string | null | undefined): AccessCheck {
  if (!token) return { valid: false, expiresAt: 0, reason: "missing" };
  const [expiry, signature] = token.split(".");
  if (!expiry || !signature || !/^\d+$/.test(expiry)) {
    return { valid: false, expiresAt: 0, reason: "malformed" };
  }
  const expected = sign(expiry);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { valid: false, expiresAt: 0, reason: "bad_signature" };
  }
  const expiresAt = Number(expiry);
  if (!Number.isFinite(expiresAt) || Date.now() >= expiresAt) {
    return { valid: false, expiresAt, reason: "expired" };
  }
  return { valid: true, expiresAt };
}

/** Clamp a requested duration into the allowed range. */
export function clampMinutes(minutes: unknown): number {
  const n = Number(minutes);
  if (!Number.isFinite(n)) return ACCESS_DEFAULT_MINUTES;
  return Math.min(ACCESS_MAX_MINUTES, Math.max(ACCESS_MIN_MINUTES, Math.round(n)));
}
