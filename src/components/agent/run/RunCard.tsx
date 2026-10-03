// ---------------------------------------------------------------------------
// RunCard — the one, complete Base44-style card for an agent turn in chat.
//
// Replaces the old six stacked frames (IntentFrame, ThinkingStream, AgentRun,
// AgentTerminal, PreviewCard, RunSummaryCard) with a single clean surface:
//
//   Thinking... → Thought for 5s
//   Building index.html…          (live sentence, animated dots)
//   ┌ Wrote  index.html   +48 −2
//   │ Edited hero.css
//   │ Searched  "vite tailwind" · 4 sources
//   │ Ran  npm run build  ✓ exit 0   (dark terminal, expandable)
//   Updated index.html, hero.css, and 2 more   (past-tense collapse)
//   Done in 42s · follow-ups · 👍 👎 · undo
//
// Every value comes from real streamed parts. Light-workspace contrast first:
// solid ink text, dark terminal island, glows as shadows only.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileCode2,
  Globe,
  MessageSquarePlus,
  RotateCcw,
  Search,
  ThumbsDown,
  ThumbsUp,
  Terminal as TerminalIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { collectActivity, asText, type Activity, type AnyPart } from "@/components/agent/activity";
import { terminalFromParts, formatDuration, type TerminalCommand } from "@/lib/agent-terminal";
import { previewFromParts, summaryFromParts } from "@/lib/agent-run-summary";
import { rateAgentMessage } from "@/lib/agent-feedback.functions";
import { ThinkingLine } from "./ThinkingLine";
import { Duration, Ellipsis, LiveDot, ProgressRail, VerbBadge } from "./bits";
import { CARD, INK, PHASE_ACCENT, PHASE_TEXT, TERMINAL, type VerbKind } from "./tokens";

/* ------------------------------- mapping -------------------------------- */

function verbFor(label: string): VerbKind {
  const l = label.toLowerCase();
  if (l.startsWith("building") || l.startsWith("editing") || l.startsWith("writing the build") || l.startsWith("renaming") || l.startsWith("restoring")) return "edit";
  if (l.startsWith("scoring") || l.startsWith("enhancing") || l.startsWith("analysing") || l.startsWith("updating the task") || l.startsWith("changing phase")) return "think";
  if (l.startsWith("searching")) return "search";
  if (l.startsWith("opening") || l.startsWith("fetching") || l.startsWith("checking site")) return "research";
  if (l.startsWith("reading") || l.startsWith("listing") || l.startsWith("mapping") || l.startsWith("finding") || l.startsWith("searching the code")) return "read";
  if (l.startsWith("running")) return "command";
  if (l.startsWith("checking") || l.startsWith("diagnosing") || l.startsWith("verifying")) return "check";
  return "edit";
}

function basename(path: string): string {
  const clean = path.split("/").filter(Boolean).pop() ?? path;
  return clean.length > 34 ? `${clean.slice(0, 31)}…` : clean;
}

/** Base44's past-tense collapse sentence. */
function pastTense(a: Activity, commands: TerminalCommand[]): string {
  const files = a.files.map((f) => f.path).filter(Boolean);
  if (files.length === 1) return `Updated ${files[0]}`;
  if (files.length === 2) return `Updated ${basename(files[0])} and ${basename(files[1])}`;
  if (files.length > 2) return `Updated ${basename(files[0])}, ${basename(files[1])}, and ${files.length - 2} more`;
  if (a.searches) return `Searched the web for ${a.searches} quer${a.searches === 1 ? "y" : "ies"}`;
  if (commands.length) return `Ran ${commands.length} command${commands.length === 1 ? "" : "s"}`;
  if (a.steps.length) return `Finished ${a.steps.length} step${a.steps.length === 1 ? "" : "s"}`;
  return "Finished";
}

/** The live sentence while the agent works, from the newest running step. */
function liveSentence(a: Activity): string {
  const running = [...a.steps].reverse().find((s) => s.status === "running");
  if (running) {
    if (running.path) return `${verbFor(running.label) === "edit" ? "Editing" : "Writing"} ${basename(running.path)}`;
    return running.label;
  }
  if (a.phase?.note) return a.phase.note;
  return "Working";
}

