// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";

const lease = vi.hoisted(() => ({ session_id: "existing", manual: true }));
vi.mock("../computer-store.server", () => ({
  sharedComputer: () => true,
  readComputer: vi.fn(async () => lease),
  handoffComputer: vi.fn(async (_user: string, id: string, manual: boolean) => {
    if (id !== lease.session_id) throw new Error("Stale session");
    lease.manual = manual;
  }),
  removeComputer: vi.fn(),
  claimComputer: vi.fn(),
}));
import { openComputer, controlComputer, hbBrowserAct } from "../hyperbrowser.server";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("joins the existing computer from a cold worker and honors the shared manual lock", async () => {
  vi.stubEnv("HYPERBROWSER_API_KEY", "fixture");
  const http = vi.fn(async () =>
    Response.json({
      status: "active",
      wsEndpoint: "private",
      liveUrl: "https://app.hyperbrowser.ai/live?token=fixture",
    }),
  );
  vi.stubGlobal("fetch", http);
  expect(await hbBrowserAct("user", "press", { key: "Enter" })).toMatchObject({ ok: false });
  expect(http).not.toHaveBeenCalled();
  const session = await openComputer("user");
  expect(session).toMatchObject({ sessionId: "existing", takeover: true });
  expect(http).toHaveBeenCalledWith(expect.stringMatching(/session\/existing$/), expect.anything());
  await expect(controlComputer("user", "old", false)).rejects.toThrow();
  await controlComputer("user", "existing", false);
  expect(lease.manual).toBe(false);
  lease.manual = true;
  expect(await hbBrowserAct("user", "click", { element: 1 })).toMatchObject({ ok: false });
  expect(http).toHaveBeenCalledTimes(1);
});
