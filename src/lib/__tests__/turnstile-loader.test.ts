// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

const selector = 'script[src^="https://challenges.cloudflare.com/turnstile/"]';
afterEach(() => {
  document.querySelectorAll(selector).forEach((script) => script.remove());
  delete window.turnstile;
  vi.resetModules();
});

// Faithful to Cloudflare's real api.js: ready() THROWS when the script tag
// carries async/defer ("Remove async/defer from the Turnstile api.js
// script tag before using turnstile.ready()"). The old mock's ready()
// happily queued the callback, so the suite stayed green while production
// login was dead in every browser. Keep this throw.
function realApi() {
  return {
    ready: () => {
      throw new Error(
        "[Cloudflare Turnstile] Remove async/defer from the Turnstile api.js script tag before using turnstile.ready().",
      );
    },
    render: vi.fn(() => "widget"),
    remove: vi.fn(),
    reset: vi.fn(),
    execute: vi.fn(),
  };
}

describe("shared Turnstile loader", () => {
  it("resolves on script load without calling turnstile.ready()", async () => {
    const { loadTurnstile } = await import("../turnstile-loader");
    const first = loadTurnstile();
    const second = loadTurnstile();
    expect(second).toBe(first);
    expect(document.querySelectorAll(selector)).toHaveLength(1);
    window.turnstile = realApi();
    document.querySelector(selector)?.dispatchEvent(new Event("load"));
    await expect(first).resolves.toBeUndefined();
  });

  it("resolves via poll when the API appears after the load event", async () => {
    vi.useFakeTimers();
    try {
      const { loadTurnstile } = await import("../turnstile-loader");
      const pending = loadTurnstile();
      // Load event fires before window.turnstile exists (missed race).
      document.querySelector(selector)?.dispatchEvent(new Event("load"));
      window.turnstile = realApi();
      await vi.advanceTimersByTimeAsync(150);
      await expect(pending).resolves.toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("drops a failed script and can start one clean retry", async () => {
    const { loadTurnstile } = await import("../turnstile-loader");
    const first = loadTurnstile();
    const firstScript = document.querySelector(selector);
    firstScript?.dispatchEvent(new Event("error"));
    await expect(first).rejects.toThrow();
    expect(document.querySelectorAll(selector)).toHaveLength(0);
    const second = loadTurnstile();
    const secondScript = document.querySelector(selector);
    expect(secondScript).not.toBe(firstScript);
    secondScript?.dispatchEvent(new Event("error"));
    await expect(second).rejects.toThrow();
  });
});
