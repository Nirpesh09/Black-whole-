import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { Activity } from "./activity";
import { AgentCore } from "./AgentCore";
import { PHASE_HUE } from "@/lib/agent-phase";

/**
 * Base44-style build canvas: brand mark, one honest sentence, animated dots,
 * a thin progress bar and slowly rotating educational tips. Everything on it
 * is derived from the real streamed activity — the bar fills with real
 * completed steps, the hue follows the live phase.
 */

const TIPS = [
  "Everything the agent does is real — every file, command and check streams here live",
  "Open Mission Control to follow each step, file and command as it happens",
  "X-Ray lets you point at any element on the preview and ask for a change",
  "You can keep chatting while the agent works",
  "Publish sends the build to your live site the moment it passes its checks",
  "Download hands you the full source of your site at any time",
];

export function BusyCanvas({
  activity,
  label = "Building your site",
}: {
  activity: Activity | null;
  label?: string;
}) {
  const reduce = useReducedMotion() ?? false;
  const [tip, setTip] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setTip((i) => (i + 1) % TIPS.length), 4200);
    return () => clearInterval(t);
  }, [reduce]);

  const steps = activity?.steps ?? [];
  const done = steps.filter((s) => s.status === "done").length;
  const pct = steps.length > 0 ? Math.round((done / steps.length) * 100) : null;
  const hue = activity?.phase ? PHASE_HUE[activity.phase.phase] : "#22D3EE";

  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-6 px-6 text-center">
      <AgentCore
        state="running"
        hue={hue}
        size={120}
        label={activity?.phase?.note ?? undefined}
      />

      <div className="space-y-1">
        <p className="font-display text-lg font-semibold tracking-tight text-foreground">
          {label}
          <span className="agent-ellipsis" aria-hidden>
            …
          </span>
        </p>
        <p className="text-xs leading-5 text-muted-foreground">
          {steps.length > 0
            ? `${done}/${steps.length} steps`
            : "The agent is reading your request"}
        </p>
      </div>

      {/* Thin progress bar — indeterminate shimmer until the first step lands. */}
      <div className="relative h-[3px] w-56 overflow-hidden rounded-full bg-border/60">
        {pct === null ? (
          <motion.div
            className="absolute inset-y-0 w-1/3 rounded-full"
            style={{ background: `linear-gradient(90deg, transparent, ${hue}, transparent)` }}
            animate={reduce ? undefined : { x: ["-120%", "320%"] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          />
        ) : (
          <motion.div
            className="absolute inset-y-0 left-0 rounded-full"
            style={{ backgroundColor: hue }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          />
        )}
      </div>

      <div className="h-8" aria-live="off">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={tip}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.35 }}
            className="max-w-xs text-[11px] leading-4 text-muted-foreground/80"
          >
            {TIPS[tip]}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}
