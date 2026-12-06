import { describe, expect, it } from "vitest";
import {
  clearCachedToken,
  decodeJwtExp,
  getCachedToken,
  isTokenFresh,
  readStoredSession,
  rememberToken,
  type SessionStorageLike,
} from "@/lib/auth-session";

// 2026-12-06 login broken on the phone: every server-function call awaited
// supabase.auth.getSession() first (auth-attacher.ts), and every agent API
// call did the same (auth-fetch.ts currentToken). On a slow connection that
// serialises every call behind an auth round-trip, and a transiently slow
// token refresh makes getSession() return null — so calls went out with NO
// Authorization header ("Unauthorized: No authorization header provided")
// even though the user was signed in. The fix is a cached token: serve it
// from memory while it is provably fresh, and only hit getSession() when it
// is missing or about to expire. The _authenticated guard failed closed on
// the same slow getSession() (6s timeout, then redirect to /auth) while the
// /auth page bounces a signed-in user straight back to /dashboard — a loop
// a hard refresh "fixed" by re-reading the session from storage. The fix
// there is readStoredSession(): a non-expired token in storage proves the
// sign-in with no network at all.

const NOW = 1_700_000_000_000; // fixed "now" so expiry maths is exact

function base64Url(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj))
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fakeJwt(expSeconds: number | null, extra: Record<string, unknown> = {}): string {
  const payload =
    expSeconds === null ? { sub: "u1", ...extra } : { sub: "u1", exp: expSeconds, ...extra };
  return `eyJhbGciOiJIUzI1NiJ9.${base64Url(payload)}.sig`;
}

function fakeStorage(entries: Record<string, string>): SessionStorageLike {
  const keys = Object.keys(entries);
  return {
    get length() {
      return keys.length;
    },
    key(i: number) {
      return keys[i] ?? null;
    },
    getItem(k: string) {
      return k in entries ? entries[k] : null;
    },
  };
}

function storedRow(accessToken: string, expiresAtSeconds?: number): string {
  return JSON.stringify({
    access_token: accessToken,
    refresh_token: "refresh-1",
    expires_at: expiresAtSeconds ?? Math.floor(NOW / 1000) + 3600,
    user: { id: "u1", email: "me@example.com" },
  });
}

describe("decodeJwtExp", () => {
  it("reads exp in ms from a valid JWT", () => {
    expect(decodeJwtExp(fakeJwt(1_700_000_360))).toBe(1_700_000_360_000);
  });

  it("returns null for a non-JWT", () => {
    expect(decodeJwtExp("not-a-token")).toBeNull();
    expect(decodeJwtExp("a.b")).toBeNull();
    expect(decodeJwtExp("")).toBeNull();
  });

  it("returns null when the payload has no numeric exp", () => {
    expect(decodeJwtExp(fakeJwt(null))).toBeNull();
  });

  it("returns null for unparseable payloads", () => {
    expect(decodeJwtExp("a.!!!.c")).toBeNull();
  });
});

describe("isTokenFresh", () => {
  it("is fresh when expiry is well beyond the margin", () => {
    expect(isTokenFresh(fakeJwt(Math.floor(NOW / 1000) + 3600), NOW)).toBe(true);
  });

  it("is stale when expiry is inside the 60s margin", () => {
    expect(isTokenFresh(fakeJwt(Math.floor(NOW / 1000) + 30), NOW)).toBe(false);
  });

  it("is stale when expired", () => {
    expect(isTokenFresh(fakeJwt(Math.floor(NOW / 1000) - 10), NOW)).toBe(false);
  });

  it("is stale when expiry cannot be read", () => {
    expect(isTokenFresh("not-a-token", NOW)).toBe(false);
  });
});

describe("token cache", () => {
  it("serves a remembered fresh token without any session read", () => {
    clearCachedToken();
    rememberToken(fakeJwt(Math.floor(NOW / 1000) + 3600));
    expect(getCachedToken(NOW)).toBe(fakeJwt(Math.floor(NOW / 1000) + 3600));
  });

  it("does not serve an expired token", () => {
    clearCachedToken();
    rememberToken(fakeJwt(Math.floor(NOW / 1000) - 10));
    expect(getCachedToken(NOW)).toBeNull();
  });

  it("does not serve a token expiring inside the margin", () => {
    clearCachedToken();
    rememberToken(fakeJwt(Math.floor(NOW / 1000) + 30));
    expect(getCachedToken(NOW)).toBeNull();
  });

  it("clearCachedToken drops the token (sign-out must never send it again)", () => {
    clearCachedToken();
    rememberToken(fakeJwt(Math.floor(NOW / 1000) + 3600));
    clearCachedToken();
    expect(getCachedToken(NOW)).toBeNull();
  });

  it("remembering null/undefined keeps the previous token", () => {
    clearCachedToken();
    const token = fakeJwt(Math.floor(NOW / 1000) + 3600);
    rememberToken(token);
    rememberToken(null);
    rememberToken(undefined);
    expect(getCachedToken(NOW)).toBe(token);
  });
});

describe("readStoredSession", () => {
  it("returns the stored session when its token is fresh", () => {
    const token = fakeJwt(Math.floor(NOW / 1000) + 3600);
    const found = readStoredSession(
      fakeStorage({ "sb-abcdef-auth-token": storedRow(token) }),
      NOW,
    );
    expect(found?.accessToken).toBe(token);
    expect(found?.refreshToken).toBe("refresh-1");
    expect(found?.user).toEqual({ id: "u1", email: "me@example.com" });
  });

  it("returns null when storage is unavailable", () => {
    expect(readStoredSession(null, NOW)).toBeNull();
  });

  it("returns null when no session key exists", () => {
    expect(readStoredSession(fakeStorage({ "bw.theme": "black" }), NOW)).toBeNull();
  });

  it("returns null for an expired stored token", () => {
    const token = fakeJwt(Math.floor(NOW / 1000) - 10);
    const found = readStoredSession(
      fakeStorage({
        "sb-abcdef-auth-token": storedRow(token, Math.floor(NOW / 1000) - 10),
      }),
      NOW,
    );
    expect(found).toBeNull();
  });

  it("returns null for a malformed row", () => {
    expect(
      readStoredSession(fakeStorage({ "sb-abcdef-auth-token": "{not json" }), NOW),
    ).toBeNull();
    expect(
      readStoredSession(
        fakeStorage({ "sb-abcdef-auth-token": JSON.stringify({ nope: true }) }),
        NOW,
      ),
    ).toBeNull();
  });

  it("prefers the key with the latest expiry when several match", () => {
    const soon = fakeJwt(Math.floor(NOW / 1000) + 600);
    const later = fakeJwt(Math.floor(NOW / 1000) + 3600);
    const found = readStoredSession(
      fakeStorage({
        "sb-aaaa-auth-token": storedRow(soon, Math.floor(NOW / 1000) + 600),
        "sb-bbbb-auth-token": storedRow(later, Math.floor(NOW / 1000) + 3600),
      }),
      NOW,
    );
    expect(found?.accessToken).toBe(later);
  });

  it("falls back to the JWT exp when expires_at is absent", () => {
    const token = fakeJwt(Math.floor(NOW / 1000) + 3600);
    const row = JSON.stringify({
      access_token: token,
      refresh_token: "refresh-1",
      user: { id: "u1" },
    });
    const found = readStoredSession(fakeStorage({ "sb-abcdef-auth-token": row }), NOW);
    expect(found?.accessToken).toBe(token);
    expect(found?.expiresAtMs).toBe((Math.floor(NOW / 1000) + 3600) * 1000);
  });
});
