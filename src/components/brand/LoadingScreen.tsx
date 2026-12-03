import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BotAvatar, BOT_AVATAR_TYPES } from "./BotAvatar";
import { isMarketingHost } from "@/lib/app-host";

// ─── Full-page loading screen ─────────────────────────────────────────────────
// Mounted once in the app root. Shows on initial page load, stays for a minimum
// beat so the animation reads, then fades away. Never traps the user: a hard
// fallback hides it even if the load event never fires.
//
// Visual, per the owner's spec: ONE bot avatar at a time — the Libraries.dev
// BotAvatar, NOT the old normal-agent orb. Every time the avatar changes (it
// cycles through the bot shapes), it moves: it spins all the way round,
// jumps twice, slides left, slides right, then lands back in the centre. No
// ring, no loading strip/bar, no text, no glow. Background is black or white
// from the user's own theme choice (localStorage "bw.theme", set by
// onboarding; black is the default until a choice exists).
//
// Centering must not depend on the flex container's height alone: on mobile
// browsers with collapsing toolbars (Brave/Android) `fixed inset-0` can
// resolve against the wrong viewport and the avatar ends up hugging the top
// edge, half cut off. So the overlay also carries an explicit `h-dvh`
// (exact dynamic-viewport height) and the avatar wrapper has `m-auto`,
// which centers a flex item on both axes even if align-items is ignored.
// On desktop both render exactly as before — dead centre.

const MIN_VISIBLE_MS = 1500;
const FALLBACK_HIDE_MS = 6000;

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

export function LoadingScreen() {
  const [visible, setVisible] = useState(false);
  const [theme, setTheme] = useState<"black" | "white">("black");
  const [orbIndex, setOrbIndex] = useState(0);
  const reduceMotion = useReducedMotion();

  // The server sends readable content. A boot animation can start once the client runs.
  useEffect(() => {
    setTheme(readUserTheme());
  }, []);

  // One bot avatar at a time: step through the shapes, changing on a timer.
  useEffect(() => {
    if (!visible || reduceMotion) return;
    const id = window.setInterval(() => {
      setOrbIndex((i) => (i + 1) % ORB_STATES.length);
    }, ORB_CHANGE_MS);
    return () => window.clearInterval(id);
  }, [visible, reduceMotion]);

  useEffect(() => {
    // Public pages are already readable and interactive at first paint.
    if (isMarketingHost() || document.readyState === "complete") {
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
