import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

// ─── Living ring ─────────────────────────────────────────────────────────────
// The Black Whole ring mark, animated: it breathes through different shapes
// (flat accretion disk → puffed → near-circle → tall) while slowly spinning,
// looping forever. Ring only — no wordmark, per brand decision.

const MORPH_DURATION = 7;

const shapeKeyframes = {
  rx: [52, 58, 46, 30, 52],
  ry: [18, 34, 46, 54, 18],
};

const morphTransition = {
  duration: MORPH_DURATION,
  repeat: Infinity,
  ease: "easeInOut" as const,
};

export function RingLoader({ size = 120, className }: { size?: number; className?: string }) {
  const reduceMotion = useReducedMotion();

  return (
    <div
      className={cn("relative shrink-0 text-white", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label="Loading"
    >
      <motion.svg
        viewBox="0 0 120 120"
        className="h-full w-full"
        animate={reduceMotion ? undefined : { scale: [1, 1.06, 1] }}
        transition={morphTransition}
      >
        <defs>
          <filter id="ringloader-glow" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
        </defs>
        <motion.g
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
          animate={reduceMotion ? undefined : { rotate: [0, 360] }}
          transition={{ duration: MORPH_DURATION * 2, repeat: Infinity, ease: "linear" }}
        >
          {/* soft glow copy, follows the same morph */}
          <motion.ellipse
            cx="60"
            cy="60"
            fill="none"
            stroke="#e879f9"
            strokeWidth="11"
            opacity={0.35}
            filter="url(#ringloader-glow)"
            animate={reduceMotion ? { rx: 52, ry: 18 } : shapeKeyframes}
            transition={morphTransition}
          />
          {/* the ring itself */}
          <motion.ellipse
            cx="60"
            cy="60"
            fill="none"
            stroke="currentColor"
            strokeWidth="11"
            strokeLinecap="round"
            animate={reduceMotion ? { rx: 52, ry: 18 } : shapeKeyframes}
            transition={morphTransition}
          />
        </motion.g>
      </motion.svg>
    </div>
  );
}

// ─── Full-page loading screen ─────────────────────────────────────────────────
// Mounted once in the app root. Shows on initial page load, stays for a minimum
// beat so the animation reads, then fades away. Never traps the user: a hard
// fallback hides it even if the load event never fires.

const MIN_VISIBLE_MS = 1500;
const FALLBACK_HIDE_MS = 6000;

export function LoadingScreen() {
  const [visible, setVisible] = useState(true);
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
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-10 bg-[#06060b]"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          aria-hidden={!visible}
        >
          <RingLoader size={132} />
          {/* wordless progress shimmer */}
          <div className="h-px w-44 overflow-hidden rounded-full bg-white/10">
            <motion.div
              className="h-full w-1/2 bg-gradient-to-r from-transparent via-fuchsia-300 to-transparent"
              animate={reduceMotion ? undefined : { x: ["-110%", "220%"] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