function followUps(a: Activity, plan?: { pages?: string[]; steps?: string[] }): string[] {
  const chips: string[] = [];
  for (const page of (plan?.pages ?? []).slice(0, 2)) chips.push(`Improve the ${page} page`);
  if (a.files.length) chips.push("Polish the design and spacing", "Make it look great on mobile");
  if (a.searches) chips.push("Add more detail from those sources");
  return chips.slice(0, 3);
}

/* ------------------------------ sub views -------------------------------- */

function WorkRow({ step, last }: { step: Activity["steps"][number]; last: boolean }) {
  const [open, setOpen] = useState(false);
  const detail = asText(step.input, 400) || asText(step.output, 400);
  const expandable = !!(step.input || step.output);
  const accent = step.phase ? PHASE_ACCENT[step.phase] : PHASE_ACCENT.build;
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 3 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="flex items-start gap-2.5 py-[5px]"
    >
      {step.status === "running" ? (
        <LiveDot color={accent} className="mt-[6px]" />
      ) : step.status === "error" ? (
        <AlertDot />
      ) : (
        <Check className="mt-[3px] h-3.5 w-3.5 shrink-0 text-emerald-600" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <VerbBadge kind={verbFor(step.label)} done={step.status !== "running"} />
          <span className={`truncate text-[12.5px] leading-5 ${step.status === "running" ? "font-medium text-slate-900" : INK.body}`}>
            {step.path ? basename(step.path) : step.label}
          </span>
          {step.detail && !step.path && (
            <span className={`truncate text-[11.5px] ${step.status === "running" ? INK.meta : INK.faint}`}>
              {step.detail}
            </span>
          )}
          {expandable && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="ml-auto flex shrink-0 items-center gap-0.5 rounded px-1 text-[10px] font-medium text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            >
              details
              <ChevronDown className={`h-2.5 w-2.5 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
          )}
        </div>
        <AnimatePresence initial={false}>
          {open && expandable && (
            <motion.pre
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="mt-1 max-h-44 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] leading-5 text-slate-600"
            >
              {detail || "—"}
            </motion.pre>
          )}
        </AnimatePresence>
      </div>
      {last && step.status === "running" && <Ellipsis />}
    </motion.div>
  );
}

function AlertDot() {
  return (
    <span className="mt-[5px] grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full bg-red-100">
      <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
    </span>
  );
}

function CommandBlock({ cmd, defaultOpen }: { cmd: TerminalCommand; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const failed = typeof cmd.exitCode === "number" && cmd.exitCode !== 0;
  return (
    <div className="py-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left transition-colors hover:bg-slate-50"
      >
        {open ? <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" /> : <ChevronRight className="h-3 w-3 shrink-0 text-slate-400" />}
        <TerminalIcon className={`h-3 w-3 shrink-0 ${failed ? "text-red-500" : "text-slate-400"}`} />
        <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-slate-700">{cmd.command}</code>
        {cmd.running ? (
          <span className="shrink-0 text-[10px] font-medium text-indigo-600">running…</span>
        ) : failed ? (
          <span className="shrink-0 rounded-[4px] bg-red-50 px-1.5 py-px text-[10px] font-semibold text-red-600">exit {cmd.exitCode}</span>
        ) : (
          <span className="shrink-0 rounded-[4px] bg-emerald-50 px-1.5 py-px text-[10px] font-semibold text-emerald-700">exit 0</span>
        )}
        {cmd.durationMs ? <span className="shrink-0 text-[10px] tabular-nums text-slate-400">{formatDuration(cmd.durationMs)}</span> : null}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className={`${TERMINAL} mt-1 p-2.5`}>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-[1.45] text-slate-300">
                {cmd.stdout || cmd.stderr || "(no output)"}
              </pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function PreviewStrip({ url, status, kind }: { url: string | null; status?: number | null; kind?: string }) {
  return (
    <a
      href={url ?? undefined}
      target="_blank"
      rel="noreferrer"
      className="mt-1 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 transition-colors hover:bg-emerald-50"
    >
      <span className="grid h-5 w-5 place-items-center rounded-md border border-emerald-200 bg-white text-emerald-600">
        <Globe className="h-3 w-3" />
      </span>
      <span className="min-w-0 flex-1 text-[12px] font-medium text-emerald-900">
        {kind === "node" ? "Live preview is up" : "Preview ready"}
        {status ? <span className="font-normal text-emerald-700"> · HTTP {status}</span> : null}
      </span>
      {url && <span className="max-w-40 truncate font-mono text-[10.5px] text-emerald-700">{url.replace(/^https?:\/\//, "")}</span>}
      <ExternalLink className="h-3 w-3 shrink-0 text-emerald-600" />
    </a>
  );
}

/* -------------------------------- card ----------------------------------- */

export function RunCard({
  parts,
  streaming,
  startedAt,
  projectId,
  messageId,
  onSend,
  onUndo,
  onOpenActivity,
  plan,
  title,
}: {
  parts: AnyPart[];
  streaming: boolean;
  startedAt?: number;
  projectId?: string;
  messageId?: string;
  onSend?: (text: string) => void;
  onUndo?: () => void;
  onOpenActivity?: (activity: Activity, parts: AnyPart[]) => void;
  plan?: { pages?: string[]; steps?: string[] };
  /** Optional heading for surfaces that want one (the /agent route). */
  title?: string;
}) {
  const activity = useMemo(() => collectActivity(parts, streaming), [parts, streaming]);
  const { commands } = useMemo(() => terminalFromParts(parts), [parts]);
  const preview = useMemo(() => previewFromParts(parts), [parts]);
  const summary = useMemo(() => summaryFromParts(parts), [parts]);
  const text = useMemo(
    () => parts.filter((p) => p.type === "text").map((p) => p.text).join(""),
    [parts],
  );

  const hasBody = activity.steps.length > 0 || commands.length > 0;
  const hasFirstEvent = hasBody || !!text || !!activity.phase;
  const done = !streaming;
  const [open, setOpen] = useState(!done);
  useEffect(() => {
    if (streaming) setOpen(true);
  }, [streaming]);
  const [shown, setShown] = useState(streaming ? "" : text);
  const target = useRef(text);
  target.current = text;
  useEffect(() => {
    if (!streaming) {
      setShown(text);
      return;
    }
    const t = setInterval(() => {
      setShown((cur) => {
        const full = target.current;
        if (cur.length >= full.length) return full;
        return full.slice(0, cur.length + Math.max(3, Math.ceil((full.length - cur.length) / 6)));
      });
    }, 24);
    return () => clearInterval(t);
  }, [streaming, text]);

  const rate = useServerFn(rateAgentMessage);
  const [rating, setRating] = useState<1 | -1 | null>(null);
  const submitRating = useCallback(
    async (value: 1 | -1) => {
      if (!projectId || !messageId) return;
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

  const copy = useCallback(async () => {
    const lines = [
      text,
      ...activity.files.map((f) => f.path),
      ...commands.map((c) => `$ ${c.command}`),
    ].filter(Boolean);
    await navigator.clipboard.writeText(lines.join("\n"));
    toast.success("Copied");
  }, [text, activity.files, commands]);

  const chips = useMemo(() => followUps(activity, plan), [activity, plan]);
  const anyError = activity.steps.some((s) => s.status === "error") || commands.some((c) => typeof c.exitCode === "number" && c.exitCode !== 0);
  const accent = activity.phase ? PHASE_ACCENT[activity.phase.phase] : PHASE_ACCENT.build;

  if (!hasBody && !text && !activity.phase && !title) return null;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`${CARD} overflow-hidden`}
      style={streaming ? { borderColor: `${accent}40` } : undefined}
    >
      {streaming && (
        <div className="pt-2">
          <ProgressRail indeterminate />
        </div>
      )}

      <div className="space-y-2 p-3.5">
        {title && (
          <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900">
            {streaming ? <LiveDot color={accent} /> : <Check className="h-3.5 w-3.5 text-emerald-600" />}
            {title}
          </div>
        )}

        <ThinkingLine hasFirstEvent={hasFirstEvent} streaming={streaming} startedAt={startedAt} phase={activity.phase} />

        {/* Live sentence / past-tense collapse — Base44's header line. */}
        {hasBody && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center gap-2 rounded-lg px-1 py-1 text-left"
          >
            {open ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            )}
            {streaming ? (
              <>
                <LiveDot color={accent} />
                <span className={`text-[13px] font-medium ${PHASE_TEXT[activity.phase?.phase ?? "build"]}`}>
                  {liveSentence(activity)}
                </span>
                <Ellipsis />
              </>
            ) : (
              <>
                <span className="grid h-4 w-4 shrink-0 place-items-center">
                  {anyError ? (
                    <span className="h-2 w-2 rounded-full bg-red-500" />
                  ) : (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                </span>
                <span className={`text-[13px] font-medium ${anyError ? "text-red-700" : "text-slate-900"}`}>
                  {anyError ? "Finished with issues" : pastTense(activity, commands)}
                </span>
                {activity.seconds > 0 && <Duration seconds={activity.seconds} />}
              </>
            )}
          </button>
        )}

        {/* Work rows. */}
        <AnimatePresence initial={false}>
          {open && hasBody && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="space-y-px border-l border-slate-200 pl-3.5">
                {activity.steps
                  .filter((s) => !s.parent)
                  .slice(-14)
                  .map((step, i, arr) => (
                    <WorkRow key={step.key} step={step} last={i === arr.length - 1} />
                  ))}
                {commands.map((cmd) => (
                  <CommandBlock key={cmd.id} cmd={cmd} defaultOpen={!!cmd.running || (typeof cmd.exitCode === "number" && cmd.exitCode !== 0)} />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Preview strip. */}
        {preview?.ready && preview.url && !preview.error && (
          <PreviewStrip url={preview.url} status={preview.httpStatus} kind={preview.kind} />
        )}

        {/* The agent's own answer, streamed smoothly. */}
        {shown && (
          <div className="pt-0.5">
            <p className="whitespace-pre-wrap text-[13px] leading-6 text-slate-700">{shown}</p>
          </div>
        )}

        {/* Done row: verdict, chips, actions. */}
        {done && (hasBody || text) && (
          <div className="space-y-2 border-t border-slate-100 pt-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-slate-600">
                {anyError ? (
                  <span className="flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-red-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500" /> Finished with issues
                  </span>
                ) : (
                  <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                    <Check className="h-3 w-3" /> Done
                    {activity.seconds > 0 && <span className="font-normal text-emerald-600">· {activity.seconds}s</span>}
                  </span>
                )}
                {activity.files.length > 0 && (
                  <span className="flex items-center gap-1 text-slate-500">
                    <FileCode2 className="h-3 w-3" />
                    {activity.files.length} file{activity.files.length === 1 ? "" : "s"}
                  </span>
                )}
                {activity.searches > 0 && (
                  <span className="flex items-center gap-1 text-slate-500">
                    <Search className="h-3 w-3" />
                    {activity.searches} search{activity.searches === 1 ? "" : "es"}
                  </span>
                )}
              </span>
              <div className="ml-auto flex items-center gap-1">
                {projectId && messageId && (
                  <>
                    <button
                      type="button"
                      onClick={() => submitRating(1)}
                      className={`rounded-md p-1.5 transition-colors ${rating === 1 ? "bg-emerald-50 text-emerald-600" : "text-slate-400 hover:bg-slate-100 hover:text-slate-600"}`}
                      aria-label="Good response"
                    >
                      <ThumbsUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => submitRating(-1)}
                      className={`rounded-md p-1.5 transition-colors ${rating === -1 ? "bg-red-50 text-red-600" : "text-slate-400 hover:bg-slate-100 hover:text-slate-600"}`}
                      aria-label="Bad response"
                    >
                      <ThumbsDown className="h-3 w-3" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={copy}
                  className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                  aria-label="Copy"
                >
                  <Copy className="h-3 w-3" />
                </button>
                {onUndo && (
                  <button
                    type="button"
                    onClick={onUndo}
                    className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
                  >
                    <RotateCcw className="h-3 w-3" /> Undo
                  </button>
                )}
                {onOpenActivity && (
                  <button
                    type="button"
                    onClick={() => onOpenActivity(activity, parts)}
                    className="rounded-md px-1.5 py-1 text-[11px] font-medium text-indigo-600 transition-colors hover:bg-indigo-50"
                  >
                    Full activity
                  </button>
                )}
              </div>
            </div>
            {chips.length > 0 && onSend && (
              <div className="flex flex-wrap gap-1.5">
                {chips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => onSend(chip)}
                    className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-medium text-slate-600 shadow-[0_1px_1px_rgba(15,23,42,0.04)] transition-all hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700"
                  >
                    <MessageSquarePlus className="h-3 w-3" />
                    {chip}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
