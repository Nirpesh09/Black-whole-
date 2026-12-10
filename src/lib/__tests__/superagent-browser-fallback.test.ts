import { beforeEach, describe, expect, it, vi } from "vitest";

const { primary, sandboxGuard } = vi.hoisted(() => ({
  primary: vi.fn(),
  sandboxGuard: vi.fn(),
}));

vi.mock("../hyperbrowser.server", () => ({
  hbBrowserAct: primary,
  HyperBrowserUnavailableError: class extends Error {},
  setBrowserTakeover: vi.fn(),
  isBrowserTakeover: vi.fn(),
}));
vi.mock("../web-browse.server", () => ({
  safeWebsiteUrl: vi.fn(),
  safeWebsiteUrlForSandbox: sandboxGuard,
}));
vi.mock("../../integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
vi.mock("../upload-validation.server", () => ({ validateImageBytes: vi.fn() }));

import { browserAct } from "../superagent-browser.server";

describe("Superagent browser driver fallback", () => {
  const url = "https://example.com/";
  beforeEach(() => {
    primary.mockReset();
    sandboxGuard.mockReset();
    sandboxGuard.mockImplementation(() => {
      throw new Error("sandbox guard refusal (test)");
    });
  });

  it.each(["returned", "thrown"])(
    "uses the existing guarded fallback for a %s module-init error",
    async (mode) => {
      const error = "__dirname is not defined";
      if (mode === "returned") primary.mockResolvedValue({ ok: false, error, summary: error });
      else primary.mockRejectedValue(new ReferenceError(error));

      const result = await browserAct("qa-user", "open", { url });

      expect(sandboxGuard).toHaveBeenCalledTimes(1);
      expect(sandboxGuard).toHaveBeenCalledWith(url);
      expect(result).toMatchObject({ ok: false, error: "sandbox guard refusal (test)" });
    },
  );

  it("does not fall back on an unrelated error", async () => {
    const error = "Page did not contain the expected element";
    primary.mockResolvedValue({ ok: false, error, summary: error });
    expect(await browserAct("qa-user", "open", { url })).toMatchObject({ ok: false, error });
    expect(sandboxGuard).not.toHaveBeenCalled();
  });
});
