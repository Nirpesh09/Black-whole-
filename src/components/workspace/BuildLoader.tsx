// ---------------------------------------------------------------------------
// BuildLoader — the preview loading screen while the agent builds.
//
// An original premium monochrome composition (built to the quality bar of
// Base44's builder loader, observed live Oct 2026; no proprietary code):
//
//   • the product mark framed by four breathing corner brackets, wrapped
//     in a slow orbiting ring
//   • the 3x3 activity grid pulsing beneath it
//   • a live status line with a soft caret blink
//   • a thin gradient shimmer bar sweeping edge to edge
//   • rotating hint lines cycling every few seconds
//
// Reduced motion: orbit, pulse and shimmer go static.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ActivityGrid } from "@/components/agent/ThinkingIndicator";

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

  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
      {/* Mark framed by breathing corner brackets + a slow orbiting ring */}
      <div className="relative mb-7 flex h-24 w-24 items-center justify-center">
        {/* Orbiting ring */}
        <span
          aria-hidden
          className="absolute inset-0 rounded-full"
          style={{
            background:
              "conic-gradient(from 0deg, transparent 0deg, transparent 300deg, currentColor 355deg, currentColor 360deg)",
            WebkitMask:
              "radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1.2px))",
            mask: "radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1.2px))",
            opacity: 0.3,
            animation: reduceMotion ? undefined : "agent-orbit-spin 2.6s linear infinite",
            color: "inherit",
          }}
        />
        {CORNER_POS.map((pos, i) => (
          <motion.span
            key={pos}
            className={`absolute h-2 w-2 rounded-[3px] ${pos}`}
            style={{ background: "currentColor", opacity: 0.85 }}
            animate={reduceMotion ? undefined : { opacity: [0.3, 1, 0.3], scale: [0.85, 1.08, 0.85] }}
            transition={{
              duration: 1.6,
              repeat: Infinity,
              ease: "easeInOut",
              delay: i * 0.25,
            }}
          />
        ))}
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-foreground/[0.06] text-2xl ring-1 ring-foreground/10">
          {mark ?? "✦"}
        </div>
      </div>

      {/* Live status line with a soft caret */}
      <h2 className="text-base font-semibold text-zinc-100 sm:text-lg">
        {title}
        <span className="agent-caret ml-1 align-[-2px]" aria-hidden />
      </h2>

      {/* Activity grid pulse */}
      <div className="mt-5">
        <ActivityGrid state="working" size="lg" />
      </div>

      {/* Thin gradient shimmer bar sweeping edge to edge */}
      <div className="relative mt-7 h-px w-64 overflow-visible rounded-full bg-zinc-400/25">
        <motion.div
          className="h-full w-1/2 rounded-full"
          style={{ background: "linear-gradient(90deg, transparent, currentColor, transparent)" }}
          animate={reduceMotion ? undefined : { x: ["-100%", "200%"] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          className="h-full w-1/2 rounded-full"
          style={{ background: "linear-gradient(90deg, transparent, currentColor, transparent)", opacity: 0.45 }}
          animate={reduceMotion ? undefined : { x: ["-160%", "260%"] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: 0.35 }}
        />
      </div>

      {/* Rotating hints */}
      <div className="mt-6 h-5">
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
