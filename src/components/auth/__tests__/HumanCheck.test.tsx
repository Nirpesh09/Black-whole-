import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HumanCheck } from "../HumanCheck";

vi.mock("@/lib/turnstile-loader", () => ({
  loadTurnstile: () => Promise.resolve(),
}));

describe("HumanCheck widget watchdog", () => {
  beforeEach(() => vi.useFakeTimers());

  afterEach(() => {
    cleanup();
    delete window.turnstile;
    vi.useRealTimers();
  });

  it("keeps waiting for the real token when Turnstile hides the iframe in a closed shadow root", async () => {
    const onToken = vi.fn();
    const onUnavailable = vi.fn();
    window.turnstile = {
      render: (node) => {
        const host = document.createElement("div");
        host.attachShadow({ mode: "closed" }).append(document.createElement("iframe"));
        const field = document.createElement("input");
        field.type = "hidden";
        field.name = "cf-turnstile-response";
        host.append(field);
        node.append(host);
        return "test-widget";
      },
      execute: vi.fn(),
      remove: vi.fn(),
      reset: vi.fn(),
    };
    render(<HumanCheck siteKey="fixture" onToken={onToken} onWidgetUnavailable={onUnavailable} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8_000);
    });
    expect(screen.queryByText(/couldn.t load/)).toBeNull();
    expect(onUnavailable).not.toHaveBeenCalled();
    expect(onToken).not.toHaveBeenCalled();
  });

  it("still offers a retry if the provider never mounts a widget", async () => {
    const onToken = vi.fn();
    const onUnavailable = vi.fn();
    window.turnstile = {
      render: () => "test-widget",
      execute: vi.fn(),
      remove: vi.fn(),
      reset: vi.fn(),
    };
    render(<HumanCheck siteKey="fixture" onToken={onToken} onWidgetUnavailable={onUnavailable} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8_000);
    });
    expect(screen.getByRole("button", { name: "Try the security check again" })).toBeTruthy();
    expect(onUnavailable).toHaveBeenCalledOnce();
    expect(onToken).toHaveBeenCalledWith("");
  });
});
