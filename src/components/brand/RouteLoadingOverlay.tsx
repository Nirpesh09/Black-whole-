import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useRouterState } from "@tanstack/react-router";
import { GooeyLoader } from "@/components/ui/gooey-loader";

// ─── Route-change loading screen ────────────────────────────────────────────
// Mounted once in the app root. Shows while a route change is in flight — the
// dashboard redirect after sign-in, opening a project workspace, any slow
// navigation — and hides the moment the new route is ready, so the user never
// sees a half-built page, a home-page flash, or an empty workspace shell.
//
// Visual: the GooeyLoader (gooey blobs travelling along a strip), in explicit
// colours for the user's own theme choice (localStorage "bw.theme"; black is
// the default until a choice exists) so it is always visible on the screen
// behind it — white goo on black, black goo on white. No text.
//
// Centering must not depend on the flex container's height alone: on mobile
// browsers with collapsing toolbars (Brave/Android) `fixed inset-0` can
// resolve against the wrong viewport and the loader ends up hugging the top
// edge, half cut off. So the overlay also carries an explicit `h-dvh`
// (exact dynamic-viewport height) and the loader wrapper has `m-auto`,
// which centers a flex item on both axes even if align-items is ignored.
// On desktop both render exactly as before — dead centre.
//
// Two guards keep it honest:
// - It only appears when the new page is actually slow (>250ms), so instant
//   navigations never flash it.
// - It never traps the user: if a navigation hangs, it lifts after 15s and
//   the page underneath (the previous route) is usable again.

// How long a navigation must take before the overlay appears.
const SHOW_AFTER_MS = 250;
// Hard ceiling: never sit on top of the app longer than this.
const HIDE_AFTER_MS = 15000;

function readUserTheme(): "black" | "white" {
  try {
    return window.localStorage.getItem("bw.theme") === "white" ? "white" : "black";
  } catch {
    return "black";
  }
}

export function RouteLoadingOverlay({ forceVisible = false }: { forceVisible?: boolean }) {
  // Pending while a navigation's beforeLoad/loaders are resolving; isLoading
  // while the very first route is still hydrating.
  const navigating = useRouterState({
    select: (s) => s.status === "pending" || s.isLoading,
  });
  const active = forceVisible || navigating;
  const [visible, setVisible] = useState(false);
  const [theme] = useState<"black" | "white">(readUserTheme);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }
    // Forced (e.g. waiting on the auth check before the home page may render)
    // shows at once — there is no page underneath yet, so no flash to avoid.
    if (forceVisible) {
      setVisible(true);
      return;
    }
    const show = window.setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    const cap = window.setTimeout(() => setVisible(false), HIDE_AFTER_MS);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(cap);
    };
  }, [active, forceVisible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className={
            theme === "white"
              ? "fixed inset-0 z-[90] flex h-dvh items-center justify-center bg-white"
              : "fixed inset-0 z-[90] flex h-dvh items-center justify-center bg-black"
          }
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          aria-hidden={!visible}
          role="img"
          aria-label="Loading"
        >
          <div className="m-auto">
            <GooeyLoader
              primaryColor={theme === "white" ? "#111111" : "#ffffff"}
              secondaryColor={theme === "white" ? "#71717a" : "#a1a1aa"}
              borderColor={
                theme === "white" ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.25)"
              }
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
