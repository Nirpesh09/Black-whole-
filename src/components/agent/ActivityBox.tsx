import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Check, ChevronRight, AlertTriangle, GitCommitHorizontal } from "lucide-react";
import { collectActivity, summaryLine, type Activity, type AnyPart } from "./activity";

/** RGB cycle: violet -> blue -> cyan -> emerald -> amber -> violet. */
const GLOW = "#8B5CF6";
const HUES = ["#8B5CF6", "#3B82F6", "#22D3EE", "#10B981", "#F0A63A", "#8B5CF6"];
const HUE_SECONDS = 3.5 * (HUES.length - 1);

/**
 * PHASE 1 — a pure, soft, diffuse breathing glow. No box, no text, no spinner.
 * 25% -> 60% -> 25% opacity, 1.2s per breath, 32-40px blur.
 * Colour cycles smoothly through the RGB sequence (~3.5s per transition);
 * breathing timing is unchanged, and visibility stays tied to real backend activity.
 */
export function BreathingGlow({ size = 34, hue }: { size?: number; hue?: string }) {
  const reduceMotion = useReducedMotion();
  const hueCycle = {
    background: HUES,
    transition: { duration: HUE_SECONDS / 1.5, repeat: Infinity, ease: "linear" as const },
  };
  const breathe = {
    opacity: [0.25, 0.6, 0.25],
    transition: { duration: 0.8, repeat: Infinity, ease: "easeInOut" as const },
  };
  return (
    <motion.div
      className="relative"
      style={{ width: size, height: size }}
      aria-label="Thinking"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <motion.span
        className="absolute inset-0 rounded-full"
        style={{ filter: "blur(36px)" }}
        animate={reduceMotion ? { opacity: 0.4, background: hue ?? GLOW } : { opacity: breathe.opacity, background: hue ?? hueCycle.background }}
        transition={{ opacity: breathe.transition, background: hue ? undefined : hueCycle.transition }}
      />
      <motion.span
        className="absolute inset-[22%] rounded-full"
        style={{ filter: "blur(8px)" }}
        animate={reduceMotion ? { opacity: 0.4, background: hue ?? GLOW } : { opacity: breathe.opacity, background: hue ?? hueCycle.background }}
        transition={{ opacity: breathe.transition, background: hue ? undefined : hueCycle.transition }}
      />
    </motion.div>
  );
}

function useElapsed(active: boolean) {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [active]);
  return Math.max(0, Math.round((now - start) / 1000));
}

/**
 * STEP 3/4 — ONE small activity box. While the run is live it shows the current
 * real action with a live timer and step count. Click it to open the full
 * timeline in the preview pane. When the run ends it collapses to a summary
 * plus the real checkpoint.
 */
export function ActivityBox({
  parts,
  streaming,
  onOpen,
  expanded,
  hue,
}: {
  parts: AnyPart[];
  streaming: boolean;
  onOpen: (activity: Activity) => void;
  expanded?: boolean;
  hue?: string;
}) {
  const activity = collectActivity(parts, streaming);
  const live = streaming && activity.steps.length > 0;
  const elapsed = useElapsed(live);

  if (activity.steps.length === 0) return null;

  const current =
    [...activity.steps].reverse().find((s) => s.status === "running") ??
    activity.steps[activity.steps.length - 1];
  const failed = activity.steps.some((s) => s.status === "error");

  return (
    <button
      type="button"
      onClick={() => onOpen(activity)}
      className="group w-full rounded-2xl border border-border/60 bg-card/60 px-3.5 py-3 text-left backdrop-blur transition-all hover:border-primary/50 hover:bg-card"
      style={expanded ? { borderColor: hue ?? GLOW } : undefined}
    >
      <div className="flex items-center gap-2.5">
        {live ? (
          <span className="shrink-0"><BreathingGlow size={16} hue={hue} /></span>
        ) : failed ? (
          <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
        ) : (
          <Check className="h-4 w-4 shrink-0 text-emerald-500" />
        )}

        <div className="min-w-0 flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={live ? current?.key : "summary"}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="truncate text-sm font-medium text-foreground"
            style={live ? { textShadow: `0 0 14px ${GLOW}66` } : undefined}
            >
              {live ? current?.label : summaryLine(activity)}
            </motion.p>
          </AnimatePresence>
          {live && current?.detail && (
            <p className="truncate text-xs text-muted-foreground">{current.detail}</p>
          )}
        </div>

        <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
          {activity.steps.length} step{activity.steps.length === 1 ? "" : "s"}
          {live ? ` · ${elapsed}s` : ""}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </div>

      {!live && activity.checkpoint && (
        <div className="mt-2.5 flex items-center gap-2 border-t border-border/50 pt-2.5 text-xs text-muted-foreground">
          <GitCommitHorizontal className="h-3.5 w-3.5 text-primary" />
          <span>
            Checkpoint · {new Date(activity.checkpoint.at).toLocaleTimeString()} ·{" "}
            {activity.checkpoint.files.length} file
            {activity.checkpoint.files.length === 1 ? "" : "s"}
          </span>
        </div>
      )}
    </button>
  );
}
