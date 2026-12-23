import { afterEach, describe, expect, it, vi } from "vitest";
import { approvedProviderConfig, verifyProvider } from "../providers.server";
import { publicErrorSummary } from "../public-error-summary";

afterEach(() => vi.unstubAllGlobals());

describe("provider credential boundaries", () => {
  it("rejects unknown, custom, caller-controlled endpoints and mismatched formats", () => {
    expect(approvedProviderConfig("custom", "https://example.com/v1")).toBeNull();
    expect(approvedProviderConfig("openai", "https://example.com/v1")).toBeNull();
    expect(approvedProviderConfig("openai", "https://api.openai.com/v1?foo=1")).toBeNull();
    expect(approvedProviderConfig("openai", null, "anthropic")).toBeNull();
    expect(approvedProviderConfig("unknown")).toBeNull();
    expect(approvedProviderConfig("openai", "https://api.openai.com/v1/")).toEqual({
      base: "https://api.openai.com/v1",
      format: "openai",
    });
  });
  it("never makes a call for an unapproved destination", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const r = await verifyProvider({
      provider: "openai",
      apiKey: "test",
      baseUrl: "https://example.com",
    });
    expect(r.ok).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("disables redirects and returns only the approved provider models", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ data: [{ id: "gpt-test" }] })));
    vi.stubGlobal("fetch", fetch);
    expect(await verifyProvider({ provider: "openai", apiKey: "test" })).toEqual({
      ok: true,
      models: ["gpt-test"],
    });
    expect(fetch).toHaveBeenCalledWith(
      "https://api.openai.com/v1/models",
      expect.objectContaining({ redirect: "error" }),
    );
  });
  it("does not expose an upstream error that echoes a key", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response("secret-test", { status: 401 }));
    vi.stubGlobal("fetch", fetch);
    expect(await verifyProvider({ provider: "openai", apiKey: "secret-test" })).toEqual({
      ok: false,
      error: "Provider request failed (HTTP 401).",
    });
  });
});

describe("public error telemetry", () => {
  it("drops auth URLs completely", () => {
    expect(
      publicErrorSummary("code 123456", "https://blackwhole.online/auth/google?code=secret"),
    ).toBeNull();
    expect(publicErrorSummary("secret", "https://other.test/")).toBeNull();
  });
  it("does not retain claimant text, tokens, path parameters or fragments", () => {
    const summary = publicErrorSummary(
      "TypeError token=123456",
      "https://blackwhole.online/workspace/private-id?token=secret#credential",
    );
    expect(summary).toEqual({
      kind: "untrusted-client",
      message: "Client type error",
      path: "/workspace",
      pageUrl: "https://blackwhole.online/workspace",
    });
  });
  it("collapses arbitrary paths and messages into a finite safe set", () => {
    expect(
      publicErrorSummary("my secret", "https://blackwhole.online/random-secret")?.pageUrl,
    ).toBe("https://blackwhole.online/other");
  });
});
