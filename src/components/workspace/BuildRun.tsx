// ---------------------------------------------------------------------------
// BuildRun — the orb-only run experience for the Black Whole build chat.
//
// Scoped to BuildChat only (the Superagent chat keeps its own richer
// LiveRun/RunSummaryMessage from "@/components/agent/run/LiveRun").
//
// The flow here, exactly as requested:
//   prompt → ONE orb in the chat area, nothing else, for the whole run →
//   on finish the orb disappears and a plain-text summary message remains
//   (what was built — no status card, no meta line, no action row).
// ---------------------------------------------------------------------------

import { useMemo } from "react";
import type { OrbState } from "thinking-orbs";
import { collectActivity, type AnyPart } from "@/components/agent/activity";
import { summaryFromParts } from "@/lib/agent-run-summary";
import { AgentOrb } from "@/components/ui/ThinkingOrb";
import type { AgentPhase } from "@/lib/agent-phase";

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

/** While a message is streaming: the orb, in the chat area, and nothing else. */
export function BuildRunOrb({ parts, streaming }: { parts: AnyPart[]; streaming: boolean }) {
  const activity = useMemo(() => collectActivity(parts, streaming), [parts, streaming]);
  const orbState: OrbState = activity.phase ? PHASE_ORB[activity.phase.phase] : "solving";

  if (!streaming) return null;

  return (
    <div className="flex items-center py-1">
      <AgentOrb state={orbState} size={32} />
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
