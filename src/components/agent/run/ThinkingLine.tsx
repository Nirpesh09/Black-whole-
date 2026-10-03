// ---------------------------------------------------------------------------
// ThinkingLine — Base44 wording for the model's own thinking span.
//   live:   "Thinking..." with a breathing dot
//   settled:"Thought for 5s" / "Thought for less than a second"
// The timer is real: it starts when the turn appears and stops at the first
// genuine streamed event. Nothing is estimated or faked.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import { LiveDot } from "./bits";
import { INK, PHASE_ACCENT, PHASE_TEXT } from "./tokens";
import type { AgentPhase } from "@/lib/agent-phase";

function useThinkingClock(hasFirstEvent: boolean, streaming: boolean, startedAt?: number) {
  const startRef = useRef(startedAt ?? Date.now());
  const [now, setNow] = useState(Date.now());
  const [settledMs, setSettledMs] = useState<number | null>(null);

  useEffect(() => {
    if (settledMs !== null || !streaming) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [settledMs, streaming]);

  useEffect(() => {
    if (hasFirstEvent && settledMs === null) setSettledMs(Date.now() - startRef.current);
  }, [hasFirstEvent, settledMs]);

  const ms = settledMs ?? now - startRef.current;
  return { settled: settledMs !== null, seconds: Math.max(0.1, ms / 1000) };
}

export function ThinkingLine({
  hasFirstEvent,
  streaming,
  startedAt,
  phase,
}: {
  hasFirstEvent: boolean;
  streaming: boolean;
  startedAt?: number;
  phase?: { phase: AgentPhase; note: string } | null;
}) {
  const { settled, seconds } = useThinkingClock(hasFirstEvent, streaming, startedAt);

  return (
    <motion.div layout initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="space-y-1.5">
      <div className="flex items-center gap-2">
        {settled ? (
          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        ) : (
          <LiveDot color={PHASE_ACCENT.plan} size={14} />
        )}
        <span className={`text-[12px] ${settled ? "text-slate-500" : "font-medium text-slate-900"}`}>
          {settled
            ? seconds < 1
              ? "Thought for less than a second"
              : `Thought for ${Math.max(1, Math.round(seconds))}s`
            : "Thinking..."}
        </span>
      </div>
      <AnimatePresence initial={false}>
        {settled && streaming && phase && (
          <motion.div
            key={phase.note}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            className="ml-5 flex items-center gap-2 text-[11px] font-medium"
          >
            <LiveDot color={PHASE_ACCENT[phase.phase]} size={5} />
            <span className={PHASE_TEXT[phase.phase]}>{phase.note}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
