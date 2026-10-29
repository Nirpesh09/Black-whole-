import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AgentOrb } from "@/components/ui/ThinkingOrb";

// ─── Full-page loading screen ─────────────────────────────────────────────────
// Mounted once in the app root. Shows on initial page load, stays for a minimum
// beat so the animation reads, then fades away. Never traps the user: a hard
// fallback hides it even if the load event never fires.
//
// Visual, per the owner's spec: the small normal-agent orbs ONLY, flipping in
// sequence — no ring, no loading strip/bar, no text, no glow. Background is
// black or white from the user's own theme choice (localStorage "bw.theme",
// set by onboarding; black is the default until a choice exists).

const MIN_VISIBLE_MS = 1500;
const FALLBACK_HIDE_MS = 6000;

// The four normal-agent orb states, small, flipping one after another.
const ORB_STATES = ["working", "searching", "solving", "shaping"] as const;

function readUserTheme(): "black" | "white" {
  try {
    return window.localStorage.getItem("bw.theme") === "white" ? "white" : "black";
  } catch {
    return "black";
  }
}

export function LoadingScreen() {
  const [visible, setVisible] = useState(true);
  const [theme] = useState<"black" | "white">(readUserTheme);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const startedAt = Date.now();
    let finished = false;

    const hide = () => {
      if (finished) return;
      finished = true;
      const remaining = Math.max(0, MIN_VISIBLE_MS - (Date.now() - startedAt));
      window.setTimeout(() => {
        setVisible(false);
        // Let pages coordinate entrance animations with the loader lifting.
        window.dispatchEvent(new CustomEvent("bw:boot-done"));
      }, remaining);
    };

    if (document.readyState === "complete") {
      hide();
      return;
    }
    window.addEventListener("load", hide);
    const fallback = window.setTimeout(hide, FALLBACK_HIDE_MS);
    return () => {
      window.removeEventListener("load", hide);
      window.clearTimeout(fallback);
    };
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className={
            theme === "white"
              ? "fixed inset-0 z-[100] flex items-center justify-center bg-white"
              : "fixed inset-0 z-[100] flex items-center justify-center bg-black"
          }
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          aria-hidden={!visible}
          role="img"
          aria-label="Loading"
        >
          <div className="flex items-center gap-4">
            {ORB_STATES.map((state, i) => (
              <motion.div
                key={state}
                animate={reduceMotion ? undefined : { rotateY: [0, 180, 360] }}
                transition={{
                  duration: 1.4,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: i * 0.18,
                }}
                style={{ transformStyle: "preserve-3d" }}
              >
                <AgentOrb state={state} size={32} />
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
