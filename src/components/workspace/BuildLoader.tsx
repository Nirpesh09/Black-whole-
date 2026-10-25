// ---------------------------------------------------------------------------
// BuildLoader — the Base44-style preview loading screen (original
// implementation from an Oct 2026 audit of a live Base44 build):
//
//   • the product mark framed by four pulsing accent corner markers
//   • the 3x3 activity grid pulsing beneath it
//   • a live status line ("Building your game...") with breathing dots
//   • a thin gradient shimmer bar sweeping orange → transparent
//   • rotating hint lines cycling every few seconds underneath
//
// Reduced motion: corner pulse and shimmer bar go static; the grid already
// respects the user's reduced-motion setting.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ActivityGrid } from "@/components/agent/ThinkingIndicator";

const ACCENT = "#F97316";

const CORNER_POS = [
  "-top-1.5 -left-1.5",
  "-top-1.5 -right-1.5",
  "-bottom-1.5 -left-1.5",
  "-bottom-1.5 -right-1.5",
];

function useRotating<T>(items: T[], ms: number): T {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (items.length <= 1) return;
    const t = setInterval(() => setI((v) => (v + 1) % items.length), ms);
    return () => clearInterval(t);
  }, [items.length, ms]);
  return items[i] ?? items[0];
}

export function BuildLoader({
  title,
  hints = [],
  mark,
}: {
  /** The live status line, e.g. "Building your game" */
  title: string;
  /** Rotating one-liners cycling under the shimmer bar. */
  hints?: string[];
  /** Optional custom mark (icon) framed by the corner markers. */
  mark?: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const hint = useRotating(hints, 4200);
  const [dots, setDots] = useState(1);
  useEffect(() => {
    if (reduceMotion) return;
    const t = setInterval(() => setDots((d) => (d % 3) + 1), 500);
    return () => clearInterval(t);
  }, [reduceMotion]);

  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
      {/* Mark framed by four pulsing corner markers */}
      <div className="relative mb-6 flex h-16 w-16 items-center justify-center">
        {CORNER_POS.map((pos, i) => (
          <motion.span
            key={pos}
            className={`absolute h-2 w-2 rounded-[3px] ${pos}`}
            style={{ background: ACCENT }}
            animate={reduceMotion ? undefined : { opacity: [0.35, 1, 0.35], scale: [0.85, 1.1, 0.85] }}
            transition={{
              duration: 1.6,
              repeat: Infinity,
              ease: "easeInOut",
              delay: i * 0.25,
            }}
          />
        ))}
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/5 text-2xl">
          {mark ?? "✦"}
        </div>
      </div>

      {/* Live status line with breathing dots */}
      <h2 className="text-base font-semibold text-zinc-100 sm:text-lg">
        {title}
        <span className="inline-block w-6 text-left tabular-nums">
          {".".repeat(dots)}
        </span>
      </h2>

      {/* Activity grid pulse */}
      <div className="mt-4">
        <ActivityGrid state="working" size="lg" />
      </div>

      {/* Thin gradient shimmer bar sweeping orange → transparent */}
      <div className="mt-6 h-px w-56 overflow-hidden rounded-full bg-white/10">
        <motion.div
          className="h-full w-1/2 rounded-full"
          style={{ background: `linear-gradient(90deg, transparent, ${ACCENT}, transparent)` }}
          animate={reduceMotion ? undefined : { x: ["-100%", "200%"] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>

      {/* Rotating hints */}
      <div className="mt-5 h-5">
        <AnimatePresence mode="wait">
          <motion.p
            key={hint}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.3 }}
            className="max-w-sm text-xs text-zinc-500 sm:text-[13px]"
          >
            {hint}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}
