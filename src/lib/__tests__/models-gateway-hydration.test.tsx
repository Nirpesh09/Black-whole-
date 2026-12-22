// @vitest-environment jsdom
import React, { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  Link: ({ to, children, ...props }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

import { Route } from "../../routes/docs.models-gateway";

describe("Models Gateway public docs hydration", () => {
  it("keeps inline code inside paragraphs and hydrates server markup", async () => {
    const Page = Route.options.component!;
    const container = document.createElement("div");
    container.innerHTML = renderToString(<Page />);
    document.body.append(container);
    expect(container.querySelector("p code")?.textContent).toBe("anthropic/claude-opus-4-5");
    expect(container.querySelectorAll("pre")).toHaveLength(0);
    const onRecoverableError = vi.fn();
    const reactGlobals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const previous = reactGlobals.IS_REACT_ACT_ENVIRONMENT;
    reactGlobals.IS_REACT_ACT_ENVIRONMENT = true;
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, <Page />, { onRecoverableError });
      });
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(container.querySelector("h1")?.textContent).toBe("Models Gateway");
      expect(container.querySelector("a[href='/models/dashboard']")).not.toBeNull();
    } finally {
      if (root) await act(async () => root!.unmount());
      reactGlobals.IS_REACT_ACT_ENVIRONMENT = previous;
      container.remove();
    }
  });
});
