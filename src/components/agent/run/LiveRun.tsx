// ---------------------------------------------------------------------------
// LiveRun + RunSummaryMessage — the card-free run experience.
//
// The flow, exactly as designed:
//   prompt → breathing glowing "Thinking..." orb →
//   a short intent line (what I'm about to build) →
//   plain status lines streaming one by one while the agent works, the whole
//   region breathing a soft glow that follows the live phase →
//   on finish the live region disappears and ONE full summary message remains
//   (what was built, the real files, checks, commands, duration).
//
// No cards, no verb badges, no terminal blocks, no expandable rows in chat.
// Every value still comes from real streamed parts — nothing is simulated.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Check, ExternalLink, RotateCcw, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { collectActivity, type Activity, type AnyPart } from "@/components/agent/activity";
import { summaryFromParts, summaryVerdict, formatRunDuration } from "@/lib/agent-run-summary";
import { rateAgentMessage } from "@/lib/agent-feedback.functions";
import { PHASE_ACCENT } from "./tokens";

/** All agent text is dark black — the whole run reads as ink. */
const BLACK = "text-[color:var(--run-ink,#0A0A0A)]";
const BLACK_META = "text-[color:var(--run-ink-meta,#334155)]";

/* ------------------------------ glow orb -------------------------------- */

/** Breathing glowing dot — the run's heartbeat, tinted by the live phase. */
function GlowOrb({ accent, size = 10 }: { accent: string; size?: number }) {
  return (
    <span
      className="run-orb inline-block shrink-0"
      style={{
        width: size,
        height: size,
        background: accent,
        "--run-accent": accent,
      } as React.CSSProperties}
    />
  );
}

/* ----------------------------- status lines ------------------------------ */

function basename(path: string): string {
  const clean = path.split("/").filter(Boolean).pop() ?? path;
  return clean.length > 42 ? `${clean.slice(0, 39)}…` : clean;
}

/** The live sentence for a step: "Working on index.html", "Searching the web". */
function stepLine(step: Activity["steps"][number]): string {
  if (step.path) return `${step.status === "running" ? "Working on" : "Finished"} ${basename(step.path)}`;
  return step.label;
}

