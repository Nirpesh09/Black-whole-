// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot, type Root } from "react-dom/client";
import type { ComponentType } from "react";

const state = vi.hoisted(() => ({
  auth: { user: null as { id: string } | null, loading: true },
  navigate: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  useNavigate: () => state.navigate,
  Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a>,
}));
vi.mock("@/components/home/Hero", () => ({
  Hero: () => <h1>Public home</h1>,
  BuiltWithStrip: () => null,
}));
vi.mock("@/components/home/LiveStudio", () => ({ LiveStudio: () => null }));
vi.mock("@/components/home/CafeBuilder", () => ({ CafeBuilder: () => null }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => state.auth }));
vi.mock("@/lib/app-host", () => ({ APP_HOST: "app.blackwhole.online", isAppHost: () => false }));
vi.mock("@/lib/diag-flag", () => ({ diagCarryValue: () => false }));

import { sessionPaintScript } from "@/lib/session-host";
import { Route } from "../../routes/index";
const Home = (Route.options as { component: ComponentType }).component;
const display = (id: string) => getComputedStyle(document.getElementById(id)!).display;
let root: Root | undefined;
let host: HTMLDivElement | undefined;

beforeEach(() => {
  state.auth = { user: null, loading: true };
  state.navigate.mockClear();
  delete document.documentElement.dataset.bwRestoring;
});
afterEach(() => {
  if (root) act(() => root?.unmount());
  root = undefined;
  host?.remove();
  host = undefined;
  cleanup();
  delete document.documentElement.dataset.bwRestoring;
});

describe("returning workspace entry", () => {
  it("keeps the public page visible and does not navigate without a returning session hint", () => {
    state.auth = { user: null, loading: false };
    render(<Home />);
    expect(display("bw-returning-splash")).toBe("none");
    expect(display("main-content")).not.toBe("none");
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it("server markup hydrates with the prepaint hint, shows the actual B mark, and hides home", async () => {
    const html = renderToString(<Home />);
    expect(html).toContain('src="/brand-icon.svg"');
    expect(html).toContain("prefers-reduced-motion:no-preference");
    expect(html).toContain("bw-workspace-breathe");
    host = document.createElement("div");
    host.innerHTML = html;
    document.body.appendChild(host);
    // Exercise the same pre-paint script the server injects on a real reload.
    localStorage.setItem("sb-fixture-auth-token", "fixture");
    try {
      const scheduleReset = vi.fn();
      new Function("setTimeout", sessionPaintScript)(scheduleReset);
      expect(scheduleReset).toHaveBeenCalledOnce();
      expect(document.documentElement.dataset.bwRestoring).toBe("1");
    } finally {
      localStorage.removeItem("sb-fixture-auth-token");
    }
    expect(display("bw-returning-splash")).toBe("flex");
    expect(display("main-content")).toBe("none");
    const errors: unknown[] = [];
    await act(async () => {
      root = hydrateRoot(host!, <Home />, { onRecoverableError: (error) => errors.push(error) });
    });
    expect(errors).toEqual([]);
    expect(display("main-content")).toBe("none");
    expect(host.querySelector("#bw-returning-splash span")?.className).toBe("sr-only");
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it("keeps home hidden once auth confirms the user even if the old hint expires during navigation", () => {
    document.documentElement.dataset.bwRestoring = "1";
    const { rerender } = render(<Home />);
    expect(display("main-content")).toBe("none");
    state.auth = { user: { id: "mock-user" }, loading: false };
    rerender(<Home />);
    expect(state.navigate).toHaveBeenCalledWith({
      to: "/dashboard",
      replace: true,
      search: { diag: false },
    });
    delete document.documentElement.dataset.bwRestoring;
    expect(display("bw-returning-splash")).toBe("flex");
    expect(display("main-content")).toBe("none");
  });

  it("clears stale hint and restores public content when session restoration settles signed out", () => {
    document.documentElement.dataset.bwRestoring = "1";
    const { rerender } = render(<Home />);
    expect(display("main-content")).toBe("none");
    state.auth = { user: null, loading: false };
    rerender(<Home />);
    expect(document.documentElement.dataset.bwRestoring).toBeUndefined();
    expect(display("bw-returning-splash")).toBe("none");
    expect(display("main-content")).not.toBe("none");
    expect(state.navigate).not.toHaveBeenCalled();
  });
});
