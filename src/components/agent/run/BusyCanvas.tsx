// ---------------------------------------------------------------------------
// BusyCanvas — the build state while there is no preview yet.
//
// A breathing agent mark, the live sentence with animated dots, a thin real
// progress rail, and rotating educational tips. Light-first: deep ink text on
// the light workspace canvas, the glow lives in the mark's shadow.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { Activity } from "@/components/agent/activity";
import { collectActivity, type AnyPart } from "@/components/agent/activity";
import { ProgressRail, Ellipsis } from "./bits";
import { PHASE_ACCENT, INK } from "./tokens";
import { PHASE_LABEL, type AgentPhase } from "@/lib/agent-phase";

const TIPS = [
  "The agent reads your files before it changes anything.",
  "Every command it runs lands in the terminal block — nothing is hidden.",
  "You can keep chatting while the agent works.",
  "Ask it to research any website — it opens the page and reads it live.",
  "Each build saves a checkpoint you can roll back to.",
];

function liveSentence(a: Activity | null): string {
  const running = a ? [...a.steps].reverse().find((s) => s.status === "running") : undefined;
  if (running) return running.label;
  if (a?.phase) return a.phase.note;
  return "Crossing the event horizon";
}

export function BusyCanvas({
  activity,
  parts,
  streaming,
}: {
  activity?: Activity | null;
  parts?: AnyPart[];
  streaming?: boolean;
}) {
  const model = activity ?? (parts && parts.length ? collectActivity(parts, streaming ?? true) : null);
  const phase: AgentPhase | undefined = model?.phase?.phase;
  const accent = phase ? PHASE_ACCENT[phase] : PHASE_ACCENT.build;
  const [tip, setTip] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTip((v) => (v + 1) % TIPS.length), 6000);
    return () => clearInterval(t);
  }, []);

  const total = model?.steps.length ?? 0;
  const doneCount = model?.steps.filter((s) => s.status === "done").length ?? 0;
  const pct = total > 0 ? Math.round((doneCount / Math.max(total, doneCount + 2)) * 100) : 8;

  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-7 overflow-hidden px-8">
      {/* soft aurora wash behind the mark */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60 blur-3xl"
        style={{ background: `radial-gradient(circle, ${accent}14 0%, transparent 65%)` }}
      />

      {/* breathing agent mark */}
      <div className="relative grid place-items-center">
        <motion.span
          className="absolute rounded-full"
          style={{ border: `1px solid ${accent}35` }}
          animate={{ scale: [1, 1.28, 1], opacity: [0.5, 0.12, 0.5] }}
          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.span
          className="absolute rounded-full"
          style={{ border: `1px solid ${accent}55` }}
          animate={{ scale: [1, 1.55, 1], opacity: [0.35, 0, 0.35] }}
          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
        />
        <motion.div
          className="relative grid h-14 w-14 place-items-center rounded-2xl"
          style={{
            background: `linear-gradient(160deg, ${accent}, #1E1B4B)`,
            boxShadow: `0 8px 30px -6px ${accent}66, 0 2px 8px rgba(15,23,42,0.18)`,
          }}
          animate={{ scale: [1, 1.045, 1] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <motion.span
            className="h-2 w-2 rounded-full bg-white"
            animate={{ scale: [1, 1.5, 1], opacity: [0.9, 0.55, 0.9] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          />
        </motion.div>
      </div>

      <div className="relative flex flex-col items-center gap-3 text-center">
        <div className="flex items-center gap-2">
          <span className={`text-[15px] font-semibold tracking-tight ${INK.title}`}>
            {phase ? PHASE_LABEL[phase] : "Building your site"}
          </span>
          <Ellipsis />
        </div>
        <p className={`max-w-md text-[12.5px] leading-5 ${INK.body}`}>{liveSentence(model)}</p>
        <div className="mt-1 w-56">
          <ProgressRail value={pct} />
        </div>
        <p className="text-[11px] tabular-nums text-slate-400">
          {doneCount}{total ? ` / ${total}` : ""} steps
        </p>
      </div>

      {/* rotating tip */}
      <motion.div
        key={tip}
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="max-w-sm rounded-full border border-slate-200/80 bg-white/80 px-4 py-1.5 text-[11px] text-slate-500 shadow-[0_1px_2px_rgba(15,23,42,0.05)] backdrop-blur"
      >
        {TIPS[tip]}
      </motion.div>
    </div>
  );
}
