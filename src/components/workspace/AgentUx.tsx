// ---------------------------------------------------------------------------
// AgentUx — premium agent chat UX for the Black Whole build chat.
//
// An original monochrome system built to the quality bar of Replit Agent
// and Base44 Agent (observed live, Oct 2026; no proprietary code or assets):
//
//  - InlineDiff: unified diff inline in the chat with a stats chip
//    ("+12 −4"), monochrome add/del washes and a smooth expander.
//  - CopyMessageButton: copy the agent's message text.
//  - LiveStatusLine: orbit mark + shimmer phase label + live step chip
//    pinned above the composer while the agent works.
//  - LiveActivityFeed: live scrolling feed of every agent step.
//  - LiveRunCards / SettledStepsSummary: the run's steps as a timeline with
//    an animated gradient rail, spinner→drawn-check node morphs, a live
//    elapsed timer and human phrasing ("Wrote src/App.tsx", not codes).
//  - FloatingTasksCard: glass task list with gradient progress + glow head.
//
// Everything renders from the real streamed parts via collectActivity —
// nothing is fabricated.
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Brain,
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  X,
  SquareTerminal,
  GraduationCap,
  ImageIcon,
  ExternalLink,
  Sparkles,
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
// Primitives — the shared motion vocabulary of the run experience.
// ---------------------------------------------------------------------------

