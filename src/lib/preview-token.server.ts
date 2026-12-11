// ---------------------------------------------------------------------------
// Signed preview URLs — the workspace preview is served by Node.js.
//
// The project's generated HTML is no longer composed in the browser via
// `srcDoc`. The server itself serves it as a real HTTP response with the
// correct `text/html` content type, so the preview is byte-for-byte the site
// the agent wrote. Because the preview iframe is deliberately sandboxed (the
// HTML is model-generated, so it is treated as hostile), it cannot send the
// workspace session cookie — so access is granted with a short-lived signed
// token minted for the project owner only.
// ---------------------------------------------------------------------------

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { configuredServiceRoleKey } from "@/lib/supabase-endpoint.server";

const TTL_MS = 15 * 60 * 1000;

/**
 * Key that HMAC-signs preview tokens. Fail-closed (audit 1.3/2.5): the
 * old literal fallback meant preview
 * tokens were forgeable with a publicly known key whenever the env vars
 * were unset. PREVIEW_SIGNING_SECRET is preferred; the service-role key
 * is an acceptable server-only fallback (it is a real secret, never a
 * literal). Throws when nothing is configured — set
 * PREVIEW_SIGNING_SECRET in Lovable Build secrets.
 */
function signingKey(): string {
  const base = process.env.PREVIEW_SIGNING_SECRET || configuredServiceRoleKey();
  if (!base) {
    throw new Error(
      "Preview signing is not configured: set PREVIEW_SIGNING_SECRET (or a service-role key) in Lovable secrets.",
    );
  }
  return createHash("sha256").update(`${base}/preview-url-signing/v1`).digest("hex");
}

/** Mint a token binding (projectId, userId) to an expiry. */
export function signPreviewToken(
  projectId: string,
  userId: string,
  expiresAt = Date.now() + TTL_MS,
): string {
  const payload = `${projectId}.${userId}.${expiresAt}`;
  const sig = createHmac("sha256", signingKey()).update(payload).digest("base64url");
  return `${expiresAt}.${sig}`;
}

/** Constant-time verification of a token for a given (projectId, userId). */
export function verifyPreviewToken(
  projectId: string,
  userId: string,
  token: string | null,
): boolean {
  if (!token) return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const expiresAt = Number(token.slice(0, dot));
  const sig = token.slice(dot + 1);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now() || !sig) return false;
  const expected = createHmac("sha256", signingKey())
    .update(`${projectId}.${userId}.${expiresAt}`)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
