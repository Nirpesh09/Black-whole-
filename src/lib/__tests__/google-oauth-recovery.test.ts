import { describe, expect, it, vi } from "vitest";
import { completeRuntimeOAuthSession, startGoogleOAuth } from "../google-oauth-recovery";

describe("Google OAuth recovery", () => {
  it("waits for runtime config before looking up the session client", async () => {
    let resolve!: () => void;
    const config = new Promise<void>((done) => {
      resolve = done;
    });
    const stale = vi.fn();
    const owned = vi.fn(async () => ({ error: null }));
    let current = stale;
    const pending = completeRuntimeOAuthSession(config, () => current());
    expect(stale).not.toHaveBeenCalled();
    current = owned;
    resolve();
    expect(await pending).toEqual({ error: null });
    expect(owned).toHaveBeenCalledOnce();
    expect(stale).not.toHaveBeenCalled();
  });

  it("keeps the working bridge and never starts a second OAuth flow", async () => {
    const redirect = vi.fn();
    const startOwnedOAuth = vi.fn(async () => true);
    expect(
      await startGoogleOAuth({
        beginBridge: async () => ({ configured: true, url: "https://accounts.google.com/" }),
        redirect,
        startOwnedOAuth,
      }),
    ).toBe(true);
    expect(redirect).toHaveBeenCalledWith("https://accounts.google.com/");
    expect(startOwnedOAuth).not.toHaveBeenCalled();
  });

  it("recovers when the bridge is not configured", async () => {
    const redirect = vi.fn();
    const startOwnedOAuth = vi.fn(async () => true);
    expect(
      await startGoogleOAuth({
        beginBridge: async () => ({ configured: false }),
        redirect,
        startOwnedOAuth,
      }),
    ).toBe(true);
    expect(startOwnedOAuth).toHaveBeenCalledOnce();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("recovers when bridge startup throws", async () => {
    const startOwnedOAuth = vi.fn(async () => true);
    expect(
      await startGoogleOAuth({
        beginBridge: async () => {
          throw new Error("bridge unavailable");
        },
        redirect: vi.fn(),
        startOwnedOAuth,
      }),
    ).toBe(true);
    expect(startOwnedOAuth).toHaveBeenCalledOnce();
  });

  it("does not invoke a session setter when config readiness rejects", async () => {
    const setSession = vi.fn(async () => ({ error: null }));
    await expect(
      completeRuntimeOAuthSession(Promise.reject(new Error("offline")), setSession),
    ).rejects.toThrow("offline");
    expect(setSession).not.toHaveBeenCalled();
  });

  it("returns a usable failure if both routes fail", async () => {
    expect(
      await startGoogleOAuth({
        beginBridge: async () => {
          throw new Error("configuration unavailable");
        },
        redirect: vi.fn(),
        startOwnedOAuth: async () => {
          throw new Error("provider unavailable");
        },
      }),
    ).toBe(false);
  });
});
