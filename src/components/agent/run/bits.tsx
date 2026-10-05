// ---------------------------------------------------------------------------
// Small shared pieces of the run experience: dots, badges, chips, bars.
// Every piece is solid and readable on the light workspace.
// ---------------------------------------------------------------------------

import { AgentOrb } from "@/components/agent/ThinkingOrb";
import { motion } from "framer-motion";
import { Check, AlertTriangle } from "lucide-react";
import { VERB, type VerbKind } from "./tokens";

/** Pulsing status dot. The glow is a shadow, not the text. */
export function LiveDot({
  color = "#4F46E5",
  className = "",
  size = 7,
}: {
  color?: string;
  className?: string;
  size?: number;
}) {
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center ${className}`}
      style={{ width: size, height: size }}
    >
      <motion.span
        className="absolute rounded-full"
        style={{ backgroundColor: color, inset: 0 }}
        animate={{ scale: [1, 1.35, 1], opacity: [0.9, 0.45, 0.9] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.span
        className="absolute rounded-full"
        style={{ backgroundColor: color, opacity: 0.25 }}
        animate={{ scale: [1, 2.1, 1], opacity: [0.35, 0, 0.35] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
      />
    </span>
  );
}

/** Icon chip for a step row. Solid tint + crisp icon. */
export function StepChip({
  status,
  accent = "#4F46E5",
}: {
  status: "running" | "done" | "error";
  accent?: string;
}) {
  const ring = status === "running" ? "run-chip-breathe" : "";
  const cls =
    status === "error"
      ? "border-red-200 bg-red-50 text-red-600"
      : status === "done"
        ? "border-slate-200 bg-slate-100 text-slate-600"
        : "";
  return (
    <span
      className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[10px] ${ring} ${cls}`}
      style={
        status === "running"
          ? { borderColor: `${accent}33`, backgroundColor: `${accent}14`, color: accent }
          : undefined
      }
    >
      {status === "running" ? (
        <AgentOrb state="working" />
      ) : status === "error" ? (
        <AlertTriangle className="h-3 w-3" />
      ) : (
        <Check className="h-3 w-3" />
      )}
    </span>
  );
}

/** Base44-style verb badge. Live while working, past tense when done. */
export function VerbBadge({ kind, done }: { kind: VerbKind; done: boolean }) {
  const v = VERB[kind];
  return (
    <span
      className={`inline-flex h-[18px] shrink-0 items-center rounded-[5px] border px-1.5 text-[10px] font-semibold tracking-wide ${
        done ? v.chip : "border-violet-200 bg-violet-50 text-violet-700"
      }`}
    >
      {done ? v.done : `${v.live}`}
    </span>
  );
}

/** Thin animated progress rail. */
export function ProgressRail({
  value,
  indeterminate,
}: {
  value?: number;
  indeterminate?: boolean;
}) {
  if (indeterminate) {
    return (
      <div className="h-[3px] w-full overflow-hidden rounded-full bg-slate-100">
        <motion.div
          className="h-full w-1/3 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-500"
          animate={{ x: ["-40%", "340%"] }}
          transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>
    );
  }
  return (
    <div className="h-[3px] w-full overflow-hidden rounded-full bg-slate-100">
      <motion.div
        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
        initial={{ width: 0 }}
        animate={{ width: `${Math.min(100, Math.max(0, value ?? 0))}%` }}
        transition={{ type: "spring", stiffness: 120, damping: 20 }}
      />
    </div>
  );
}

/** Duration text, tabular, right aligned. */
export function Duration({ seconds }: { seconds?: number }) {
  if (!seconds || seconds <= 0) return null;
  return <span className="shrink-0 text-[10px] tabular-nums text-slate-400">{seconds}s</span>;
}

/** Animated trailing dots for live sentences: "Building index.html…" */
export function Ellipsis() {
  return <span className="agent-ellipsis" aria-hidden />;
}
