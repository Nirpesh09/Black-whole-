import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRouterState } from "@tanstack/react-router";
import { BotAvatar, BOT_AVATAR_TYPES } from "./BotAvatar";

// ─── Route-change loading screen ────────────────────────────────────────────
// Mounted once in the app root. Shows while a route change is in flight — the
// dashboard redirect after sign-in, opening a project workspace, any slow
// navigation — and hides the moment the new route is ready, so the user never
// sees a half-built page, a home-page flash, or an empty workspace shell.
//
// Same visuals as the boot screen, per the owner's spec: ONE bot avatar at a
// time, cycling through the bot shapes, each change replaying the move (spin,
// two jumps, slide left, slide right, back to centre). No ring, no loading
// strip/bar, no text. Background is black or white from the user's own theme
// choice (localStorage "bw.theme"; black is the default until a choice exists).
//
// Centering must not depend on the flex container's height alone: on mobile
// browsers with collapsing toolbars (Brave/Android) `fixed inset-0` can
// resolve against the wrong viewport and the avatar ends up hugging the top
// edge, half cut off. So the overlay also carries an explicit `h-dvh`
// (exact dynamic-viewport height) and the avatar wrapper has `m-auto`,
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

// The bot avatar shapes, shown ONE at a time, changing in turn.
const ORB_STATES = BOT_AVATAR_TYPES;
// How long each single avatar stays before it changes (and moves) to the next.
const ORB_CHANGE_MS = 800;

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
  const [theme, setTheme] = useState<"black" | "white">(readUserTheme);
  const [orbIndex, setOrbIndex] = useState(0);
  const reduceMotion = useReducedMotion();

  // One bot avatar at a time: step through the shapes, changing on a timer.
  useEffect(() => {
    if (reduceMotion || !visible) return;
    const id = window.setInterval(() => {
      setOrbIndex((i) => (i + 1) % ORB_STATES.length);
    }, ORB_CHANGE_MS);
    return () => window.clearInterval(id);
  }, [reduceMotion, visible]);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }
    setTheme(readUserTheme());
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
          transition={{ duration: reduceMotion ? 0 : 0.12, ease: "easeOut" }}
          aria-hidden={!visible}
          role="img"
          aria-label="Loading"
        >
          {/* key={orbIndex} remounts the wrapper on every change, so the
              whole move — spin, jumps, slide left, slide right, centre —
              replays from the start each time the orb changes. */}
          <motion.div
            key={orbIndex}
            className="m-auto"
            initial={reduceMotion ? false : { rotate: 0, y: 0, x: 0 }}
            animate={
              reduceMotion
                ? undefined
                : {
                    rotate: [0, 360],
                    y: [0, -20, 0, -12, 0],
                    x: [0, -30, 30, 0],
                  }
            }
            transition={{ duration: 0.8, ease: "easeInOut" }}
          >
            <BotAvatar type={ORB_STATES[orbIndex]} state="working" size={64} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
