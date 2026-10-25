/**
 * ThinkingIndicator — a pixel-by-pixel reproduction of tesana.com's
 * "Thinking…" animation (extracted from their live plan chat, Oct 14
 * 2026: PlanChatPage bundle + CSS bundle).
 *
 * Their exact recipe:
 *  - a 3x3 grid of 9 round dots (3px cells, 1px gap, bg = foreground)
 *  - each dot pulses opacity .12 -> 1 -> .12 over an 806ms cycle
 *  - dots are staggered diagonally: delay = (col + |row-1|) * 117ms,
 *    producing a sweep from the middle row outward
 *  - next to it, "Thinking…" text sweeps a 2s gradient shimmer
 *    (muted -> bright -> muted) via background-clip: text
 *  - gap between grid and text: 2.5 (10px); container inline-flex
 *  - reduced motion: dots static at 0.5 opacity, shimmer off
 *
 * The "idle" state (their ActivityGrid idle variant) is included too:
 * 3.38s cycle, 390ms step, opacity .06 -> .42.
 */

import { useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/** Diagonal stagger delays, straight from their bundle. */
const CELL_DELAYS = Array.from({ length: 9 }, (_, s) => {
  const row = Math.floor(s / 3);
  return (s % 3) + Math.abs(row - 1);
});

const VARIANTS = {
  working: { keyframes: "bw-activity-cell-working", cycleMs: 806, stepMs: 117 },
  idle: { keyframes: "bw-activity-cell-idle", cycleMs: 3380, stepMs: 390 },
} as const;

export function ActivityGrid({
  state = "working",
  size = "sm",
  className,
}: {
  state?: keyof typeof VARIANTS;
  size?: "sm" | "lg";
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const v = VARIANTS[state];
  const cell = size === "lg" ? "h-4 w-4" : "h-[3px] w-[3px]";
  const gap = size === "lg" ? "gap-2" : "gap-[1px]";

  return (
    <span
      aria-hidden
      className={cn("grid w-fit shrink-0 grid-cols-3", gap, className)}
    >
      {CELL_DELAYS.map((delay, i) => (
        <span
          key={i}
          className={cn("rounded-full bg-foreground", cell)}
          style={
            reduceMotion
              ? { opacity: state === "working" ? 0.5 : 0.2 }
              : {
                  animation: `${v.keyframes} ${v.cycleMs}ms ease-in-out ${delay * v.stepMs}ms infinite both`,
                }
          }
        />
      ))}
    </span>
  );
}

export function ThinkingIndicator({
  text = "Thinking…",
  className,
}: {
  text?: string;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <ActivityGrid state="working" />
      <span className="bw-text-shimmer text-[13px] font-medium">{text}</span>
    </span>
  );
}
