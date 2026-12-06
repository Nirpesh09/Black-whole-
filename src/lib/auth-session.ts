/**
 * Pure session helpers for the login flow.
 *
 * No imports, no Supabase client, no network: everything here is a pure
 * function over a token string or a storage snapshot, so it is unit-tested
 * in src/lib/__tests__/login-fixes.test.ts and safe to import from both
 * client components and server functions.
 *
 * Why this exists (2026-12-06, login broken on the phone):
 * - Every server-function call awaited supabase.auth.getSession() first
 *   (auth-attacher.ts), and every agent API call did the same
 *   (auth-fetch.ts currentToken). On a slow connection that serialises
 *   every call behind an auth round-trip, and a transiently slow token
 *   refresh makes getSession() return null — so calls went out with NO
 *   Authorization header ("Unauthorized: No authorization header provided")
 *   even though the user was signed in. The fix is a cached token: read
 *   it from memory while it is still fresh, and only hit getSession()
 *   when it is missing or about to expire.
 * - The _authenticated route guard failed closed on a slow getSession()
 *   (6s timeout, then redirect to /auth), while the /auth page bounces a
 *   signed-in user straight back to /dashboard — a redirect loop that a
 *   hard refresh "fixed" by re-reading the session from storage. The fix
 *   is readStoredSession(): a non-expired token in storage proves the
 *   sign-in without any network, so the guard lets the navigation through
 *   and the client hydrates the session a moment later.
 */

// A token this close to expiring is treated as stale: the refresh (or the
// next getSession) must run before it is used.
export const TOKEN_FRESHNESS_MARGIN_MS = 60_000;

function base64UrlDecode(input: string): string {
  const b64 =
    input.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (input.length % 4)) % 4);
  // atob exists in browsers and in Node 16+ (vitest). The percent-encoding
  // round-trip keeps non-ASCII payloads (names, emails) intact.
  const bin = atob(b64);
  return decodeURIComponent(
    [...bin]
      .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, "0")}`)
      .join(""),
  );
}

/** Expiry of a JWT in ms since epoch, or null when it cannot be read. */
export function decodeJwtExp(token: string): number | null {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const payload = JSON.parse(base64UrlDecode(parts[1])) as unknown;
    const exp =
      typeof payload === "object" && payload !== null && "exp" in payload
        ? (payload as { exp?: unknown }).exp
        : null;
    return typeof exp === "number" && Number.isFinite(exp) ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/** True when the token is provably valid for longer than the margin. */
export function isTokenFresh(
  token: string,
  nowMs: number = Date.now(),
  marginMs: number = TOKEN_FRESHNESS_MARGIN_MS,
): boolean {
  const expMs = decodeJwtExp(token);
  if (expMs === null) return false; // cannot prove freshness: treat as stale
  return expMs - nowMs > marginMs;
}

// ---------------------------------------------------------------------------
// In-memory access-token cache. The single writer is rememberToken(), called
// from the auth state listener (use-background-chat) and from currentToken()
// after a getSession()/refresh; the readers are getCachedToken() (used by the
// server-function attacher and the agent API client). A token is only ever
// served while it is provably fresh, so a stale cache can never send a dead
// credential — the worst case is one extra getSession() call.
// ---------------------------------------------------------------------------

let cachedToken: string | null = null;

export function rememberToken(token: string | null | undefined): void {
  if (token) cachedToken = token;
}

export function getCachedToken(nowMs: number = Date.now()): string | null {
  if (cachedToken && isTokenFresh(cachedToken, nowMs)) return cachedToken;
  return null;
}

export function clearCachedToken(): void {
  cachedToken = null;
}

// ---------------------------------------------------------------------------
// Stored session: the session Supabase persists in localStorage under
// sb-<project-ref>-auth-token (the same key pattern user-error-reporter.ts
// already scans). Reading it is synchronous and needs no network, which is
// exactly what a slow token refresh cannot offer.
// ---------------------------------------------------------------------------

export type StoredSession = {
  accessToken: string;
  refreshToken: string;
  /** The Supabase user object as stored, or null when the row has none. */
  user: unknown;
  /** Access-token expiry, ms since epoch. */
  expiresAtMs: number;
};

const STORED_SESSION_KEY = /^sb-.*-auth-token$/;

export type SessionStorageLike = {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
};

function defaultStorage(): SessionStorageLike | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The persisted session, when one exists and its access token is still
 * fresh. Returns null when storage is unavailable/blocked, no session key
 * exists, the row is malformed, or the token is expired (or about to
 * expire). When several session keys match, the one with the latest expiry
 * wins.
 */
export function readStoredSession(
  storage: SessionStorageLike | null = defaultStorage(),
  nowMs: number = Date.now(),
): StoredSession | null {
  if (!storage) return null;
  let best: StoredSession | null = null;
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k || !STORED_SESSION_KEY.test(k)) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(storage.getItem(k) ?? "null");
    } catch {
      continue;
    }
    if (typeof parsed !== "object" || parsed === null) continue;
    const row = parsed as Record<string, unknown>;
    const accessToken = row.access_token;
    if (typeof accessToken !== "string" || !accessToken) continue;
    const refreshToken =
      typeof row.refresh_token === "string" ? row.refresh_token : "";
    // Supabase stores expires_at in seconds; fall back to the JWT exp.
    const expiresAtMs =
      typeof row.expires_at === "number" && Number.isFinite(row.expires_at)
        ? row.expires_at * 1000
        : decodeJwtExp(accessToken);
    if (expiresAtMs === null) continue;
    if (expiresAtMs - nowMs <= TOKEN_FRESHNESS_MARGIN_MS) continue;
    const candidate: StoredSession = {
      accessToken,
      refreshToken,
      user: row.user ?? null,
      expiresAtMs,
    };
    if (!best || candidate.expiresAtMs > best.expiresAtMs) best = candidate;
  }
  return best;
}
