import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GooeyLoader } from "@/components/ui/gooey-loader";
import { isMarketingHost } from "@/lib/app-host";

// ─── Full-page loading screen ─────────────────────────────────────────────────
// Mounted once in the app root. Shows on initial page load, stays for a minimum
// beat so the animation reads, then fades away. Never traps the user: a hard
// fallback hides it even if the load event never fires.
//
// Visual: the GooeyLoader (gooey blobs travelling along a strip), in explicit
// colours for the user's own theme choice (localStorage "bw.theme"; black is
// the default until a choice exists) so it is always visible on the screen
// behind it — white goo on black, black goo on white. No text, no glow.
//
// Centering must not depend on the flex container's height alone: on mobile
// browsers with collapsing toolbars (Brave/Android) `fixed inset-0` can
// resolve against the wrong viewport and the loader ends up hugging the top
// edge, half cut off. So the overlay also carries an explicit `h-dvh`
// (exact dynamic-viewport height) and the loader wrapper has `m-auto`,
// which centers a flex item on both axes even if align-items is ignored.
// On desktop both render exactly as before — dead centre.

const MIN_VISIBLE_MS = 1500;
const FALLBACK_HIDE_MS = 6000;

function readUserTheme(): "black" | "white" {
  try {
    return window.localStorage.getItem("bw.theme") === "white" ? "white" : "black";
  } catch {
    return "black";
  }
}

export function LoadingScreen() {
  const [visible, setVisible] = useState(false);
  const [theme, setTheme] = useState<"black" | "white">("black");

  // The server sends readable content. A boot animation can start once the client runs.
  useEffect(() => {
    setTheme(readUserTheme());
  }, []);

  useEffect(() => {
    // Public pages are already readable and interactive at first paint.
    if (
      window.location.pathname === "/" ||
      isMarketingHost() ||
      document.readyState === "complete"
    ) {
      window.dispatchEvent(new CustomEvent("bw:boot-done"));
      return;
    }
    setVisible(true);
    const startedAt = Date.now();
    let finishTimer: number | undefined;
    let finished = false;

    const hide = () => {
      if (finished) return;
      finished = true;
      const remaining = Math.max(0, MIN_VISIBLE_MS - (Date.now() - startedAt));
      finishTimer = window.setTimeout(() => {
        setVisible(false);
        // Let pages coordinate entrance animations with the loader lifting.
        window.dispatchEvent(new CustomEvent("bw:boot-done"));
      }, remaining);
    };

    window.addEventListener("load", hide);
    const fallback = window.setTimeout(hide, FALLBACK_HIDE_MS);
    return () => {
      window.removeEventListener("load", hide);
      window.clearTimeout(fallback);
      window.clearTimeout(finishTimer);
    };
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className={
            theme === "white"
              ? "bw-boot-screen fixed inset-0 z-[100] flex h-dvh items-center justify-center bg-white"
              : "bw-boot-screen fixed inset-0 z-[100] flex h-dvh items-center justify-center bg-black"
          }
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          aria-hidden={!visible}
          role="img"
          aria-label="Loading"
        >
          <div className="m-auto">
            <GooeyLoader
              primaryColor={theme === "white" ? "#111111" : "#ffffff"}
              secondaryColor={theme === "white" ? "#71717a" : "#a1a1aa"}
              borderColor={theme === "white" ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.25)"}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
