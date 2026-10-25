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
import { WorkingMark } from "@/components/agent/WorkingMark";
import { Button } from "@/components/ui/button";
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
      ? "bg-foreground/10 text-foreground"
      : kind === "del"
        ? "bg-red-400/10 text-foreground"
        : kind === "hunk"
          ? "bg-muted font-semibold text-muted-foreground"
          : kind === "file"
            ? "font-semibold text-muted-foreground"
            : kind === "meta"
              ? "italic text-muted-foreground"
              : "text-muted-foreground";

  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-border">
      <div className="flex items-center gap-2 border-b border-border bg-zinc-950 px-3 py-1.5">
        <SquareTerminal className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="truncate font-mono text-[11px] font-medium text-muted-foreground">{path}</span>
      </div>
      <pre className="overflow-x-auto bg-background px-0 py-1 font-mono text-[11px] leading-5">
        {visible.map((l, i) => (
          <div key={i} className={`whitespace-pre px-3 ${lineClass(l.kind)}`}>
            {l.text || " "}
          </div>
        ))}
      </pre>
      {hidden > 0 && (
        <Button variant="ghost"
          type="button"
          onClick={() => setExpanded(true)}
          className="flex w-full items-center justify-center gap-1 border-t border-border bg-zinc-950 px-3 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-zinc-900 hover:text-muted-foreground"
        >
          <ChevronDown className="h-3.5 w-3.5" />
          Show {hidden} more line{hidden === 1 ? "" : "s"}
        </Button>
      )}
      {expanded && lines.length > DIFF_PREVIEW_LINES && (
        <Button variant="ghost"
          type="button"
          onClick={() => setExpanded(false)}
          className="flex w-full items-center justify-center gap-1 border-t border-border bg-zinc-950 px-3 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-zinc-900 hover:text-muted-foreground"
        >
          <ChevronRight className="h-3.5 w-3.5 -rotate-90" />
          Show less
        </Button>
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
    <Button variant="ghost"
      type="button"
      onClick={copy}
      title={copied ? "Copied" : "Copy message"}
      aria-label="Copy message"
      className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-muted-foreground"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-foreground" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
    </Button>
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
      <WorkingMark active className="agent-working-mark-small" />
      <span className="truncate text-[12px] font-medium text-muted-foreground">
        {label}
        {detail && label !== detail ? <span className="text-muted-foreground"> — {detail}</span> : null}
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
    <span className="text-[11px] tabular-nums text-muted-foreground">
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
    return <Loader2 className="h-3 w-3 shrink-0 animate-spin text-muted-foreground" />;
  if (status === "done") return <Check className="h-3 w-3 shrink-0 text-foreground" />;
  return <X className="h-3 w-3 shrink-0 text-foreground" />;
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
            <span className={step.status === "error" ? "text-foreground" : "text-muted-foreground"}>
              {step.label}
            </span>
            {step.detail && <span className="ml-1 truncate text-muted-foreground">{step.detail}</span>}
            {step.status === "running" && <span className="animate-pulse text-muted-foreground">…</span>}
            {step.status === "error" && step.error && (
              <span className="ml-1 text-foreground">{step.error.slice(0, 120)}</span>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// LiveRunCards — the background run's steps as a black vertical timeline.
//
// Steps stack one by one down a hairline rail on the left, each with its own
// node on the line. The live step breathes (a soft ping on its node) while
// it runs. When the run settles, the whole timeline pulls up into one
// summary header row ("Steps · N steps") that the user can pull down or up
// again — the agent's own closing summary renders below it as plain text.
// No cards, no colour washes: pure black, hairline white, zinc text.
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

/** Strip the status prefix so the step shows a clean human label. */
function timelineLabel(line: string): string {
  return (line || "").trim().replace(/^[✓✕⚠⏸▶→↻]\s*/, "");
}

export function LiveRunCards({ parts, streaming }: { parts: AnyPart[]; streaming: boolean }) {
  const timelinePart = (parts ?? []).find((p) => p?.type === "data-timeline");
  const entries: string[] = timelinePart
    ? Array.isArray(timelinePart.entries)
      ? timelinePart.entries
      : []
    : [];
  const [open, setOpen] = useState(true);
  const [userToggled, setUserToggled] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Open while the agent works; pulls up into the summary the moment the
  // run settles — unless the user toggled it themselves, never overridden.
  useEffect(() => {
    if (!userToggled) setOpen(streaming);
  }, [streaming, userToggled]);

  // Keep the newest step in view as steps arrive.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && open) el.scrollTop = el.scrollHeight;
  }, [entries.length, open]);

  if (!entries.length) return null;

  const parsed: TimelineEntry[] = entries.map((text, i) => ({
    text,
    status: classifyTimelineLine(text),
    isLast: i === entries.length - 1,
  }));
  const errored = parsed.some((e) => e.status === "error");

  const toggle = () => {
    setUserToggled(true);
    setOpen((v) => !v);
  };

  return (
    <div className="agent-background-steps py-0.5" aria-live="polite" aria-label="Agent steps">
      <Button variant="ghost"
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="group flex items-center gap-2 py-1 text-left"
      >
        {streaming ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
        ) : errored ? (
          <X className="h-3.5 w-3.5 shrink-0 text-foreground" />
        ) : (
          <Check className="h-3.5 w-3.5 shrink-0 text-foreground" />
        )}
        <span className="text-[12px] font-medium text-muted-foreground group-hover:text-muted-foreground">
          {streaming ? "Working" : errored ? "Finished with an issue" : "Steps"} · {entries.length}{" "}
          step{entries.length === 1 ? "" : "s"}
        </span>
        <span className="text-muted-foreground transition-transform group-hover:text-muted-foreground">
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </span>
      </Button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div
              ref={scrollRef}
              className="relative ml-[6px] max-h-72 overflow-y-auto border-l border-border py-1"
            >
              {parsed.map((e, i) => {
                const isLive =
                  streaming &&
                  e.isLast &&
                  (e.status === "running" || e.status === "start" || e.status === "info");
                // A "running" line that is no longer the live step has settled.
                const nodeStatus: TimelineEntryStatus = isLive
                  ? "running"
                  : e.isLast
                    ? e.status
                    : e.status === "running"
                      ? "done"
                      : e.status;
                return (
                  <motion.div
                    key={`${i}-${e.text}`}
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="relative flex items-start py-1 pl-4 pr-2 text-[12.5px] leading-5"
                  >
                    <span className="absolute -left-[7px] top-[6px] flex h-[13px] w-[13px] items-center justify-center rounded-full bg-background">
                      {isLive ? (
                        <span className="relative flex h-2 w-2">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-foreground opacity-60" />
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-foreground" />
                        </span>
                      ) : (
                        <TimelineNode status={nodeStatus} />
                      )}
                    </span>
                    <span
                      className={`min-w-0 break-words ${
                        e.status === "error"
                          ? "text-foreground"
                          : isLive
                            ? "font-medium text-muted-foreground"
                            : "text-muted-foreground"
                      }`}
                    >
                      {timelineLabel(e.text)}
                      {isLive && <span className="ml-0.5 animate-pulse text-muted-foreground">…</span>}
                    </span>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Screen-reader + no-JS-friendly honest fallback: the full timeline. */}
      <span className="sr-only">{entries.join("\n")}</span>
    </div>
  );
}

/**
 * SettledStepsSummary — the completed run's steps, pulled up into one row.
 *
 * The live timeline only exists on the synthetic streaming message; once a
 * run settles, the chat reloads the persisted message, whose parts carry the
 * same real steps via collectActivity. This renders them exactly as the spec
 * asks: one collapsed "Steps · N steps" row the user can pull down or up,
 * above the agent's own summary text.
 */
export function SettledStepsSummary({ parts }: { parts: AnyPart[] }) {
  const activity = useMemo(() => collectActivity(parts, false), [parts]);
  const [open, setOpen] = useState(false);
  const steps = activity.steps;
  if (!steps.length) return null;
  const errored = steps.some((s) => s.status === "error");
  return (
    <div className="agent-settled-steps py-0.5" aria-label="Run steps">
      <Button variant="ghost"
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="group flex items-center gap-2 py-1 text-left"
      >
        {errored ? (
          <X className="h-3.5 w-3.5 shrink-0 text-foreground" />
        ) : (
          <Check className="h-3.5 w-3.5 shrink-0 text-foreground" />
        )}
        <span className="text-[12px] font-medium text-muted-foreground group-hover:text-muted-foreground">
          {errored ? "Finished with an issue" : "Steps"} · {steps.length} step
          {steps.length === 1 ? "" : "s"}
        </span>
        <span className="text-muted-foreground transition-transform group-hover:text-muted-foreground">
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </span>
      </Button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="relative ml-[6px] max-h-72 overflow-y-auto border-l border-border py-1">
              {steps.map((step) => (
                <div
                  key={step.key}
                  className="relative flex items-start py-1 pl-4 pr-2 text-[12.5px] leading-5"
                >
                  <span className="absolute -left-[7px] top-[6px] flex h-[13px] w-[13px] items-center justify-center rounded-full bg-background">
                    {step.status === "done" ? (
                      <Check className="h-[11px] w-[11px] text-foreground" />
                    ) : step.status === "error" ? (
                      <X className="h-[11px] w-[11px] text-foreground" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className={step.status === "error" ? "text-foreground" : "text-muted-foreground"}>
                      {step.label}
                    </span>
                    {step.detail && (
                      <span className="ml-1 truncate text-muted-foreground">{step.detail}</span>
                    )}
                    {step.status === "error" && step.error && (
                      <span className="ml-1 text-foreground">{step.error.slice(0, 120)}</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TimelineNode({ status }: { status: TimelineEntryStatus }) {
  if (status === "running")
    return <Loader2 className="h-[11px] w-[11px] animate-spin text-muted-foreground" />;
  if (status === "done") return <Check className="h-[11px] w-[11px] text-foreground" />;
  if (status === "error") return <X className="h-[11px] w-[11px] text-foreground" />;
  if (status === "paused") return <SquareTerminal className="h-[11px] w-[11px] text-foreground" />;
  if (status === "start") return <Brain className="h-[11px] w-[11px] text-muted-foreground" />;
  return <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />;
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
      return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />;
    case "done":
      return <Check className="h-3.5 w-3.5 shrink-0 text-foreground" />;
    case "failed":
      return <X className="h-3.5 w-3.5 shrink-0 text-foreground" />;
    case "skipped":
      return <SquareTerminal className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />;
    default:
      return <span className="h-3.5 w-3.5 shrink-0 rounded-full border-[1.5px] border-zinc-600" />;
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
        (running ? "bg-muted" : "")
      }
    >
      <TaskStatusIcon status={task.status} />
      <span className="relative min-w-0 flex-1">
        <span
          className={
            "transition-colors duration-500 " +
            (cut ? "text-muted-foreground" : running ? "font-medium text-muted-foreground" : "text-muted-foreground")
          }
        >
          {task.title}
        </span>
        {/* The smooth cut: a line that draws itself left→right when done. */}
        <span
          aria-hidden
          className={
            "absolute left-0 top-1/2 h-[1.5px] w-full origin-left bg-muted-foreground transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] " +
            (cut ? "scale-x-100" : "scale-x-0")
          }
        />
        {task.note && (
          <span className="ml-1.5 truncate text-[11px] text-muted-foreground">{task.note}</span>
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
          <div className="agent-task-surface flex max-w-full items-center gap-2 rounded-full border border-border bg-muted px-3 py-1 backdrop-blur-xl">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center">
              {busy && runningTask ? (
                <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
              ) : (
                <Check className="h-3 w-3 text-foreground" />
              )}
            </span>
            <span className="truncate text-[11.5px] font-medium text-muted-foreground">
              {runningTask ? runningTask.title : `${closedCount}/${tasks.length} tasks closed`}
              <span className="ml-1.5 font-normal text-muted-foreground">({progressLabel})</span>
            </span>
            <Button variant="ghost"
              type="button"
              onClick={() => toggle(false)}
              aria-label="Expand task list"
              title="Show the task list"
              className="ml-1 shrink-0 rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-muted-foreground"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </Button>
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
          <div className="agent-task-surface rounded-lg border border-border bg-muted p-2.5">
            <div className="mb-1.5 flex items-center gap-2 px-1.5">
              <Brain className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Agent tasks
              </span>
              <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                {progressLabel} · {pct}%
              </span>
              {/* Tiny progress track under the header */}
              <span className="ml-auto h-1 w-14 overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full rounded-full bg-foreground transition-all duration-700"
                  style={{ width: `${pct}%` }}
                />
              </span>
              <Button variant="ghost"
                type="button"
                onClick={() => toggle(true)}
                aria-label="Collapse task list"
                title="Collapse to a strip"
                className="shrink-0 rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-muted-foreground"
              >
                <ChevronDown className="h-3.5 w-3.5 rotate-180" />
              </Button>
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
