import { useCallback, useEffect, useState } from "react";

export type SaTheme = "black" | "white";

const KEY = "sa.theme";

/**
 * Superagent black/white theme — the user's own choice, persisted.
 * "black" is the default; "white" flips the whole /agent surface.
 * Applied as data-sa-theme on <html> so CSS can override the dark
 * hardcoded surfaces; components can also read `theme` directly.
 */
export function useSaTheme() {
  const [theme, setTheme] = useState<SaTheme>(() => {
    try {
      return window.localStorage.getItem(KEY) === "white" ? "white" : "black";
    } catch {
      return "black";
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, theme);
    } catch {
      /* private mode */
    }
    document.documentElement.dataset.saTheme = theme;
  }, [theme]);

  // Another tab/window changed it — stay in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setTheme(e.newValue === "white" ? "white" : "black");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggle = useCallback(
    () => setTheme((t) => (t === "black" ? "white" : "black")),
    [],
  );

  return { theme, toggle };
}
