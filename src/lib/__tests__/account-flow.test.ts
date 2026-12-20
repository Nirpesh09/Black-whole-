import type { Session } from "@supabase/supabase-js";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  refreshSession: vi.fn(),
  maybeSingle: vi.fn(),
  configured: Promise.resolve(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  get supabaseConfigReady() {
    return sdk.configured;
  },
  supabase: {
    auth: sdk,
    from: () => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      abortSignal() {
        return this;
      },
      maybeSingle: sdk.maybeSingle,
    }),
  },
}));

function fixture(id = "a", aal = "aal1") {
  const payload = Buffer.from(
    JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600, aal, sub: id }),
  ).toString("base64url");
  return {
    user: { id, factors: [{ id: "factor", status: "verified", factor_type: "totp" }] },
    access_token: "fixture." + payload + ".test",
  } as Session;
}
const response = (session: Session | null) => ({ data: { session }, error: null });
const origin = "https://blackwhole.online";
const emit = (event: string, session: Session | null) =>
  sdk.onAuthStateChange.mock.calls[0][0](event, session);

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  sdk.configured = Promise.resolve();
  sdk.getSession.mockResolvedValue(response(fixture()));
  vi.stubGlobal("window", { location: { origin } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("restoring the browser session", () => {
  it("uses one listener and one read after runtime configuration, even for concurrent callers", async () => {
    let resume!: () => void;
    sdk.configured = new Promise((resolve) => {
      resume = resolve;
    });
    const { getBrowserSession, subscribeSession } = await import("../browser-session");
    const release = subscribeSession(vi.fn());
    const reads = [getBrowserSession(), getBrowserSession()];
    expect(sdk.onAuthStateChange).not.toHaveBeenCalled();
    resume();
    await Promise.all(reads);
    expect((await getBrowserSession())?.user.id).toBe("a");
    expect(sdk.getSession).toHaveBeenCalledOnce();
    expect(sdk.onAuthStateChange).toHaveBeenCalledOnce();
    release();
  });
  it("cannot resurrect a signed-out session from a late getSession", async () => {
    let finish!: () => void;
    sdk.getSession.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(response(fixture()));
        }),
    );
    const { getBrowserSession, browserSnapshot } = await import("../browser-session");
    const restoring = getBrowserSession();
    await Promise.resolve();
    emit("SIGNED_OUT", null);
    finish();
    expect(await restoring).toBeNull();
    expect(browserSnapshot().session).toBeNull();
  });
  it("keeps a slow restore distinct from sign-out and permits a retry", async () => {
    vi.useFakeTimers();
    sdk.getSession.mockReturnValueOnce(new Promise(() => {}));
    const { getBrowserSession, browserSnapshot } = await import("../browser-session");
    const pending = expect(getBrowserSession()).rejects.toThrow(/timed out/);
    await vi.advanceTimersByTimeAsync(9001);
    await pending;
    expect(browserSnapshot().unavailable).toBe(true);
    expect((await getBrowserSession())?.user.id).toBe("a");
    expect(browserSnapshot().unavailable).toBe(false);
    expect(sdk.onAuthStateChange).toHaveBeenCalledOnce();
  });
  it("requires an elevated session for a verified authenticator", async () => {
    const { pendingTotp } = await import("../auth-session");
    expect(pendingTotp(fixture())).toBe("factor");
    expect(pendingTotp(fixture("a", "aal2"))).toBeNull();
    expect(pendingTotp(null)).toBeNull();
  });
  it("preserves deep links while avoiding another login or onboarding redirect", async () => {
    const { safeAppPath } = await import("../app-subdomain");
    for (const dest of [
      "//elsewhere.invalid",
      "/auth?next=abc",
      "/verify",
      "/a/../onboarding",
      "/%2felsewhere.invalid",
      "/",
    ]) {
      expect(safeAppPath(dest)).toBe("/dashboard");
    }
    expect(safeAppPath("/projects?filter=mine#recent")).toBe("/projects?filter=mine#recent");
  });
  it("shares only a known host across subdomains and clears it on its own host", async () => {
    const { rememberSessionHost, readSessionHost } = await import("../session-host");
    const doc = { cookie: "bw_session_host=elsewhere.invalid" };
    const loc = { hostname: "app.blackwhole.online" };
    vi.stubGlobal("document", doc);
    vi.stubGlobal("location", loc);
    expect(readSessionHost()).toBeNull();
    rememberSessionHost(true);
    expect(doc.cookie).toMatch(/^bw_session_host=app\.blackwhole\.online;/);
    loc.hostname = "blackwhole.online";
    rememberSessionHost(false);
    expect(readSessionHost()).toBe("app.blackwhole.online");
    loc.hostname = "app.blackwhole.online";
    rememberSessionHost(false);
    expect(doc.cookie).toContain("Max-Age=0");
  });
});

