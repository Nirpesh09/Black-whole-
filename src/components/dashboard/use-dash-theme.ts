import { useCallback, useEffect, useState } from "react";

export type DashTheme = "dark" | "light";
const KEY = "warp_dash_theme";

/**
 * Dashboard-only colour mode. The actual palette lives in CSS variables on
 * `.dash-root` (see styles.css), so flipping this attribute re-themes every
 * panel instantly without re-rendering the tree through context.
 */
export function useDashTheme() {
  const [theme, setTheme] = useState<DashTheme>("dark");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === "light" || saved === "dark") {
        setTheme(saved);
        return;
      }
      if (window.matchMedia?.("(prefers-color-scheme: light)").matches) setTheme("light");
    } catch {
      /* storage blocked — stay on the default */
    }
  }, []);

  const toggle = useCallback(() => {
    setTheme((current) => {
      const next: DashTheme = current === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  return { theme, toggle };
}
