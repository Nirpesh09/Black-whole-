// ---------------------------------------------------------------------------
// LiveRun + RunSummaryMessage — the Codex-style terminal run experience.
//
// Mirrors OpenAI Codex CLI (v0.160) frame by frame, same to same:
//   • "• Thinking…" pulse before anything streams
//   • bold "•" bullet lines for the live intent + each running step
//   • dim "└" sub-lines for outputs, "+ N lines" collapse hints
//   • real diffs: dim line numbers, green "+" lines on dark-green cells,
//     "└ file.ts (+58 -0)" per-file summary rows
//   • braille spinner + "Working (Xs)" status row while live
//   • on finish ONE summary message remains with the transcript,
//     the per-file diffs and the dim "Worked for Xm Ys" footer.
//
// Palette: Catppuccin Mocha (Codex's own):
//   base #11111b · text #cdd6f4 · dim #6c7086 · blue #89b4fa ·
//   green #a6e3a1 · red #f38ba8 · amber #f9e2af · dark-green bg #005f00.
// Every value comes from real streamed parts — nothing is simulated.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, ExternalLink, RotateCcw, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { collectActivity, type Activity, type ActivityDiff, type AnyPart } from "@/components/agent/activity";
import { summaryFromParts, summaryVerdict, formatRunDuration } from "@/lib/agent-run-summary";
import { rateAgentMessage } from "@/lib/agent-feedback.functions";

/** Light-theme chat ink (final summary text lives in the page, not the terminal). */
const BLACK = "text-[color:var(--run-ink,#0A0A0A)]";
const BLACK_META = "text-[color:var(--run-ink-meta,#334155)]";

/* --------------------------- codex terminal bits -------------------------- */

/** Codex's braille spinner frames, cycling while the run is live. */
const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

function useSpinnerFrame(active: boolean): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setFrame((f) => f + 1), 80);
    return () => clearInterval(t);
  }, [active]);
  return frame;
}

function Spinner({ frame, className = "" }: { frame: number; className?: string }) {
  return <span className={`tabular-nums text-[#89b4fa] ${className}`}>{SPINNER[frame % SPINNER.length]}</span>;
}