describe("API calls and onboarding", () => {
  it("shares one refresh across simultaneous 401 responses and retries once", async () => {
    const { authFetch } = await import("../auth-fetch");
    const fresh = fixture("a", "aal2");
    let resolve!: () => void;
    sdk.refreshSession.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = () => {
            emit("TOKEN_REFRESHED", fresh);
            done(response(fresh));
          };
        }),
    );
    const fetcher = vi.fn(
      async (_: string, init: RequestInit) =>
        new Response(null, {
          status:
            new Headers(init.headers).get("authorization") === "Bearer " + fresh.access_token
              ? 200
              : 401,
        }),
    );
    vi.stubGlobal("fetch", fetcher);
    const requests = [authFetch("/api/a"), authFetch("/api/b")];
    await vi.waitFor(() => expect(sdk.refreshSession).toHaveBeenCalledOnce());
    resolve();
    expect((await Promise.all(requests)).map((r) => r.status)).toEqual([200, 200]);
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(sdk.refreshSession).toHaveBeenCalledOnce();
  });
  it("will not replay a request that crossed an account change", async () => {
    const { authFetch } = await import("../auth-fetch");
    const fetcher = vi.fn(async () => {
      emit("SIGNED_IN", fixture("b"));
      return new Response(null, { status: 401 });
    });
    vi.stubGlobal("fetch", fetcher);
    expect((await authFetch("/api/a")).status).toBe(401);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(sdk.refreshSession).not.toHaveBeenCalled();
  });
  it("rejects external destinations and drops a caller's stale token after logout", async () => {
    const { authFetch } = await import("../auth-fetch");
    sdk.getSession.mockResolvedValue(response(null));
    const fetcher = vi.fn(async () => new Response(null));
    vi.stubGlobal("fetch", fetcher);
    await expect(authFetch("https://elsewhere.invalid/")).rejects.toThrow("same-origin");
    await authFetch("/api/a", { headers: { Authorization: "stale" } });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledWith(
      "/api/a",
      expect.objectContaining({ headers: new Headers() }),
    );
  });
  it("does not treat a profile outage as first use and remembers a confirmed save per user", async () => {
    const { onboardingComplete, recordOnboarding } = await import("../onboarding");
    const qc = new QueryClient();
    sdk.maybeSingle
      .mockResolvedValueOnce({ error: { message: "offline" } })
      .mockResolvedValue({ data: null, error: null });
    await expect(onboardingComplete(qc, "a")).rejects.toThrow("profile");
    expect(await onboardingComplete(qc, "a")).toBe(false);
    await recordOnboarding(qc, "a");
    expect(await onboardingComplete(qc, "a")).toBe(true);
    expect(await onboardingComplete(qc, "b")).toBe(false);
    expect(sdk.maybeSingle).toHaveBeenCalledTimes(3);
    qc.clear();
  });
  it("reads status, split UTF-8 and completion frames across arbitrary stream boundaries", async () => {
    const { readRunEvents } = await import("../durable-stream");
    const text =
      ': heartbeat\r\n\r\ndata: {"seq":3,"payload":{"text":"नमस्ते"}}\r\n\r\nevent: status\ndata: {"status":"completed"}\n\nevent: done\ndata: {}\n\n';
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (const byte of new TextEncoder().encode(text)) c.enqueue(Uint8Array.of(byte));
        c.close();
      },
    });
    const event = vi.fn(),
      status = vi.fn();
    expect(await readRunEvents(stream, event, status)).toBe(true);
    expect(event).toHaveBeenCalledWith({ seq: 3, payload: { text: "नमस्ते" } });
    expect(status).toHaveBeenCalledWith("completed");
  });
  it("returns a sanitized JSON error for API failures only", async () => {
    const { apiFailure } = await import("../api");
    const cause = new Error("private diagnostic");
    const r = apiFailure(new Request(origin + "/api/health"), cause);
    expect(r?.status).toBe(500);
    expect(r?.headers.get("content-type")).toContain("application/json");
    expect(await r?.text()).not.toContain(cause.message);
    expect(apiFailure(new Request(origin + "/help"), cause)).toBeNull();
  });
});

describe("external project connections", () => {
  it.each([
    ["fixture.anon.key", "Bearer fixture.anon.key"],
    ["sb_publishable_fixture", null],
  ])("uses only the supplied project key for %s", async (key, expected) => {
    const { probeProjectSupabase } = await import("../project-supabase");
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => new Response(null));
    vi.stubGlobal("fetch", fetcher);
    const result = await probeProjectSupabase("https://fixture.example.invalid", key);
    expect(result.ok).toBe(true);
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe("https://fixture.example.invalid/rest/v1/");
    expect(options.credentials).toBe("omit");
    const headers = new Headers(options.headers);
    expect(headers.get("apikey")).toBe(key);
    expect(headers.get("authorization")).toBe(expected);
    expect(sdk.getSession).not.toHaveBeenCalled();
  });
});
