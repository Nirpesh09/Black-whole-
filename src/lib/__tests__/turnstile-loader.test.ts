// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

const selector = 'script[src^="https://challenges.cloudflare.com/turnstile/"]';
afterEach(() => {
  document.querySelectorAll(selector).forEach((script) => script.remove());
  delete window.turnstile;
  vi.resetModules();
});

describe("shared Turnstile loader", () => {
  it("loads a single script and waits for provider readiness for concurrent callers", async () => {
    const { loadTurnstile } = await import("../turnstile-loader.client");
    const first = loadTurnstile();
    const second = loadTurnstile();
    expect(second).toBe(first);
    expect(document.querySelectorAll(selector)).toHaveLength(1);
    let notify: (() => void) | undefined;
    let resolved = false;
    void first.then(() => {
      resolved = true;
    });
    const api = {
      ready: (callback: () => void) => {
        notify = callback;
      },
      render: vi.fn(() => "widget"),
      remove: vi.fn(),
      reset: vi.fn(),
      execute: vi.fn(),
    };
    window.turnstile = api;
    document.querySelector(selector)?.dispatchEvent(new Event("load"));
    await Promise.resolve();
    expect(resolved).toBe(false);
    notify?.();
    await first;
    expect(resolved).toBe(true);
  });

  it("drops a failed script and can start one clean retry", async () => {
    const { loadTurnstile } = await import("../turnstile-loader.client");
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
