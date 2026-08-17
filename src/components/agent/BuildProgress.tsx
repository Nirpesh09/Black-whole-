import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import { FileCode2, Sparkle } from "lucide-react";
import type { Activity } from "./activity";

/**
 * BuildProgress — the "alive" build banner for the Normal Agent.
 *
 * Purely presentational: every word and file chip comes from REAL streamed
 * steps. It only adds motion (aurora sweep, travelling progress bar, orbiting
 * ring) so a running build never looks frozen.
 */

function Orb() {
  return (
    <span className="relative grid h-9 w-9 shrink-0 place-items-center">
      <motion.span
        className="absolute inset-0 rounded-full bg-primary/25 blur-[6px]"
        animate={{ scale: [0.85, 1.15, 0.85], opacity: [0.35, 0.8, 0.35] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.span
        className="absolute inset-0 rounded-full border-2 border-primary/50 border-t-transparent"
        animate={{ rotate: 360 }}
        transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
      />
      <Sparkle className="relative h-4 w-4 text-primary" />
    </span>
  );
}

export function BuildProgress({
  activity,
  fallbackLabel = "Thinking",
}: {
  activity: Activity;
  fallbackLabel?: string;
}) {
  const active = [...activity.steps].reverse().find((s) => s.status === "running");
  const done = activity.steps.filter((s) => s.status === "done").length;
  const total = Math.max(activity.steps.length, 1);
  const label = active?.label ?? fallbackLabel;

  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="relative overflow-hidden rounded-2xl border border-border/60 bg-card/95 p-3 shadow-[0_10px_40px_-24px_hsl(var(--primary)/0.6)] backdrop-blur"
    >
      {/* aurora sweep */}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-primary/10 to-transparent"
        animate={{ x: ["0%", "300%"] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
      />

      <div className="relative flex items-center gap-3">
        <Orb />
        <div className="min-w-0 flex-1">
          <p className="warp-shimmer truncate text-sm font-semibold text-foreground">{label}…</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {done}/{activity.steps.length || 1} steps · {elapsed}s
            {activity.files.length ? ` · ${activity.files.length} files` : ""}
            {activity.searches ? ` · ${activity.searches} searches` : ""}
          </p>
        </div>
      </div>

      <div className="relative mt-2.5 h-1 overflow-hidden rounded-full bg-muted">
        <motion.span
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-cosmic"
          animate={{ width: `${Math.max(8, (done / total) * 100)}%` }}
          transition={{ type: "spring", stiffness: 90, damping: 20 }}
        />
        <motion.span
          className="absolute inset-y-0 w-1/3 rounded-full bg-primary/30"
          animate={{ x: ["-40%", "320%"] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>

      <AnimatePresence initial={false}>
        {activity.files.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="relative mt-2 flex flex-wrap gap-1.5 overflow-hidden"
          >
            {activity.files.slice(-8).map((f) => (
              <motion.span
                key={f.path}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-background/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
              >
                <FileCode2 className="h-2.5 w-2.5 text-primary" />
                {f.path}
              </motion.span>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
