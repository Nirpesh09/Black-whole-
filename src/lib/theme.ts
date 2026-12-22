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

/** Render without publishing. Storage and route listeners only call this half. */
export function renderBwTheme(theme: BwTheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (window.location.pathname.startsWith("/agent")) {
    delete root.dataset.bwTheme;
    root.classList.remove("dark");
    root.style.removeProperty("color-scheme");
    return;
  }
  root.dataset.bwTheme = theme;
  root.classList.toggle("dark", theme === "black");
  root.style.colorScheme = theme === "black" ? "dark" : "light";
}

export function applyBwTheme(theme: BwTheme): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BW_THEME_KEY, theme);
  } catch {
    // The current tab can still update when storage is unavailable.
  }
  renderBwTheme(theme);
  window.dispatchEvent(new CustomEvent(BW_THEME_EVENT, { detail: theme }));
}
