// ---------------------------------------------------------------------------
// BuildRun — how a finished agent message reads in the Black Whole build chat.
//
//   [opening line]            ← what the agent said before it started
//   … steps / diffs …         ← rendered by the chat from real parts
//   ✓ Built Bakery site       ← decided from what the run recorded
//   [the answer, formatted]   ← the model's real closing text, as Markdown
//
// Scoped to BuildChat only (the Superagent chat keeps its own LiveRun
// summary). Every word shown is the model's own output for this run; the
// headline comes from recorded writes and the final check verdict, so a run
// whose checks failed never claims it "built" anything.
// ---------------------------------------------------------------------------

import { useMemo } from "react";
import { AlertTriangle, Check } from "lucide-react";
import type { AnyPart } from "@/components/agent/activity";
import { AgentMarkdown } from "@/components/workspace/AgentMarkdown";
import { runHeadline, splitAnswer } from "@/lib/agent-answer";

/** The agent's opening line, shown above the run's steps once it settles. */
export function BuildRunIntro({ parts }: { parts: AnyPart[] }) {
  const { intro } = useMemo(() => splitAnswer(parts), [parts]);
  if (!intro) return null;
  return <AgentMarkdown text={intro} />;
}

export function BuildRunSummary({ parts, showHeadline = true }: { parts: AnyPart[]; showHeadline?: boolean }) {
  const { answer } = useMemo(() => splitAnswer(parts), [parts]);
  const headline = useMemo(() => showHeadline ? runHeadline(parts) : null, [parts, showHeadline]);
  if (!answer && !headline) return null;

  return (
    <div className="space-y-2">
      {headline && (
        <p className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
          <span
            className={`grid h-5 w-5 place-items-center rounded-full ${
              headline.tone === "warn" ? "bg-muted text-foreground" : "bg-foreground text-background"
            }`}
            aria-hidden
          >
            {headline.tone === "warn" ? <AlertTriangle className="h-3 w-3" /> : <Check className="h-3 w-3" />}
          </span>
          {headline.text}
        </p>
      )}
      {answer && <AgentMarkdown text={answer} />}
    </div>
  );
}
