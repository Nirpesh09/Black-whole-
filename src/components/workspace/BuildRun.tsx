// ---------------------------------------------------------------------------
// BuildRun — the orb-only run experience for the Black Whole build chat.
//
// Scoped to BuildChat only (the Superagent chat keeps its own richer
// LiveRun/RunSummaryMessage from "@/components/agent/run/LiveRun").
//
// The flow here, exactly as requested:
//   prompt → ONE orb in the chat area with a live status label
//   (thinking / solving / working …) for the whole run →
//   on finish the orb disappears and a plain-text summary message remains
//   (what was built — no status card, no meta line, no action row).
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useState } from "react";
import type { OrbState } from "thinking-orbs";
import { collectActivity, type AnyPart } from "@/components/agent/activity";
import { summaryFromParts } from "@/lib/agent-run-summary";
import { AgentOrb } from "@/components/ui/ThinkingOrb";
import { PHASE_LABEL, type AgentPhase } from "@/lib/agent-phase";

/** Map the run's real phase to one of the orb's hand-tuned states. */
const PHASE_ORB: Record<AgentPhase, OrbState> = {
  understand: "solving",
  plan: "solving",
  research: "searching",
  build: "working",
  verify: "working",
  debug: "working",
  command: "working",
  deploy: "composing",
};

/** Short live label per phase — the "thinking… / working…" text next to the orb. */
const PHASE_TEXT: Record<AgentPhase, string> = {
  understand: "Thinking",
  plan: "Solving",
  research: "Searching",
  build: "Working",
  verify: "Verifying",
  debug: "Debugging",
  command: "Working",
  deploy: "Publishing",
};

/** Animated trailing dots for the live label ("Thinking" → "Thinking…"). */
function useDots(active: boolean): string {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setN((x) => (x + 1) % 4), 450);
    return () => clearInterval(t);
  }, [active]);
  return ".".repeat(n) + " ".repeat(3 - n);
}

/** While a message is streaming: the orb + live label + elapsed time. */
export function BuildRunOrb({
  parts,
  streaming,
  startedAt,
  onStop,
}: {
  parts: AnyPart[];
  streaming: boolean;
  startedAt?: number;
  onStop?: () => void;
}) {
  const activity = useMemo(() => collectActivity(parts, streaming), [parts, streaming]);
  const phase = activity.phase?.phase as AgentPhase | undefined;
  const orbState: OrbState = phase ? PHASE_ORB[phase] : "solving";
  const dots = useDots(streaming);

  // Honest elapsed counter + a "taking longer than usual" hint after 30s so
  // the run never reads as silently stuck.
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!streaming) return;
    setElapsed(Math.round(((Date.now() - (startedAt ?? Date.now())) / 1000)));
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [streaming, startedAt]);

  if (!streaming) return null;

  return (
    <div className="flex items-center gap-2.5 py-1">
      <AgentOrb state={orbState} size={32} />
      <span
        className="text-[13px] font-medium tabular-nums text-[color:var(--run-ink-meta,#9aa5ad)]"
        aria-label={phase ? PHASE_LABEL[phase] : "Thinking"}
      >
        {phase ? PHASE_TEXT[phase] : "Thinking"}
        {dots}
      </span>
      <span className="ml-1 text-[11px] text-[color:var(--run-ink-meta,#9aa5ad)]/70 tabular-nums">
        {elapsed}s
      </span>
      {elapsed > 30 && (
        <span className="ml-1 text-[11px] italic text-amber-600/80">
          still working — this one is taking longer than usual
        </span>
      )}
      {onStop && (
        <button
          type="button"
          onClick={onStop}
          className="ml-auto rounded-md border border-border px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-all hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive active:scale-95"
        >
          Stop
        </button>
      )}
    </div>
  );
}

/** Once the run settles: plain text — what was built, nothing else. */
export function BuildRunSummary({ parts }: { parts: AnyPart[] }) {
  const summary = useMemo(() => summaryFromParts(parts), [parts]);

  // The model's closing text is the summary body — take the last text chunk
  // (the first one is the pre-build intent sentence).
  const body = useMemo(() => {
    const texts = (parts ?? [])
      .filter((p) => p?.type === "text" && typeof p.text === "string" && p.text.trim())
      .map((p) => p.text.trim());
    return texts.at(-1) ?? "";
  }, [parts]);

  if (!body && !summary) return null;

  return (
    <div className="min-w-0 space-y-2">
      {body && (
        <div className="whitespace-pre-wrap text-[13.5px] leading-6 text-[color:var(--run-ink,#0A0A0A)]">
          {body}
        </div>
      )}

      {summary?.preview?.ready && summary.preview.url && (
        <a
          href={summary.preview.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[12px] font-medium text-[color:var(--run-ok-strong,#047857)] hover:underline"
        >
          Open the preview
        </a>
      )}
    </div>
  );
}
