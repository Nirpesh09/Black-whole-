// ---------------------------------------------------------------------------
// BuildRun — the settled-run summary for the Black Whole build chat.
//
// Scoped to BuildChat only (the Superagent chat keeps its own richer
// LiveRun/RunSummaryMessage from "@/components/agent/run/LiveRun").
//
// NOTE: this file used to also export BuildRunOrb, a second live "Thinking"
// surface. Nothing imported it, and the live run is now rendered exactly
// once — LiveRun in the chat plus the pinned LiveStatusLine above the
// composer — so the orb was removed rather than wired in as a second
// surface. This file is summary-only on purpose.
//
// On finish the orb-free flow leaves a plain-text summary message
// (what was built — no status card, no meta line, no action row).
// ---------------------------------------------------------------------------

import { useMemo } from "react";
import type { AnyPart } from "@/components/agent/activity";

/**
 * Once the run settles: the rocket.new-style completion.
 *
 *   Built <Title>
 *   WHAT I DID
 *   • real bullet lines from the model's closing text
 *
 * Every word is the model's real output for this run — plain text only,
 * never buttons or chips; the title comes from its review_brief analysis.
 */
export function BuildRunSummary({ parts }: { parts: AnyPart[] }) {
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

  // Split the closing text into bullets and prose. A trailing NEXT STEPS
  // line is dropped, never rendered: the agent's answer is plain text —
  // no AI-generated buttons or chips inside its response.
  const { bullets, prose } = useMemo(() => {
    const lines = body
      .split(/\n/)
      .map((l: string) => l.trim())
      .filter(Boolean);
    const bl: string[] = [];
    const pr: string[] = [];
    for (const line of lines) {
      if (/^NEXT STEPS?:\s*/i.test(line)) continue;
      const b = line.replace(/^[•\-*]\s*/, "");
      if (b !== line && b.length > 3) bl.push(b);
      else if (/^[•\-*]/.test(line)) bl.push(b);
      else pr.push(line);
    }
    return { bullets: bl, prose: pr };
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
    </div>
  );
}
