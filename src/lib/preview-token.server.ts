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

const TTL_MS = 15 * 60 * 1000;

function signingKey(): string {
  const base =
    process.env.PREVIEW_SIGNING_SECRET ||
    (process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.BW_SERVICE_ROLE_KEY) ||
    "blackhole-dev-preview-secret";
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
