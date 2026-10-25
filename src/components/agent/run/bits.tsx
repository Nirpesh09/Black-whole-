// ---------------------------------------------------------------------------
// Small shared pieces of the run experience: dots, badges, chips, bars.
// Every piece is solid and readable on the light workspace.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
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

/**
 * ArcSpinner — the agent's own spinner.
 *
 * A single drawn arc that rotates on a spring-less linear loop with a
 * breathing stroke length. Deliberately NOT a stock icon font glyph: the
 * stock spinner is the loudest "cheap" tell in an agent UI.
 */
export function ArcSpinner({ color = "#4F46E5", size = 13 }: { color?: string; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className="agent-arc-spinner shrink-0"
      aria-hidden="true"
      fill="none"
    >
      <circle cx="12" cy="12" r="8.5" stroke={color} strokeOpacity="0.16" strokeWidth="2.4" />
      <path
        d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        className="agent-arc-spinner-head"
      />
    </svg>
  );
}

/** Three-dot wave — the thinking pulse. Staggered, never a static "…". */
export function DotWave({
  color = "#4F46E5",
  size = 3,
  active = true,
}: {
  color?: string;
  size?: number;
  /** When false the dots rest instead of looping forever. */
  active?: boolean;
}) {
  return (
    <span className="agent-dot-wave inline-flex items-center gap-[3px]" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="agent-dot-wave-dot"
          style={{
            width: size,
            height: size,
            backgroundColor: color,
            animationDelay: `${i * 140}ms`,
            animationPlayState: active ? "running" : "paused",
            opacity: active ? undefined : 0.35,
          }}
        />
      ))}
    </span>
  );
}

/**
 * DotGrid — the 3x3 thinking grid. A light wave crosses the cells while the
 * model warms up, then the cells rest. This is the indicator Base44 shows in
 * place of a plain "Thinking…" label.
 */
export function DotGrid({ active = true, color }: { active?: boolean; color?: string }) {
  return (
    <span
      className="agent-dot-grid shrink-0"
      data-active={active}
      style={color ? { color } : undefined}
      aria-hidden="true"
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} />
      ))}
    </span>
  );
}

/**
 * MorphCheck — the spinner-to-check as one drawn gesture.
 *
 * A ring retracts while a check path draws itself on the same SVG, so the
 * node reads as morphing rather than swapping two icons.
 */
export function MorphCheck({ color = "#059669", size = 14 }: { color?: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke={color}
        strokeOpacity="0.22"
        strokeWidth="2.2"
      />
      <path
        className="agent-morph-check"
        d="M7.6 12.4l3 3 5.8-6.4"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * LiveDuration — a genuinely ticking per-step timer.
 *
 * The old Duration returned null at 0s, so a running step showed no clock at
 * all. This one counts up from the moment the step started, in tabular
 * digits so the row never jitters.
 */
export function LiveDuration({
  startedAt,
  running,
  seconds,
}: {
  startedAt?: number;
  running?: boolean;
  seconds?: number;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running || !startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running, startedAt]);

  const secs = running && startedAt ? (now - startedAt) / 1000 : (seconds ?? 0);
  if (!secs || secs < 0.4) return null;
  return (
    <span
      className="shrink-0 text-[10px] tabular-nums text-slate-400"
      title={running ? "Running for" : "Took"}
    >
      {secs < 60 ? `${secs.toFixed(secs < 10 ? 1 : 0)}s` : `${Math.round(secs / 60)}m ${Math.round(secs % 60)}s`}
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
        <ArcSpinner color={accent} size={13} />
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
        done ? v.chip : "border-zinc-300 bg-zinc-100 text-zinc-700"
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
          className="h-full w-1/3 rounded-full bg-zinc-500"
          animate={{ x: ["-40%", "340%"] }}
          transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>
    );
  }
  return (
    <div className="h-[3px] w-full overflow-hidden rounded-full bg-slate-100">
      <motion.div
        className="h-full rounded-full bg-zinc-500"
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
export function Ellipsis({ color }: { color?: string }) {
  return (
    <span className="agent-ellipsis" aria-hidden>
      <DotWave color={color} />
    </span>
  );
}