/** The dark terminal block itself — Codex's Mocha surface, safe on the light page. */
function TerminalBlock({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-[#1e1e2e] bg-[#11111b] px-3.5 py-2.5 font-mono text-[12.5px] leading-[1.45] text-[#cdd6f4] shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

/** "• Line" — Codex's bold bullet row. */
function Bullet({
  children,
  tone = "bright",
}: {
  children: React.ReactNode;
  tone?: "bright" | "dim" | "error";
}) {
  const toneClass =
    tone === "bright" ? "font-semibold text-[#cdd6f4]" : tone === "error" ? "text-[#f38ba8]" : "text-[#9399b2]";
  return (
    <div className={`whitespace-pre-wrap break-words ${toneClass}`}>
      <span className="mr-1.5 inline-block w-2 shrink-0">•</span>
      <span className="whitespace-pre-wrap break-words">{children}</span>
    </div>
  );
}

/** "└ sub-line" — Codex's dim indented detail row. */
function SubLine({ children }: { children: React.ReactNode }) {
  return (
    <div className="whitespace-pre-wrap break-words pl-4 text-[#6c7086]">
      <span className="mr-1.5 inline-block w-2 shrink-0">└</span>
      <span className="whitespace-pre-wrap break-words">{children}</span>
    </div>
  );
}

function basename(path: string): string {
  const clean = path.split("/").filter(Boolean).pop() ?? path;
  return clean.length > 46 ? `${clean.slice(0, 43)}…` : clean;
}

/** A snippet of added lines from a real patch, Codex-style: dim gutter, green +. */
function DiffPreview({ diff, maxLines = 5 }: { diff: ActivityDiff; maxLines?: number }) {
  const added = useMemo(() => {
    const lines = String(diff.patch ?? "")
      .split("\n")
      .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
      .map((l) => l.slice(1).trimEnd())
      .filter(Boolean);
    return lines.slice(0, maxLines);
  }, [diff.patch, maxLines]);

  if (added.length === 0) return null;

  return (
    <div className="py-0.5 pl-4">
      {added.map((line, i) => (
        <div key={i} className="flex gap-1.5">
          <span className="w-4 shrink-0 select-none text-right text-[#585b70]">{i + 1}</span>
          <span className="rounded-[3px] bg-[#005f00]/60 px-1 text-[#a6e3a1]">+</span>
          <span className="min-w-0 break-all text-[#cdd6f4]">{line.slice(0, 120)}</span>
        </div>
      ))}
    </div>
  );
}

/** "└ todo.ts (+58 -0)" — Codex's per-file row. */
function DiffSummary({ diff }: { diff: ActivityDiff }) {
  return (
    <SubLine>
      <span className="text-[#cdd6f4]">{basename(diff.path)}</span>{" "}
      <span className="text-[#a6e3a1]">(+{diff.added})</span>{" "}
      <span className="text-[#f38ba8]">-{diff.removed}</span>
    </SubLine>
  );
}

/* -------------------------------- live run ------------------------------- */

/** The live sentence for a step, Codex verb style. */
function stepLine(step: Activity["steps"][number]): string {
  if (step.path) return `${step.status === "running" ? "Working on" : step.status === "error" ? "Failed" : "Edited"} ${basename(step.path)}`;
  return step.label;
}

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
  const spinnerFrame = useSpinnerFrame(streaming);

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

  // Stale-activity detector: how long since the stream last moved.
  const lastSigRef = useRef("");
  const lastAtRef = useRef(Date.now());
  const [staleSec, setStaleSec] = useState(0);
  useEffect(() => {
    if (!streaming) return;
    const sig = `${parts.length}:${parts.map((p) => p?.type).join(",")}`;
    if (sig !== lastSigRef.current) {
      lastSigRef.current = sig;
      lastAtRef.current = Date.now();
    }
  }, [parts, streaming]);
  useEffect(() => {
    if (!streaming) return;
    const t = setInterval(() => setStaleSec(Math.round((Date.now() - lastAtRef.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, [streaming]);

  if (!streaming) return null;

  const steps = activity.steps;
  const visible = steps.slice(-6);
  const hidden = steps.length - visible.length;
  const hasEvents = steps.length > 0 || !!activity.phase || !!lead;
  const liveDiff = activity.diffs.at(-1);

  return (
    <TerminalBlock>
      {/* Thinking — Codex's first line while the model warms up. */}
      {!hasEvents && (
        <div className="flex items-center gap-2">
          <Spinner frame={spinnerFrame} />
          <span className="animate-pulse font-semibold">Thinking…</span>
        </div>
      )}

      {/* The short intent sentence, Codex's bold bullet. */}
      {lead && <Bullet>{lead}</Bullet>}

      {hidden > 0 && <SubLine>+{hidden} earlier steps</SubLine>}

      {visible.map((step) => (
        <motion.div
          layout="position"
          initial={{ opacity: 0, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          key={step.key}
        >
          {step.status === "running" ? (
            <div className="flex items-start gap-2 whitespace-pre-wrap break-words font-semibold text-[#cdd6f4]">
              <span className="inline-block w-2 shrink-0">•</span>
              <span className="animate-pulse whitespace-pre-wrap break-words">{stepLine(step)}</span>
            </div>
          ) : step.status === "error" ? (
            <Bullet tone="error">
              Failed {stepLine(step)}
              {step.error ? ` — ${String(step.error).slice(0, 90)}` : ""}
            </Bullet>
          ) : (
            <Bullet tone="dim">{stepLine(step)}</Bullet>
          )}
          {step.detail && step.status === "running" && (
            <SubLine>{String(step.detail).slice(0, 110)}</SubLine>
          )}
        </motion.div>
      ))}

      {/* Real streamed diff — added lines in Codex's green-on-dark cells. */}
      {liveDiff && <DiffPreview diff={liveDiff} />}
      {liveDiff && <DiffSummary diff={liveDiff} />}

      {/* The status row: spinner + live seconds, exactly like Codex's footer. */}
      <div className="mt-1 flex items-center justify-between gap-3 border-t border-[#1e1e2e] pt-1.5 text-[#6c7086]">
        <span className="flex items-center gap-1.5 tabular-nums">
          <Spinner frame={spinnerFrame} className="text-[#6c7086]" />
          Working ({elapsed}s)
        </span>
        {staleSec > 45 && (
          <span className="text-[#f9e2af]">no new activity for {staleSec}s — still on it, but you can cancel and retry</span>
        )}
        {activity.diffs.length > 1 && <span>{activity.diffs.length} files changed</span>}
      </div>
    </TerminalBlock>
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

  // The transcript tail, Codex-style "• Ran / Edited" rows.
  const steps = activity.steps;
  const tail = steps.slice(-5);
  const hiddenSteps = steps.length - tail.length;
  const diffs = activity.diffs;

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
        <div className={`whitespace-pre-wrap text-[13.5px] leading-6 ${BLACK}`}>{body}</div>
      )}

      {/* Codex transcript block: what was actually run, edited, and written. */}
      {(tail.length > 0 || diffs.length > 0 || verdict?.ok === false) && (
        <TerminalBlock>
          {tail.map((step) =>
            step.status === "error" ? (
              <Bullet key={step.key} tone="error">
                Failed {stepLine(step)}
              </Bullet>
            ) : (
              <Bullet key={step.key} tone="dim">
                {stepLine(step)}
              </Bullet>
            ),
          )}
          {hiddenSteps > 0 && <SubLine>+{hiddenSteps} earlier steps</SubLine>}

          {diffs.map((d) => (
            <DiffSummary key={d.path} diff={d} />
          ))}

          {verdict && !verdict.ok && (
            <div className="whitespace-pre-wrap break-words text-[#f9e2af]">
              <span className="mr-1.5 inline-block w-2 shrink-0">⚠</span>
              {verdict.reasons.join(" · ")}
            </div>
          )}

          {/* Codex's dim closing line. */}
          {summary?.durationMs != null && summary.durationMs > 0 && (
            <div className="mt-1 border-t border-[#1e1e2e] pt-1.5 text-[#6c7086] tabular-nums">
              Worked for {formatRunDuration(summary.durationMs)}
            </div>
          )}
        </TerminalBlock>
      )}

      {facts.length > 0 && (
        <p className={`text-[12px] leading-5 ${BLACK_META}`}>{facts.join(" · ")}</p>
      )}

      {summary?.preview?.ready && summary.preview.url && (
        <a
          href={summary.preview.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[12px] font-medium text-[color:var(--run-ok-strong,#047857)] hover:underline"
        >
          Open the preview <ExternalLink className="h-3 w-3" />
        </a>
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
            className={`flex items-center gap-1 text-[11.5px] transition-colors ${BLACK_META} hover:text-[color:var(--run-ink,#0A0A0A)]`}
          >
            <Check className="h-3 w-3" /> Full timeline
          </button>
        )}
      </div>
    </div>
  );
}

export { RunSummaryMessage };
