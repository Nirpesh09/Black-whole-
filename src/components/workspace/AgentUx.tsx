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
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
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
  if (status === "done")
    return <Check className="h-3 w-3 shrink-0 text-emerald-500" />;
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
            {step.detail && (
              <span className="ml-1 truncate text-slate-400">{step.detail}</span>
            )}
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
