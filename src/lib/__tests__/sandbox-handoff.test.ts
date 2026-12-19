import { afterEach, beforeEach, expect, it, vi } from "vitest";
const { list, connect, primary, create, request, kill } = vi.hoisted(() => ({
  list: vi.fn(),
  connect: vi.fn(),
  primary: vi.fn(),
  create: vi.fn(),
  request: vi.fn(),
  kill: vi.fn(),
}));
vi.mock("@e2b/code-interpreter", () => ({ Sandbox: { list, connect, create } }));
vi.mock("../hyperbrowser.server", () => ({
  hbBrowserAct: primary,
  HyperBrowserUnavailableError: class extends Error {},
  setBrowserTakeover: vi.fn(),
  isBrowserTakeover: vi.fn(),
}));
vi.mock("../../integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
vi.mock("../web-browse.server", () => ({ safeWebsiteUrlForSandbox: vi.fn() }));
vi.mock("../upload-validation.server", () => ({ validateImageBytes: vi.fn() }));
import { browserAct, driveComputer, joinComputer } from "../superagent-browser.server";
beforeEach(() => {
  vi.stubEnv("E2B_API_KEY", "fixture");
  vi.stubGlobal("fetch", request);
  list.mockImplementation(({ query }) => ({
    nextItems: async () => (query.metadata.userId === "owner" ? [{ sandboxId: "mine" }] : []),
  }));
  connect.mockResolvedValue({
    sandboxId: "mine",
    trafficAccessToken: "test-token",
    getHost: () => "browser.example",
    kill,
  });
  request.mockImplementation(async (_url: string, options: RequestInit) => {
    const payload = options.body ? JSON.parse(String(options.body)) : null;
    if (!payload) return Response.json({ ok: true, ready: true });
    return Response.json(
      payload.action === "human"
        ? { ok: true, takeover: payload.params.op === "take", frame: "data:image/jpeg;base64,AA==" }
        : { ok: false, error: "User has control." },
    );
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("joins only a caller's warm sandbox with private traffic and keeps agent actions there", async () => {
  const view = await joinComputer("owner");
  expect(view?.sessionId).toBe("mine");
  expect(await driveComputer("owner", "mine", { op: "take" })).toMatchObject({ takeover: true });
  expect(await browserAct("owner", "extract", {})).toMatchObject({
    ok: false,
    error: "User has control.",
  });
  expect(primary).not.toHaveBeenCalled();
  for (const [url, opts] of request.mock.calls) {
    expect(url).toMatch(/^https:\/\/browser\.example\/(health|act)$/);
    expect(opts.headers["e2b-traffic-access-token"]).toBe("test-token");
    expect(opts.redirect).toBe("error");
  }
  expect(JSON.stringify(view)).not.toContain("test-token");
  await driveComputer("owner", "mine", { op: "stop" });
  expect(kill).toHaveBeenCalledOnce();
});
it("never connects to an unowned or stale id, even for stop", async () => {
  await expect(driveComputer("other", "mine", { op: "stop" })).rejects.toThrow();
  await expect(driveComputer("owner", "old", { op: "click" })).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
  expect(create).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});
it("refuses to forward manual input without a private traffic token", async () => {
  connect.mockResolvedValueOnce({ sandboxId: "mine", getHost: () => "browser.example" });
  await expect(driveComputer("owner", "mine", { op: "take" })).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});
