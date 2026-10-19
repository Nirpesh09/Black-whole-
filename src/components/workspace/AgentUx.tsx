// ---------------------------------------------------------------------------
// AgentUx — Replit-style agent chat UX for the Black Whole build chat.
//
//  - InlineDiff: unified diff rendered INLINE in the chat, Replit-style
//    ("--- path/to/file", "@@" hunk headers, -/+ lines) with a
//    "Show N more lines" expander for long patches.
//  - CopyMessageButton: copy the agent's message text.
//  - LiveStatusLine: streaming status text pinned above the composer while
//    the agent works ("Working — Editing files…").
//  - LiveActivityFeed: live scrolling feed of every agent step as it happens
//    ("Writing src/App.tsx..." → "Wrote src/App.tsx") — clean inline text.
//  - RunDuration: "Worked for N minutes" summary after a run completes.
//
// Everything renders from the real streamed parts via collectActivity —
// nothing is fabricated.
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Loader2,
  SquareTerminal,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { collectActivity, type AnyPart } from "@/components/agent/activity";
import { PHASE_LABEL, type AgentPhase } from "@/lib/agent-phase";

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  if (m < 60) return rest ? `${m}m ${rest}s` : `${m} minutes`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm ? `${h}h ${rm}m` : `${h} hours`;
}

// ---------------------------------------------------------------------------
// InlineDiff — unified diff rendered inline, Replit-style.
// ---------------------------------------------------------------------------

const DIFF_PREVIEW_LINES = 14;

type DiffLine = { kind: "file" | "hunk" | "add" | "del" | "ctx" | "meta"; text: string };

function parsePatch(patch: string): DiffLine[] {
  const out: DiffLine[] = [];
  for (const raw of patch.split("\n")) {
    const line = raw.replace(/\r$/, "");
    if (line.startsWith("--- ") || line.startsWith("+++ ")) out.push({ kind: "file", text: line });
    else if (line.startsWith("@@")) out.push({ kind: "hunk", text: line });
    else if (line.startsWith("+") && line.length > 1) out.push({ kind: "add", text: line });
    else if (line.startsWith("-") && line.length > 1) out.push({ kind: "del", text: line });
    else if (line.startsWith("\\")) out.push({ kind: "meta", text: line });
    else out.push({ kind: "ctx", text: line });
  }
  return out;
}

export function InlineDiff({ path, patch }: { path: string; patch: string }) {
  const [expanded, setExpanded] = useState(false);
  const lines = useMemo(() => parsePatch(patch ?? ""), [patch]);
  if (!lines.length) return null;

  const visible = expanded ? lines : lines.slice(0, DIFF_PREVIEW_LINES);
  const hidden = lines.length - visible.length;

  const lineClass = (kind: DiffLine["kind"]) =>
    kind === "add"
      ? "bg-emerald-500/10 text-emerald-800"
      : kind === "del"
        ? "bg-red-500/10 text-red-800"
        : kind === "hunk"
          ? "bg-indigo-500/10 font-semibold text-indigo-700"
          : kind === "file"
            ? "font-semibold text-slate-700"
            : kind === "meta"
              ? "italic text-slate-400"
              : "text-slate-500";

  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-slate-200">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5">
        <SquareTerminal className="h-3.5 w-3.5 text-slate-400" />
        <span className="truncate font-mono text-[11px] font-medium text-slate-600">{path}</span>
      </div>
      <pre className="overflow-x-auto bg-white px-0 py-1 font-mono text-[11px] leading-5">
        {visible.map((l, i) => (
          <div key={i} className={`whitespace-pre px-3 ${lineClass(l.kind)}`}>
            {l.text || " "}
          </div>
        ))}
      </pre>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="flex w-full items-center justify-center gap-1 border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <ChevronDown className="h-3.5 w-3.5" />
          Show {hidden} more line{hidden === 1 ? "" : "s"}
        </button>
      )}
      {expanded && lines.length > DIFF_PREVIEW_LINES && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="flex w-full items-center justify-center gap-1 border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <ChevronRight className="h-3.5 w-3.5 -rotate-90" />
          Show less
        </button>
      )}
    </div>
  );
}

