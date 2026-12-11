// Server-only: one-click CLI pairing.
//
// Pasting a token out of ~/.codex/auth.json or an Antigravity session is the
// step people abandon. Instead the signed-in app mints a short-lived pairing
// code, the user runs one command on their machine, and the local script reads
// the CLI's own credential file and posts it back. No token is ever copied by
// hand, and the code alone cannot be reused after it expires.
import { createHmac, timingSafeEqual } from "node:crypto";
import { configuredServiceRoleKey } from "@/lib/supabase-endpoint.server";

const TTL_MS = 15 * 60 * 1000;

function secret(): string {
  const s = process.env.ADMIN_SESSION_SECRET || configuredServiceRoleKey();
  if (!s) throw new Error("cli-pair: no signing secret configured");
  return s;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url").slice(0, 32);
}

/** `v1.<userId>.<expiryMs>.<sig>` — opaque, tamper-evident, 15 minutes. */
export function createPairCode(userId: string): { code: string; expiresAt: string } {
  const exp = Date.now() + TTL_MS;
  const payload = `v1.${userId}.${exp}`;
  return { code: `${payload}.${sign(payload)}`, expiresAt: new Date(exp).toISOString() };
}

export function verifyPairCode(code: string): { userId: string } | { error: string } {
  const parts = String(code || "").trim().split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return { error: "That pairing code is not valid." };
  const [, userId, expRaw, sig] = parts;
  const payload = `v1.${userId}.${expRaw}`;
  const expected = sign(payload);
  try {
    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return { error: "That pairing code is not valid." };
    }
  } catch {
    return { error: "That pairing code is not valid." };
  }
  if (Number(expRaw) < Date.now()) return { error: "That pairing code has expired. Generate a new one." };
  return { userId };
}
