// ---------------------------------------------------------------------------
// StatusLine — the contextual live status above the composer, Base44 wording:
//   "Thinking..." → "Editing your code..." → "Checking your code..."
// Disappears the moment the run finishes. Always solid ink on the light bar.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LiveDot, Ellipsis } from "./bits";
import { PHASE_ACCENT, PHASE_TEXT } from "./tokens";
import { PHASE_LABEL, type AgentPhase } from "@/lib/agent-phase";

export function StatusLine({
  streaming,
  phase,
  startedAt,
}: {
  streaming: boolean;
  phase?: { phase: AgentPhase; note: string } | null;
  startedAt?: number;
}) {
  const label = phase?.note ?? PHASE_LABEL[phase?.phase ?? "plan"];
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!streaming) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [streaming]);
  const elapsed = startedAt ? Math.max(0, (now - startedAt) / 1000) : 0;
  return (
    <AnimatePresence>
      {streaming && (
        <motion.div
          initial={{ opacity: 0, y: 4, height: 0 }}
          animate={{ opacity: 1, y: 0, height: "auto" }}
          exit={{ opacity: 0, y: -4, height: 0 }}
          transition={{ duration: 0.2 }}
          className="overflow-hidden"
        >
          <div className="flex items-center gap-2 px-1 pb-1.5 pt-0.5" suppressHydrationWarning>
            <LiveDot color={phase ? PHASE_ACCENT[phase.phase] : PHASE_ACCENT.plan} size={6} />
            <span className={`text-[11px] font-medium ${PHASE_TEXT[phase?.phase ?? "plan"]}`}>
              {phase ? label : startedAt ? "Thinking..." : "Working..."}
            </span>
            <span
              className={`agent-status-bars ${PHASE_TEXT[phase?.phase ?? "plan"]}`}
              aria-hidden="true"
            >
              <span />
              <span />
              <span />
            </span>
            <Ellipsis color={phase ? PHASE_ACCENT[phase.phase] : PHASE_ACCENT.plan} />
            {elapsed > 0.9 && (
              <span className="ml-auto shrink-0 text-[10.5px] tabular-nums text-muted-foreground/70">
                {elapsed < 60
                  ? `${Math.floor(elapsed)}s`
                  : `${Math.floor(elapsed / 60)}m ${Math.floor(elapsed % 60)}s`}
              </span>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