/** All real file diffs for one message, rendered inline. */
export function InlineDiffs({ parts }: { parts: AnyPart[] }) {
  const activity = useMemo(() => collectActivity(parts, false), [parts]);
  const diffs = useMemo(() => activity.diffs.filter((d) => d.patch), [activity.diffs]);
  if (!diffs.length) return null;
  return (
    <div className="space-y-2">
      {diffs.map((d) => (
        <InlineDiff key={d.path} path={d.path} patch={d.patch} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// CopyMessageButton — copy the agent's message text.
// ---------------------------------------------------------------------------

export function CopyMessageButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  if (!text.trim()) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for older browsers.
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <button
      type="button"
      onClick={copy}
      title={copied ? "Copied" : "Copy message"}
      aria-label="Copy message"
      className="rounded-md p-1 text-slate-300 transition-colors hover:bg-slate-100 hover:text-slate-600"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-emerald-500" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------
// LiveStatusLine — streaming status text pinned above the composer while the
// agent works: "Working — Editing files…".
// ---------------------------------------------------------------------------

export function LiveStatusLine({ parts, busy }: { parts: AnyPart[]; busy: boolean }) {
  const activity = useMemo(() => collectActivity(parts, busy), [parts, busy]);
  if (!busy) return null;
  const phase = activity.phase?.phase as AgentPhase | undefined;
  const label = phase ? PHASE_LABEL[phase] : "Thinking";
  const runningStep = [...activity.steps].reverse().find((s) => s.status === "running");
  const detail = runningStep?.label ?? activity.phase?.note;
  return (
    <div className="flex items-center gap-2 px-1 pb-2" aria-live="polite">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500" />
      </span>
      <Brain className="h-3.5 w-3.5 text-indigo-500" />
      <span className="truncate text-[12px] font-medium text-slate-600">
        {label}
        {detail && label !== detail ? <span className="text-slate-400"> — {detail}</span> : null}
        <span className="animate-pulse">…</span>
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// RunDuration — "Worked for N minutes" after a run completes.
// ---------------------------------------------------------------------------

export function RunDuration({ startedAt }: { startedAt?: number }) {
  // Capture the settle time on mount — the run just finished.
  const [endedAt] = useState(() => Date.now());
  if (!startedAt || endedAt <= startedAt) return null;
  return (
    <span className="text-[11px] tabular-nums text-slate-400">
      Worked for {formatDuration(endedAt - startedAt)}
    </span>
  );
}

// ---------------------------------------------------------------------------
// LiveActivityFeed — live scrolling feed of every agent step.
//
// While the agent works, every step (file writes, commands, tool calls) is
// rendered as a clean inline text line the moment it arrives. No cards,
// no boxes — just the honest live stream of what the agent is doing:
//
//   ✎ Writing src/components/Hero.tsx...
//   ✓ Wrote src/components/Hero.tsx
//   ⚙ Running npm run build...
//   ✓ Build passed in 4.2s
// ---------------------------------------------------------------------------

function stepIcon(status: "running" | "done" | "error") {
  if (status === "running")
    return <Loader2 className="h-3 w-3 shrink-0 animate-spin text-indigo-500" />;
  if (status === "done") return <Check className="h-3 w-3 shrink-0 text-emerald-500" />;
  return <X className="h-3 w-3 shrink-0 text-red-500" />;
}

export function LiveActivityFeed({ parts, streaming }: { parts: AnyPart[]; streaming: boolean }) {
  const activity = useMemo(() => collectActivity(parts, streaming), [parts, streaming]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stepCount = activity.steps.length;

  // Auto-scroll to the latest step as new ones arrive.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [stepCount]);

  if (!streaming || !activity.steps.length) return null;

  return (
    <div
      ref={scrollRef}
      className="max-h-44 space-y-1 overflow-y-auto py-1 pr-1"
      aria-live="polite"
      aria-label="Live agent activity"
    >
      {activity.steps.map((step) => (
        <div key={step.key} className="flex items-start gap-2 text-[12px] leading-5">
          <span className="mt-1">{stepIcon(step.status)}</span>
          <span className="min-w-0">
            <span className={step.status === "error" ? "text-red-600" : "text-slate-600"}>
              {step.label}
            </span>
            {step.detail && <span className="ml-1 truncate text-slate-400">{step.detail}</span>}
            {step.status === "running" && <span className="animate-pulse text-slate-400">…</span>}
            {step.status === "error" && step.error && (
              <span className="ml-1 text-red-500">{step.error.slice(0, 120)}</span>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// LiveRunCards — the background run's timeline, rendered as live cards.
//
// While the agent works in the background, the poll loop mirrors the run's
// real timeline into a "data-timeline" part on the synthetic streaming
// message. Every server-side step ("Writing index.html…", "Edits applied",
// "Run complete") becomes a compact card in the chat the moment it happens:
//
//   [✎] Writing src/index.html…          <- breathing glow, spinner
//   [✓] Understood: landing page          <- settled, emerald check
//
// The newest card glows while it is the live step; settled cards fade to
// quiet. Collapsed to the last few steps with a "Show all" expander so long
// runs never bury the live step.
// ---------------------------------------------------------------------------

type TimelineEntryStatus = "start" | "running" | "done" | "error" | "paused" | "info";

type TimelineEntry = { text: string; status: TimelineEntryStatus; isLast: boolean };

function classifyTimelineLine(line: string): TimelineEntryStatus {
  const t = (line || "").trim();
  if (!t) return "info";
  if (t.startsWith("✓")) return "done";
  if (t.startsWith("✕") || t.startsWith("⚠")) return "error";
  if (t.startsWith("⏸")) return "paused";
  if (t.startsWith("▶")) return "start";
  if (t.startsWith("→") || t.startsWith("↻")) return "running";
  return "info";
}

/** Strip the status prefix so the card shows a clean human label. */
function timelineLabel(line: string): string {
  return (line || "").trim().replace(/^[✓✕⚠⏸▶→↻]\s*/, "");
}

const CARD_COLLAPSED = 5;

export function LiveRunCards({ parts, streaming }: { parts: AnyPart[]; streaming: boolean }) {
  const timelinePart = (parts ?? []).find((p) => p?.type === "data-timeline");
  const entries: string[] = timelinePart
    ? Array.isArray(timelinePart.entries)
      ? timelinePart.entries
      : []
    : [];
  const [expanded, setExpanded] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastCountRef = useRef(entries.length);

  // The newest "running" line is the live step; everything settled before it.
  const parsed: TimelineEntry[] = entries.map((text, i) => ({
    text,
    status: classifyTimelineLine(text),
    isLast: i === entries.length - 1,
  }));

  // Auto-scroll to the newest card as it arrives.
  useEffect(() => {
    if (entries.length !== lastCountRef.current) {
      lastCountRef.current = entries.length;
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    }
  }, [entries.length]);

  if (!entries.length) return null;

  const visible = expanded ? parsed : parsed.slice(-CARD_COLLAPSED);
  const hidden = parsed.length - visible.length;
  const liveStep = parsed[parsed.length - 1];

  return (
    <div className="space-y-1.5 py-0.5" aria-live="polite" aria-label="Live agent activity">
      {hidden > 0 && !expanded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="ml-1 text-[11px] font-medium text-slate-400 transition-colors hover:text-slate-600"
        >
          Show {hidden} earlier step{hidden === 1 ? "" : "s"}
        </button>
      )}
      <div
        ref={scrollRef}
        className={expanded ? "max-h-72 space-y-1.5 overflow-y-auto pr-1" : "space-y-1.5"}
      >
        <AnimatePresence initial={false}>
          {visible.map((e, i) => {
            const isLive =
              streaming &&
              e.isLast &&
              (e.status === "running" || e.status === "start" || e.status === "info");
            const settled = e.status === "done" || e.status === "error" || e.status === "paused";
            return (
              <motion.div
                key={`${i}-${e.text}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className={
                  "flex items-center gap-2.5 rounded-xl border px-3 py-2 text-[12.5px] leading-5 " +
                  (isLive
                    ? "border-indigo-400/50 bg-indigo-50/60 shadow-[0_0_0_1px_rgba(99,102,241,0.15),0_1px_10px_rgba(99,102,241,0.12)] run-card-live"
                    : settled
                      ? "border-slate-200 bg-white text-slate-500 opacity-75"
                      : "border-slate-200 bg-white text-slate-600")
                }
              >
                {/* A "running" line that is no longer the live step has
                    settled — render it done instead of a stale spinner. */}
                <span
                  className={
                    "inline-flex " +
                    (isLive && /writ|build|compos|creat|generat/i.test(e.text)
                      ? "bw-b44-building-hop"
                      : "")
                  }
                >
                  <TimelineIcon
                    status={
                      isLive
                        ? "running"
                        : e.isLast
                          ? e.status
                          : e.status === "running"
                            ? "done"
                            : e.status
                    }
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={
                      e.status === "error"
                        ? "text-red-600"
                        : isLive
                          ? "bw-b44-shimmer-text font-medium"
                          : ""
                    }
                  >
                    {timelineLabel(e.text)}
                  </span>
                  {isLive && (
                    <span className="ml-0.5 inline-block animate-pulse text-slate-400">…</span>
                  )}
                </span>
                {isLive && (
                  <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-indigo-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 bw-b44-pulse-fade" />
                    Live
                  </span>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      {expanded && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="ml-1 text-[11px] font-medium text-slate-400 transition-colors hover:text-slate-600"
        >
          Show less
        </button>
      )}
      {/* Screen-reader + no-JS-friendly honest fallback: the full timeline. */}
      <span className="sr-only">{entries.join("\\n")}</span>
    </div>
  );
}

function TimelineIcon({ status }: { status: TimelineEntryStatus }) {
  if (status === "running")
    return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-500" />;
  if (status === "done") return <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />;
  if (status === "error") return <X className="h-3.5 w-3.5 shrink-0 text-red-500" />;
  if (status === "paused")
    return <SquareTerminal className="h-3.5 w-3.5 shrink-0 text-amber-500" />;
  if (status === "start") return <Brain className="h-3.5 w-3.5 shrink-0 text-indigo-400" />;
  return <Check className="h-3.5 w-3.5 shrink-0 text-slate-300" />;
}

// ---------------------------------------------------------------------------
// FloatingTasksCard — the agent's real task list, floating above the prompt
// bar as a transparent glass card.
//
// Data is the REAL agent state: the `update_tasks` tool writes a data-tasks
// part ({ tasks: [{ title, status, note }] }) on every change, and this
// component renders the latest one. As the agent closes each task, the title
// gets cut with a smooth animated strikethrough; running tasks breathe.
//
// The card collapses into a thin strip (a single glassy line above the
// prompt bar) with buttons both ways — collapse up on the card, expand
// down on the strip. State persists across reloads per project.
// ---------------------------------------------------------------------------

export type AgentTaskStatus = "pending" | "running" | "done" | "failed" | "skipped";
export type AgentTask = { title: string; status: AgentTaskStatus; note?: string | null };

const TASKS_COLLAPSE_KEY = (projectId: string) => `bw-taskbar-collapsed:${projectId}`;

function TaskStatusIcon({ status }: { status: AgentTaskStatus }) {
  switch (status) {
    case "running":
      return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-500" />;
    case "done":
      return <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />;
    case "failed":
      return <X className="h-3.5 w-3.5 shrink-0 text-red-500" />;
    case "skipped":
      return <SquareTerminal className="h-3.5 w-3.5 shrink-0 text-slate-400" />;
    default:
      return <span className="h-3.5 w-3.5 shrink-0 rounded-full border-[1.5px] border-slate-300" />;
  }
}

/** One task row with the smooth animated strikethrough on completion. */
function TaskRow({ task }: { task: AgentTask }) {
  const cut = task.status === "done" || task.status === "skipped";
  const running = task.status === "running";
  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={
        "flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] leading-5 transition-colors " +
        (running ? "bg-indigo-50/80" : "")
      }
    >
      <TaskStatusIcon status={task.status} />
      <span className="relative min-w-0 flex-1">
        <span
          className={
            "transition-colors duration-500 " +
            (cut ? "text-slate-400" : running ? "font-medium text-slate-700" : "text-slate-600")
          }
        >
          {task.title}
        </span>
        {/* The smooth cut: a line that draws itself left→right when done. */}
        <span
          aria-hidden
          className={
            "absolute left-0 top-1/2 h-[1.5px] w-full origin-left bg-slate-400 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] " +
            (cut ? "scale-x-100" : "scale-x-0")
          }
        />
        {task.note && (
          <span className="ml-1.5 truncate text-[11px] text-slate-400">{task.note}</span>
        )}
      </span>
    </motion.li>
  );
}

export function FloatingTasksCard({
  tasks,
  busy,
  projectId,
}: {
  tasks: AgentTask[];
  busy: boolean;
  projectId: string;
}) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(TASKS_COLLAPSE_KEY(projectId)) === "1";
    } catch {
      return false;
    }
  });

  const toggle = (next: boolean) => {
    setCollapsed(next);
    try {
      localStorage.setItem(TASKS_COLLAPSE_KEY(projectId), next ? "1" : "0");
    } catch {
      /* storage unavailable — session-only collapse is fine */
    }
  };

  const doneCount = tasks.filter((t) => t.status === "done").length;
  const closedCount = tasks.filter((t) => t.status !== "pending" && t.status !== "running").length;
  const pct = tasks.length ? Math.round((closedCount / tasks.length) * 100) : 0;
  const runningTask = tasks.find((t) => t.status === "running");

  // Hide once the run has settled and everything is genuinely closed.
  if (!tasks.length) return null;

  const progressLabel = `${doneCount}/${tasks.length} done`;

  return (
    <AnimatePresence initial={false}>
      {collapsed ? (
        <motion.div
          key="strip"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="flex items-center justify-center"
        >
          <div className="task-glass flex max-w-full items-center gap-2 rounded-full border border-slate-200/70 bg-white/60 px-3 py-1 shadow-sm shadow-slate-900/5 backdrop-blur-xl">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center">
              {busy && runningTask ? (
                <Loader2 className="h-3 w-3 animate-spin text-indigo-500" />
              ) : (
                <Check className="h-3 w-3 text-emerald-500" />
              )}
            </span>
            <span className="truncate text-[11.5px] font-medium text-slate-600">
              {runningTask ? runningTask.title : `${closedCount}/${tasks.length} tasks closed`}
              <span className="ml-1.5 font-normal text-slate-400">({progressLabel})</span>
            </span>
            <button
              type="button"
              onClick={() => toggle(false)}
              aria-label="Expand task list"
              title="Show the task list"
              className="ml-1 shrink-0 rounded-full p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.div>
      ) : (
        <motion.div
          key="card"
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.98 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto w-full max-w-2xl"
        >
          <div className="task-glass rounded-2xl border border-slate-200/70 bg-white/55 p-2.5 shadow-lg shadow-slate-900/5 backdrop-blur-xl">
            <div className="mb-1.5 flex items-center gap-2 px-1.5">
              <Brain className="h-3.5 w-3.5 text-indigo-400" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Agent tasks
              </span>
              <span className="text-[11px] font-medium tabular-nums text-slate-400">
                {progressLabel} · {pct}%
              </span>
              {/* Tiny progress track under the header */}
              <span className="ml-auto h-1 w-14 overflow-hidden rounded-full bg-slate-200/80">
                <span
                  className="block h-full rounded-full bg-gradient-to-r from-indigo-400 to-emerald-400 transition-all duration-700"
                  style={{ width: `${pct}%` }}
                />
              </span>
              <button
                type="button"
                onClick={() => toggle(true)}
                aria-label="Collapse task list"
                title="Collapse to a strip"
                className="shrink-0 rounded-full p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
              >
                <ChevronDown className="h-3.5 w-3.5 rotate-180" />
              </button>
            </div>
            <ul className="max-h-40 space-y-0.5 overflow-y-auto pr-0.5">
              {tasks.map((t, i) => (
                <TaskRow key={`${i}-${t.title}`} task={t} />
              ))}
            </ul>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
