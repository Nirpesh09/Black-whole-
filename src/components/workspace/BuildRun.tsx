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
  plan: "Weighing the options",
  research: "Composing UI",
  build: "Writing application",
  verify: "Verifying",
  debug: "Fixing issues",
  command: "Running commands",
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

/**
 * Once the run settles: the rocket.new-style completion.
 *
 *   Built <Title>
 *   WHAT I DID
 *   • real bullet lines from the model's closing text
 *   Suggested next step: <chips> (the model's own two suggestions)
 *
 * Every word is the model's real output for this run — the chips come from
 * its trailing "NEXT STEPS:" line, the title from its review_brief analysis.
 */
export function BuildRunSummary({
  parts,
  onSend,
}: {
  parts: AnyPart[];
  onSend?: (text: string) => void;
}) {
  // The model's closing text is the summary body — take the last text chunk
  // (the first one is the pre-build intent sentence).
  const body = useMemo(() => {
    const texts = (parts ?? [])
      .filter((p) => p?.type === "text" && typeof p.text === "string" && p.text.trim())
      .map((p) => p.text.trim());
    return texts.at(-1) ?? "";
  }, [parts]);

  // The build title from the run's own brief review (real data, not guessed).
  const title = useMemo(() => {
    for (let i = (parts ?? []).length - 1; i >= 0; i--) {
      const p = parts[i];
      if (
        (p?.type === "tool-review_brief" || p?.type === "tool-analyze_request") &&
        p.state === "output-available" &&
        p.output
      ) {
        const t = p.output?.analysis?.title ?? p.output?.title;
        if (typeof t === "string" && t.trim()) return t.trim();
      }
    }
    return null;
  }, [parts]);

  // Split the closing text into bullets, prose and the NEXT STEPS line.
  const { bullets, prose, nextSteps } = useMemo(() => {
    const lines = body
      .split(/\n/)
      .map((l: string) => l.trim())
      .filter(Boolean);
    const bl: string[] = [];
    const pr: string[] = [];
    let next: string[] = [];
    for (const line of lines) {
      const m = line.match(/^NEXT STEPS?:\s*(.+)$/i);
      if (m) {
        next = m[1]
          .split(/;|\||•/)
          .map((x: string) => x.trim().replace(/^[-–]\s*/, ""))
          .filter(Boolean)
          .slice(0, 3);
        continue;
      }
      const b = line.replace(/^[•\-*]\s*/, "");
      if (b !== line && b.length > 3) bl.push(b);
      else if (/^[•\-*]/.test(line)) bl.push(b);
      else pr.push(line);
    }
    return { bullets: bl, prose: pr, nextSteps: next };
  }, [body]);

  if (!body) return null;

  return (
    <div className="space-y-2.5">
      {title && (
        <p className="flex items-center gap-2 text-[14px] font-semibold text-[color:var(--run-ink,#0A0A0A)]">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
            <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M2 6.5l2.6 2.6L10 3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          Built {title}
        </p>
      )}
      {prose.length > 0 && (
        <div className="whitespace-pre-wrap text-[13.5px] leading-6 text-[color:var(--run-ink,#0A0A0A)]">
          {prose.join("\n")}
        </div>
      )}
      {bullets.length > 0 && (
        <div>
          <p className="text-[11px] font-semibold tracking-wide text-[color:var(--run-ink-meta,#9aa5ad)]">
            WHAT I DID
          </p>
          <ul className="mt-1 space-y-1">
            {bullets.map((b, i) => (
              <li key={i} className="flex gap-2 text-[13.5px] leading-6 text-[color:var(--run-ink,#0A0A0A)]">
                <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {nextSteps.length > 0 && onSend && (
        <div>
          <p className="text-[12.5px] text-[color:var(--run-ink-meta,#9aa5ad)]">Suggested next step</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {nextSteps.map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => onSend?.(step)}
                className="rounded-full border border-border bg-background px-3 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:border-foreground/30 hover:bg-muted"
              >
                {step}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
