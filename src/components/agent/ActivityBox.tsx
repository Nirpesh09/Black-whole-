import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ChevronRight, AlertTriangle, GitCommitHorizontal } from "lucide-react";
import { collectActivity, summaryLine, type Activity, type AnyPart } from "./activity";

const GLOW = "#6366F1";

/**
 * STEP 1 — a pure, smooth breathing glow. No box, no text, no spinner.
 * Shown from the moment a message is sent until the first REAL event arrives.
 */
export function BreathingGlow({ size = 34 }: { size?: number }) {
  return (
    <div className="relative" style={{ width: size, height: size }} aria-label="Thinking">
      {[0, 0.6, 1.2].map((delay) => (
        <motion.span
          key={delay}
          className="absolute inset-0 rounded-full"
          style={{ background: `radial-gradient(circle, ${GLOW}55 0%, transparent 70%)` }}
          animate={{ scale: [0.7, 1.6, 0.7], opacity: [0.55, 0, 0.55] }}
          transition={{ duration: 2.6, repeat: Infinity, delay, ease: "easeInOut" }}
        />
      ))}
      <motion.span
        className="absolute inset-[28%] rounded-full"
        style={{ background: GLOW, boxShadow: `0 0 18px ${GLOW}` }}
        animate={{ scale: [0.85, 1.15, 0.85], opacity: [0.75, 1, 0.75] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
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
}: {
  parts: AnyPart[];
  streaming: boolean;
  onOpen: (activity: Activity) => void;
  expanded?: boolean;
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
      style={expanded ? { borderColor: GLOW } : undefined}
    >
      <div className="flex items-center gap-2.5">
        {live ? (
          <span className="shrink-0"><BreathingGlow size={16} /></span>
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