/** A check that draws itself in, Base44-style. */
export function CheckDraw({
  className = "",
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={`agent-check-draw shrink-0 ${className}`}
      style={style}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.2 8.6l3.4 3.4L12.9 5.1"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** One node of the run: orbit spinner while running, drawn check when done. */
function StepNode({
  status,
}: {
  status: "running" | "done" | "error" | "idle";
}) {
  if (status === "running")
    return <WorkingMark active className="agent-working-mark-small" />;
  if (status === "done")
    return <CheckDraw className="h-3.5 w-3.5 text-foreground" />;
  if (status === "error") return <X className="h-3.5 w-3.5 shrink-0 text-foreground" />;
  return <span className="h-1.5 w-1.5 rounded-full border border-zinc-500 bg-transparent" />;
}

/** Live elapsed timer, ticking every second while the run is live. */
function useElapsed(active: boolean): number | null {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return active ? now - start : null;
}

function LiveChip({ steps, elapsed }: { steps: number; elapsed: number | null }) {
  return (
    <span className="agent-live-chip" data-live="true">
      {steps} step{steps === 1 ? "" : "s"}
      {elapsed != null ? ` · ${formatDuration(elapsed)}` : ""}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Human phrasing — raw server lines become warm, specific step text.
// ---------------------------------------------------------------------------

function humanize(raw: string): string {
  let t = (raw || "").trim().replace(/^[✓✕⚠⏸▶→↻]\s*/, "");
  const rules: [RegExp, string | ((matched: string) => string)][] = [
    [/^Understood:\s*\w+/i, "Understood the request"],
    [/^Agent started — working in background$/i, "Started working"],
    [/^Agent started.*background$/i, "Started working"],
    [/^Finished — (\d+) files? changed · (\d+) commands?$/i, (matched) => {
      const parts = matched.match(/(\d+)/g) ?? ["0", "0"];
      const [f, c] = parts;
      return `Finished the pass · ${f} file${f === "1" ? "" : "s"} touched · ${c} command${c === "1" ? "" : "s"}`;
    }],
    [/^Finished.*files? changed.*commands?/i, "Finished the pass"],
    [/^Reviewing the brief…?$/i, "Reviewing the brief"],
    [/^Running propose_plan…?$/i, "Planning the approach"],
    [/^Updating the task list…?$/i, "Laying out the task list"],
    [/^Building the site…?$/i, "Building the site"],
    [/^Uploading to the sandbox…?$/i, "Preparing the sandbox"],
    [/^Deploying.*preview…?$/i, "Deploying the preview"],
  ];
  for (const [re, to] of rules) {
    const matched = t.match(re);
    if (matched) {
      t = typeof to === "function" ? to(t) : t.replace(re, to);
      break;
    }
  }
  t = t.replace(/…+$/, "");
  return t;
}

// ---------------------------------------------------------------------------
// InlineDiff — unified diff rendered inline, with a stats chip.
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
  // Reveal the lines in sequence the first time this diff appears.
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setRevealed(true), 20);
    return () => clearTimeout(t);
  }, []);
  const hidden = lines.length - visible.length;
  const adds = lines.filter((l) => l.kind === "add").length;
  const dels = lines.filter((l) => l.kind === "del").length;

  const lineClass = (kind: DiffLine["kind"]) =>
    kind === "add"
      ? "bg-foreground/[0.07] text-foreground"
      : kind === "del"
        ? "bg-foreground/[0.03] text-muted-foreground line-through decoration-foreground/20"
        : kind === "hunk"
          ? "text-[10.5px] font-medium text-muted-foreground/70"
          : kind === "file"
            ? "font-semibold text-muted-foreground"
            : kind === "meta"
              ? "italic text-muted-foreground/60"
              : "text-muted-foreground/80";

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-border shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div className="flex items-center gap-2 border-b border-border bg-muted/60 px-3 py-1.5">
        <SquareTerminal className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="truncate font-mono text-[11px] font-medium text-foreground">{path}</span>
        <span className="ml-auto flex shrink-0 items-center gap-1 font-mono text-[10.5px] font-semibold tabular-nums">
          <span className="text-foreground">+{adds}</span>
          <span className="text-muted-foreground/60">−{dels}</span>
        </span>
      </div>
      <pre className="overflow-x-auto bg-background py-1 font-mono text-[11px] leading-5">
        {visible.map((l, i) => (
          <div
            key={i}
            className={`agent-diff-line whitespace-pre px-3 ${lineClass(l.kind)}`}
            style={revealed ? { animationDelay: `${Math.min(i * 22, 420)}ms` } : { animation: "none" }}
          >
            {l.text || " "}
          </div>
        ))}
      </pre>
      {hidden > 0 && (
        <Button variant="ghost"
          type="button"
          onClick={() => setExpanded(true)}
          className="flex w-full items-center justify-center gap-1 border-t border-border bg-muted/40 px-3 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronDown className="h-3.5 w-3.5" />
          Show {hidden} more line{hidden === 1 ? "" : "s"}
        </Button>
      )}
      {expanded && lines.length > DIFF_PREVIEW_LINES && (
        <Button variant="ghost"
          type="button"
          onClick={() => setExpanded(false)}
          className="flex w-full items-center justify-center gap-1 border-t border-border bg-muted/40 px-3 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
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
      className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {copied ? (
        <CheckDraw className="h-3.5 w-3.5 text-foreground" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// LiveStatusLine — streaming status pinned above the composer.
// ---------------------------------------------------------------------------

export function LiveStatusLine({ parts, busy }: { parts: AnyPart[]; busy: boolean }) {
  const activity = useMemo(() => collectActivity(parts, busy), [parts, busy]);
  const elapsed = useElapsed(busy);
  if (!busy) return null;
  const phase = activity.phase?.phase as AgentPhase | undefined;
  const label = phase ? PHASE_LABEL[phase] : "Thinking";
  const runningStep = [...activity.steps].reverse().find((s) => s.status === "running");
  const detail = runningStep?.label ?? activity.phase?.note;
  return (
    <div className="flex items-center gap-2.5 px-1 pb-2" aria-live="polite">
      <WorkingMark active className="agent-working-mark-small" />
      <span className="agent-live-label truncate text-[12.5px] font-semibold">
        {label}
        {detail && label !== detail ? ` — ${detail}` : ""}
      </span>
      <LiveChip steps={activity.steps.length} elapsed={elapsed} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// RunDuration — "Worked for N minutes" after a run completes.
// ---------------------------------------------------------------------------

export function RunDuration({ startedAt }: { startedAt?: number }) {
  const [endedAt] = useState(() => Date.now());
  if (!startedAt || endedAt <= startedAt) return null;
  return (
    <span className="flex items-center gap-1 text-[11px] font-medium tabular-nums text-muted-foreground">
      <CheckDraw className="h-3 w-3 text-foreground" />
      Worked for {formatDuration(endedAt - startedAt)}
    </span>
  );
}

// ---------------------------------------------------------------------------
// LiveActivityFeed — live scrolling feed of every agent step.
// ---------------------------------------------------------------------------

export function LiveActivityFeed({ parts, streaming }: { parts: AnyPart[]; streaming: boolean }) {
  const activity = useMemo(() => collectActivity(parts, streaming), [parts, streaming]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [activity.steps.length]);

  return (
    <div
      ref={scrollRef}
      className="max-h-44 space-y-1 overflow-y-auto py-1 pr-1"
      aria-live="polite"
      aria-label="Live agent activity"
    >
      {activity.steps.map((step) => (
        <div key={step.key} className="flex items-start gap-2 text-[12.5px] leading-5">
          <span className="mt-0.5">
            <StepNode status={step.status === "running" ? "running" : step.status === "error" ? "error" : "done"} />
          </span>
          <span className="min-w-0">
            <span className={step.status === "error" ? "font-medium text-foreground" : "text-muted-foreground"}>
              {step.label}
            </span>
            {step.detail && <span className="ml-1 truncate text-muted-foreground/70">{step.detail}</span>}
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
// LiveRunCards — the background run's steps as a premium vertical timeline.
// ---------------------------------------------------------------------------

type TimelineEntryStatus = "start" | "running" | "done" | "error" | "paused" | "info";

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
  const elapsed = useElapsed(streaming);

  useEffect(() => {
    if (!userToggled) setOpen(streaming);
  }, [streaming, userToggled]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && open) el.scrollTop = el.scrollHeight;
  }, [entries.length, open]);

  if (!entries.length) return null;

  const parsed = entries.map((text) => ({
    text,
    status: classifyTimelineLine(text),
  }));
  const errored = parsed.some((e) => e.status === "error");
  const doneCount = parsed.filter((e) => e.status === "done").length;

  const toggle = () => {
    setUserToggled(true);
    setOpen((v) => !v);
  };

  return (
    <div className="py-0.5" aria-live="polite" aria-label="Agent steps">
      <Button variant="ghost"
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="group flex h-auto items-center gap-2.5 px-0 py-1.5 text-left"
      >
        {streaming ? (
          <WorkingMark active className="agent-working-mark-small" />
        ) : errored ? (
          <X className="h-3.5 w-3.5 shrink-0 text-foreground" />
        ) : (
          <CheckDraw className="h-3.5 w-3.5 text-foreground" />
        )}
        {streaming ? (
          <span className="agent-live-label text-[12.5px] font-semibold">Working</span>
        ) : (
          <span className="text-[12.5px] font-semibold text-foreground">
            {errored ? "Finished with an issue" : "All steps complete"}
          </span>
        )}
        <LiveChip steps={entries.length} elapsed={elapsed} />
        {!streaming && doneCount > 0 && (
          <span className="hidden text-[11px] text-muted-foreground sm:inline">
            {doneCount} verified
          </span>
        )}
        <span className="ml-1 text-muted-foreground transition-transform group-hover:text-foreground">
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </span>
      </Button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div
              ref={scrollRef}
              className="agent-rail ml-[7px] max-h-72 overflow-y-auto py-1"
            >
              {parsed.map((e, i) => {
                const isLast = i === parsed.length - 1;
                const isLive = streaming && isLast && e.status !== "done" && e.status !== "error";
                const nodeStatus: "running" | "done" | "error" | "idle" = isLive
                  ? "running"
                  : e.status === "error"
                    ? "error"
                    : e.status === "done" || !streaming || !isLast
                      ? "done"
                      : "idle";
                const label = humanize(e.text);
                return (
                  <motion.div
                    key={`${i}-${e.text}`}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="relative flex items-start gap-2.5 py-1 pl-4 pr-2 text-[12.5px] leading-5"
                  >
                    <span className="absolute -left-[7px] top-[5px] flex h-4 w-4 items-center justify-center rounded-full bg-background">
                      <StepNode status={nodeStatus} />
                    </span>
                    <span
                      className={
                        e.status === "error"
                          ? "min-w-0 break-words font-medium text-foreground"
                          : isLive
                            ? "min-w-0 break-words font-medium text-foreground"
                            : "min-w-0 break-words text-muted-foreground"
                      }
                    >
                      {label}
                      {isLive && (
                        <span className="agent-caret ml-0.5 align-[-1px]" aria-hidden />
                      )}
                    </span>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <span className="sr-only">{entries.join("\n")}</span>
    </div>
  );
}

/**
 * SettledStepsSummary — the completed run's steps, pulled up into one row.
 */
export function SettledStepsSummary({ parts }: { parts: AnyPart[] }) {
  const activity = useMemo(() => collectActivity(parts, false), [parts]);
  const [open, setOpen] = useState(false);
  const steps = activity.steps;
  if (!steps.length) return null;
  const errored = steps.some((s) => s.status === "error");
  return (
    <div className="py-0.5" aria-label="Run steps">
      <Button variant="ghost"
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="group flex h-auto items-center gap-2.5 px-0 py-1.5 text-left"
      >
        {errored ? (
          <X className="h-3.5 w-3.5 shrink-0 text-foreground" />
        ) : (
          <CheckDraw className="h-3.5 w-3.5 text-foreground" />
        )}
        <span className="text-[12.5px] font-semibold text-foreground">
          {errored ? "Finished with an issue" : "All steps complete"}
        </span>
        <span className="agent-live-chip" data-live="false">
          {steps.length} step{steps.length === 1 ? "" : "s"}
        </span>
        <span className="ml-1 text-muted-foreground transition-transform group-hover:text-foreground">
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </span>
      </Button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="agent-rail ml-[7px] max-h-72 overflow-y-auto py-1">
              {steps.map((step) => (
                <div
                  key={step.key}
                  className="relative flex items-start gap-2.5 py-1 pl-4 pr-2 text-[12.5px] leading-5"
                >
                  <span className="absolute -left-[7px] top-[5px] flex h-4 w-4 items-center justify-center rounded-full bg-background">
                    <StepNode status={step.status === "error" ? "error" : "done"} />
                  </span>
                  <span className="min-w-0 break-words text-muted-foreground">
                    {step.label}
                    {step.detail && (
                      <span className="ml-1 text-muted-foreground/70">{step.detail}</span>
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

// ---------------------------------------------------------------------------
// FloatingTasksCard — the agent's real task list as a glass card.
// ---------------------------------------------------------------------------

export type AgentTaskStatus = "pending" | "running" | "done" | "failed" | "skipped";
export type AgentTask = { title: string; status: AgentTaskStatus; note?: string | null };

const TASKS_COLLAPSE_KEY = (projectId: string) => `bw-taskbar-collapsed:${projectId}`;

function TaskStatusIcon({ status }: { status: AgentTaskStatus }) {
  switch (status) {
    case "running":
      return <WorkingMark active className="agent-working-mark-small" />;
    case "done":
      return <CheckDraw className="h-3.5 w-3.5 text-foreground" />;
    case "failed":
      return <X className="h-3.5 w-3.5 shrink-0 text-foreground" />;
    case "skipped":
      return <SquareTerminal className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />;
    default:
      return <span className="h-3 w-3 shrink-0 rounded-full border-[1.5px] border-zinc-500" />;
  }
}

/** CountUp — the percentage ticks to its new value instead of jumping. */
function CountUp({ value, duration = 420 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  useEffect(() => {
    const from = fromRef.current;
    if (from === value) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(from + (value - from) * eased));
      if (k < 1) raf = requestAnimationFrame(step);
      else fromRef.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <span className="tabular-nums">{shown}</span>;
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
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={
        "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] leading-5 transition-colors " +
        (running ? "bg-foreground/[0.06]" : "hover:bg-foreground/[0.03]")
      }
    >
      <TaskStatusIcon status={task.status} />
      <span className="relative min-w-0 flex-1">
        <span
          className={
            "transition-colors duration-500 " +
            (cut
              ? "text-muted-foreground"
              : running
                ? "agent-live-label font-semibold"
                : "text-foreground/90")
          }
        >
          {task.title}
        </span>
        <span
          aria-hidden
          className={
            "absolute left-0 top-1/2 h-[1.5px] w-full origin-left bg-foreground/50 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] " +
            (cut ? "scale-x-100" : "scale-x-0")
          }
        />
        {task.note && (
          <span className="ml-1.5 truncate text-[11px] text-muted-foreground/70">{task.note}</span>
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
          <div className="agent-glass flex max-w-full items-center gap-2.5 rounded-full px-3.5 py-1.5">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center">
              {busy && runningTask ? (
                <WorkingMark active className="agent-working-mark-small" />
              ) : (
                <CheckDraw className="h-3 w-3 text-foreground" />
              )}
            </span>
            <span className="truncate text-[11.5px] font-medium text-foreground">
              {runningTask ? runningTask.title : `${closedCount}/${tasks.length} tasks closed`}
              <span className="ml-1.5 font-normal text-muted-foreground">({progressLabel})</span>
            </span>
            <Button variant="ghost"
              type="button"
              onClick={() => toggle(false)}
              aria-label="Expand task list"
              title="Show the task list"
              className="ml-1 shrink-0 rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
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
          <div className="agent-glass rounded-xl p-3">
            <div className="mb-2 flex items-center gap-2 px-1">
              <WorkingMark active={busy && !!runningTask} className="agent-working-mark-small" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground">
                Agent tasks
              </span>
              <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">
                {progressLabel} · <CountUp value={pct} />%
              </span>
              <Button variant="ghost"
                type="button"
                onClick={() => toggle(true)}
                aria-label="Collapse task list"
                title="Collapse to a strip"
                className="ml-auto rounded-md p-1 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="agent-progress mb-2">
              <motion.span
                className="agent-progress-fill block h-full"
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ type: "spring", stiffness: 120, damping: 22, mass: 0.7 }}
              />
            </div>
            <ul className="space-y-0.5">
              {tasks.map((task, i) => (
                <TaskRow key={`${task.title}-${i}`} task={task} />
              ))}
            </ul>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}


// ---------------------------------------------------------------------------
// SkillsArmed — the shelf of professional methods the agent picked up.
//
// Every entry is a real `data-skill` part the server streamed when it armed
// the skill for this run (or when the agent armed more mid-run with
// use_skills). Nothing here is decorative: the armed methods are the ones
// actually written into the agent's system prompt for this run.
// ---------------------------------------------------------------------------

export function SkillsArmed({ parts, streaming }: { parts: AnyPart[]; streaming?: boolean }) {
  const skills = useMemo(() => {
    const seen = new Set<string>();
    const out: { id: string; name: string; categoryLabel?: string; teaches: string; midRun?: boolean }[] = [];
    for (const p of parts ?? []) {
      if (p?.type !== "data-skill" || !p?.data?.id) continue;
      const d = p.data as { id: string; name: string; categoryLabel?: string; teaches: string; midRun?: boolean };
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      out.push(d);
    }
    return out;
  }, [parts]);

  const [open, setOpen] = useState(false);
  if (!skills.length) return null;

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="group flex w-full items-center gap-2 py-1 text-left"
      >
        <GraduationCap className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
        <span className="text-[12.5px] font-medium text-muted-foreground group-hover:text-foreground">
          {skills.length} skill{skills.length === 1 ? "" : "s"} armed
        </span>
        <span className="agent-skill-rail flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
          {skills.slice(0, 4).map((s, i) => (
            <span
              key={s.id}
              className="agent-skill-chip"
              style={{ animationDelay: `${i * 70}ms` }}
              title={s.teaches}
            >
              {s.name}
            </span>
          ))}
          {skills.length > 4 && <span className="agent-skill-chip">+{skills.length - 4}</span>}
        </span>
        <span className="ml-auto shrink-0 text-muted-foreground transition-transform group-hover:text-foreground">
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <ul className="mt-1 mb-1 space-y-1">
              {skills.map((s, i) => (
                <motion.li
                  key={s.id}
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(i * 0.03, 0.18), duration: 0.2 }}
                  className="flex items-baseline gap-2 text-[12px] leading-5"
                >
                  <CheckDraw className="h-3 w-3 translate-y-[2px] text-foreground/70" />
                  <span className="shrink-0 font-medium text-foreground">{s.name}</span>
                  {s.categoryLabel && (
                    <span className="shrink-0 text-[10.5px] uppercase tracking-wide text-muted-foreground/70">
                      {s.categoryLabel}
                    </span>
                  )}
                  {s.midRun && (
                    <span className="agent-live-chip" data-live={streaming ? "true" : "false"}>
                      mid-run
                    </span>
                  )}
                  <span className="min-w-0 flex-1 text-muted-foreground">{s.teaches}</span>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ImageArtifact — a real generated image, shown to the user the moment it is
// ready, with the exact art direction that produced it.
// ---------------------------------------------------------------------------

export function ImageArtifacts({ parts }: { parts: AnyPart[] }) {
  const images = useMemo(() => {
    const out: { url: string; prompt: string; aspect?: string; model?: string; purpose?: string | null }[] = [];
    for (const p of parts ?? []) {
      if (!String(p?.type ?? "").startsWith("tool-")) continue;
      const o = p?.output;
      if (o?.ok && typeof o.url === "string" && typeof o.prompt === "string") {
        out.push({ url: o.url, prompt: o.prompt, aspect: o.aspect, model: o.model, purpose: o.purpose });
      }
    }
    return out;
  }, [parts]);

  if (!images.length) return null;

  return (
    <div className="space-y-2">
      {images.map((img, i) => (
        <motion.figure
          key={`${img.url}-${i}`}
          initial={{ opacity: 0, y: 8, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          className="agent-image-card agent-image-sweep min-w-0 overflow-hidden rounded-xl border border-border bg-muted/40"
        >
          <div className="flex items-center gap-2 border-b border-border bg-muted/60 px-3 py-1.5">
            <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="truncate text-[11px] font-medium text-foreground">
              {img.purpose ? `Generated · ${img.purpose}` : "Generated image"}
            </span>
            <span className="ml-auto flex shrink-0 items-center gap-1.5">
              {img.model && (
                <span className="font-mono text-[10.5px] text-muted-foreground">{img.model}</span>
              )}
              {img.aspect && (
                <span className="rounded border border-border px-1 py-px font-mono text-[10px] text-muted-foreground">
                  {img.aspect}
                </span>
              )}
              <a
                href={img.url}
                target="_blank"
                rel="noreferrer noopener"
                className="text-muted-foreground transition-colors hover:text-foreground"
                title="Open the full image"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </span>
          </div>
          <div className="agent-image-reveal bg-background">
            <img
              src={img.url}
              alt={img.purpose ? `Generated image for ${img.purpose}` : "Generated image"}
              loading="lazy"
              className="mx-auto block max-h-[420px] w-full object-contain"
            />
          </div>
          <figcaption className="border-t border-border px-3 py-1.5 text-[11px] leading-4 text-muted-foreground">
            <Sparkles className="mr-1 inline h-3 w-3 align-[-1px]" />
            {img.prompt}
          </figcaption>
        </motion.figure>
      ))}
    </div>
  );
}


// ---------------------------------------------------------------------------
// CodeWorkLedger — every file the agent touched this run, with its real
// added/removed counts. The red/green is not decoration: it is the actual
// diff arithmetic the server returned, drawn as one proportional bar per file.
// ---------------------------------------------------------------------------

export function CodeWorkLedger({ parts }: { parts: AnyPart[] }) {
  const activity = useMemo(() => collectActivity(parts, false), [parts]);
  const [open, setOpen] = useState(false);

  const files = activity.diffs;
  if (!files.length) return null;

  const totalAdd = files.reduce((n, f) => n + f.added, 0);
  const totalDel = files.reduce((n, f) => n + f.removed, 0);
  const shown = open ? files : files.slice(0, 4);

  return (
    <div className="agent-glass min-w-0 overflow-hidden rounded-xl">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
      >
        <SquareTerminal className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="text-[12.5px] font-semibold text-foreground">
          Code work · {files.length} file{files.length === 1 ? "" : "s"}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-2 font-mono text-[11px] font-semibold tabular-nums">
          <span className="text-foreground">+{totalAdd}</span>
          <span className="text-muted-foreground/60">−{totalDel}</span>
        </span>
        <span className="shrink-0 text-muted-foreground">
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </span>
      </button>

      <ul className="space-y-1 px-3 pb-2.5">
        {shown.map((f, i) => {
          const total = Math.max(1, f.added + f.removed);
          const addPct = (f.added / total) * 100;
          return (
            <motion.li
              key={f.path}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.025, 0.15), duration: 0.2 }}
              className="flex items-center gap-2"
            >
              <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
                {f.path}
              </span>
              <span className="agent-code-bar" aria-hidden="true">
                <span
                  className="agent-code-bar-add"
                  style={{ width: `${addPct}%` }}
                />
                <span
                  className="agent-code-bar-del"
                  style={{ width: `${100 - addPct}%` }}
                />
              </span>
              <span className="w-[74px] shrink-0 text-right font-mono text-[10.5px] tabular-nums">
                <span className="text-foreground">+{f.added}</span>{" "}
                <span className="text-muted-foreground/60">−{f.removed}</span>
              </span>
            </motion.li>
          );
        })}
      </ul>
      {files.length > 4 && !open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full border-t border-border bg-muted/40 px-3 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          Show {files.length - 4} more file{files.length - 4 === 1 ? "" : "s"}
        </button>
      )}
    </div>
  );
}
