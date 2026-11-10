// Black Whole app-wide theme (black / white). Monochrome only.
// Stored in localStorage under BW_THEME_KEY ("black" | "white", default
// "black"). Applied via `data-bw-theme` on <html> + the `.dark` class
// (Tailwind v4 `@custom-variant dark` in styles.css) + color-scheme.
// This is SEPARATE from the superagent's own theme (/agent, `sa.theme`
// via `data-sa-theme`): this theme must never be applied on /agent paths.

export type BwTheme = "black" | "white";

export const BW_THEME_KEY = "bw.theme";
export const BW_THEME_EVENT = "bw:theme";

export function getBwTheme(): BwTheme {
  try {
    if (typeof window === "undefined") return "black";
    return window.localStorage.getItem(BW_THEME_KEY) === "white" ? "white" : "black";
  } catch {
    return "black";
  }
}

export function applyBwTheme(theme: BwTheme): void {
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    window.localStorage.setItem(BW_THEME_KEY, theme);
    const root = document.documentElement;
    root.dataset.bwTheme = theme;
    root.classList.toggle("dark", theme === "black");
    root.style.colorScheme = theme === "black" ? "dark" : "light";
    window.dispatchEvent(new CustomEvent(BW_THEME_EVENT, { detail: theme }));
  } catch {
    // Theme is cosmetic; never throw (SSR / restricted storage).
  }
}
