// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { applyBwTheme, BW_THEME_EVENT, renderBwTheme, type BwTheme } from "../theme";

it("updates the theme once even with a mounted theme listener", () => {
  const listener = vi.fn((event: Event) => renderBwTheme((event as CustomEvent<BwTheme>).detail));
  window.addEventListener(BW_THEME_EVENT, listener);
  try {
    applyBwTheme("white");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.bwTheme).toBe("white");
    applyBwTheme("black");
    expect(listener).toHaveBeenCalledTimes(2);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  } finally {
    window.removeEventListener(BW_THEME_EVENT, listener);
    localStorage.removeItem("bw.theme");
    delete document.documentElement.dataset.bwTheme;
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "";
  }
});