function StepLine({ step, accent }: { step: Activity["steps"][number]; accent: string }) {
  const running = step.status === "running";
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 2 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="flex items-center gap-2.5 py-[3px]"
    >
      {running ? (
        <GlowOrb accent={accent} size={7} />
      ) : step.status === "error" ? (
        <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-red-500" />
      ) : (
        <Check className="h-3 w-3 shrink-0 text-[color:var(--run-ok,#059669)]" />
      )}
      <span
        className={`agent-ellipsis min-w-0 truncate text-[13px] leading-5 ${
          running
            ? `agent-live-glow font-medium text-[color:var(--run-ink,#0A0A0A)]`
            : step.status === "error"
              ? "text-[color:var(--run-err,#dc2626)]"
              : BLACK_META
        }`}
      >
        {stepLine(step)}
        {step.status === "error" && step.error ? ` — ${String(step.error).slice(0, 90)}` : ""}
      </span>
    </motion.div>
  );
}

/* -------------------------------- live run ------------------------------- */

export function LiveRun({
  parts,
  streaming,
  startedAt,
}: {
  parts: AnyPart[];
  streaming: boolean;
  startedAt?: number;
}) {
  const activity = useMemo(() => collectActivity(parts, streaming), [parts, streaming]);
  const accent = activity.phase ? PHASE_ACCENT[activity.phase.phase] : PHASE_ACCENT.plan;

  // The short intent line: the model's first streamed sentence before the tools.
  const lead = useMemo(() => {
    for (const p of parts ?? []) {
      if (p?.type === "text" && typeof p.text === "string" && p.text.trim()) {
        return p.text.trim().split(/\n+/)[0].slice(0, 240);
      }
    }
    return "";
  }, [parts]);

  // Real elapsed seconds, ticking while the run is live.
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!streaming || !startedAt) return;
    setElapsed(Math.round((Date.now() - startedAt) / 1000));
    const t = setInterval(() => setElapsed(Math.round((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(t);
  }, [streaming, startedAt]);

  const steps = activity.steps;
  const visible = steps.slice(-7);
  const hidden = steps.length - visible.length;
  const hasEvents = steps.length > 0 || !!activity.phase || !!lead;

  if (!streaming) return null;

  return (
    <div
      className="run-card-live space-y-0.5 rounded-xl px-3 py-2"
      style={{ "--run-accent": accent } as React.CSSProperties}
    >
      {/* Thinking — the breathing glowing heartbeat before anything streams. */}
      {!hasEvents && (
        <div className="flex items-center gap-2.5 py-1">
          <GlowOrb accent={accent} />
          <span className="agent-ellipsis agent-live-glow text-[13px] font-medium text-[color:var(--run-ink,#0A0A0A)]">Thinking</span>
        </div>
      )}

      {/* The short summary of what the agent is about to do. */}
      {lead && (
        <p className={`agent-live-glow pb-1.5 text-[13.5px] font-medium leading-5 text-[color:var(--run-ink,#0A0A0A)]`}>
          {lead}
        </p>
      )}

      {hidden > 0 && (
        <p className={`pl-[18px] text-[11px] leading-4 ${BLACK_META}`}>+{hidden} earlier steps</p>
      )}

      {visible.map((step) => (
        <StepLine key={step.key} step={step} accent={accent} />
      ))}

      {/* Between tools the phase note keeps the glow alive. */}
      {steps.length > 0 && !steps.some((s) => s.status === "running") && activity.phase?.note && (
        <div className="flex items-center gap-2.5 py-[3px]">
          <GlowOrb accent={accent} size={7} />
          <span className="agent-ellipsis agent-live-glow truncate text-[13px] font-medium text-[color:var(--run-ink,#0A0A0A)]">
            {activity.phase.note}
          </span>
        </div>
      )}

      {elapsed > 0 && (
        <p className={`pt-1 text-[11px] tabular-nums ${BLACK_META}`}>{elapsed}s</p>
      )}
    </div>
  );
}

/* ------------------------------ run summary ------------------------------ */

function RunSummaryMessage({
  parts,
  projectId,
  messageId,
  onUndo,
  onOpenActivity,
}: {
  parts: AnyPart[];
  projectId?: string;
  messageId: string;
  onUndo?: () => void;
  onOpenActivity?: (activity: Activity, parts: AnyPart[]) => void;
}) {
  const summary = useMemo(() => summaryFromParts(parts), [parts]);
  const activity = useMemo(() => collectActivity(parts, false), [parts]);

  // The model's closing text is the summary body — take the last text chunk
  // (the first one is the pre-build intent sentence).
  const body = useMemo(() => {
    const texts = (parts ?? []).filter((p) => p?.type === "text" && typeof p.text === "string" && p.text.trim()).map((p) => p.text.trim());
    return texts.at(-1) ?? "";
  }, [parts]);

  const verdict = summary ? summaryVerdict(summary) : null;
  const rate = useServerFn(rateAgentMessage);
  const [rating, setRating] = useState<1 | -1 | null>(null);
  // Ratings and undo only make sense inside a project chat.
  const canRate = !!projectId;
  const submitRating = useCallback(
    async (value: 1 | -1) => {
      if (!projectId) return;
      setRating(value);
      const result = await rate({ data: { projectId, messageId, rating: value } });
      if (!result.ok) {
        setRating(null);
        toast.error(result.error);
        return;
      }
      toast.success(value === 1 ? "Thanks — glad that helped." : "Thanks — noted for next time.");
    },
    [projectId, messageId, rate],
  );

  if (!body && !summary) return null;

  const facts: string[] = [];
  if (summary) {
    if (summary.added) facts.push(`${summary.added} file${summary.added === 1 ? "" : "s"} created`);
    if (summary.modified) facts.push(`${summary.modified} updated`);
    if (summary.removed) facts.push(`${summary.removed} removed`);
    if (summary.commandsRun)
      facts.push(
        `${summary.commandsRun} command${summary.commandsRun === 1 ? "" : "s"}${
          summary.commandsFailed ? ` (${summary.commandsFailed} failed)` : ""
        }`,
      );
    if (summary.checksOk === true) facts.push("checks passed");
    if (summary.checksOk === false) facts.push("checks found problems");
  }

  return (
    <div className="min-w-0 space-y-2">
      {body && (
        <div className="whitespace-pre-wrap text-[13.5px] leading-6 text-[color:var(--run-ink,#0A0A0A)]">{body}</div>
      )}

      {summary && (
        <div className="space-y-1.5">
          {/* Headline: what happened, in one honest line. */}
          <p className="text-[12px] font-semibold text-[color:var(--run-ink,#0A0A0A)]">
            {verdict?.ok ? "Run complete" : "Completed with issues"}
            {summary.durationMs ? ` · ${formatRunDuration(summary.durationMs)}` : ""}
            {summary.intentLabel ? ` · ${summary.intentLabel}` : ""}
          </p>

          {verdict && !verdict.ok && (
            <p className="text-[12px] leading-5 text-[color:var(--run-warn,#b45309)]">{verdict.reasons.join(" · ")}</p>
          )}

          {facts.length > 0 && (
            <p className={`text-[12px] leading-5 ${BLACK_META}`}>{facts.join(" · ")}</p>
          )}

          {/* What was actually written, from the real end-of-run file list. */}
          {summary.projectFiles.length > 0 && (
            <p className={`break-words text-[11.5px] leading-5 ${BLACK_META}`}>
              {summary.projectFiles.map((f) => basename(f.path)).join("  ·  ")}
            </p>
          )}

          {summary.preview?.ready && summary.preview.url && (
            <a
              href={summary.preview.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[color:var(--run-ok-strong,#047857)] hover:underline"
            >
              Open the preview <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {/* Light actions — plain text buttons, no card chrome. */}
      <div className="flex items-center gap-3 pt-0.5">
        {canRate && (
        <>
        <button
          type="button"
          onClick={() => submitRating(1)}
          className={`flex items-center gap-1 text-[11.5px] transition-colors ${
            rating === 1 ? "font-semibold text-[color:var(--run-ok-strong,#047857)]" : `${BLACK_META} hover:text-[color:var(--run-ink,#0A0A0A)]`
          }`}
        >
          <ThumbsUp className="h-3 w-3" /> Good
        </button>
        <button
          type="button"
          onClick={() => submitRating(-1)}
          className={`flex items-center gap-1 text-[11.5px] transition-colors ${
            rating === -1 ? "font-semibold text-[color:var(--run-err,#dc2626)]" : `${BLACK_META} hover:text-[color:var(--run-ink,#0A0A0A)]`
          }`}
        >
          <ThumbsDown className="h-3 w-3" /> Needs work
        </button>
        </>
        )}
        {onUndo && (
          <button
            type="button"
            onClick={onUndo}
            className={`flex items-center gap-1 text-[11.5px] transition-colors ${BLACK_META} hover:text-[color:var(--run-ink,#0A0A0A)]`}
          >
            <RotateCcw className="h-3 w-3" /> Undo
          </button>
        )}
        {onOpenActivity && activity.steps.length > 0 && (
          <button
            type="button"
            onClick={() => onOpenActivity(activity, parts)}
            className={`text-[11.5px] transition-colors ${BLACK_META} hover:text-[color:var(--run-ink,#0A0A0A)]`}
          >
            Full timeline
          </button>
        )}
      </div>
    </div>
  );
}

export { RunSummaryMessage };
