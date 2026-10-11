// ---------------------------------------------------------------------------
// AgentUx — Replit-style agent chat UX for the Black Whole build chat.
//
//  - ActionGroupPill: collapsible "N actions" pill grouping the run's tool
//    calls (edits, commands, searches, reads). Auto-expands while streaming,
//    collapses to a quiet pill when the run settles.
//  - InlineDiff: unified diff rendered INLINE in the chat, Replit-style
//    ("--- path/to/file", "@@" hunk headers, -/+ lines) with a
//    "Show N more lines" expander for long patches.
//  - CopyMessageButton: copy the agent's message text.
//  - LiveStatusLine: streaming status text pinned above the composer while
//    the agent works ("Working — Editing files…").
//  - RunDuration: "Worked for N minutes" summary after a run completes.
//
// Everything renders from the real streamed parts via collectActivity —
// nothing is fabricated.
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Loader2,
  SquareTerminal,
  Wrench,
  XCircle,
} from "lucide-react";
import { collectActivity, type ActivityStep, type AnyPart } from "@/components/agent/activity";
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

function stepIcon(status: ActivityStep["status"], running: boolean) {
  if (status === "running" || (running && status !== "error" && status !== "done")) {
    return <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />;
  }
  if (status === "error") return <XCircle className="h-3.5 w-3.5 text-destructive" />;
  return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />;
}

/**
 * Replit-style action pill: "N actions" — collapses the run's tool calls into
 * one row, expands to the full list. Auto-expands while streaming unless the
 * user collapsed it; collapses when the run settles unless expanded by hand.
 */
export function ActionGroupPill({
  parts,
  streaming,
}: {
  parts: AnyPart[];
  streaming: boolean;
}) {
  const activity = useMemo(() => collectActivity(parts, streaming), [parts, streaming]);
  const steps = useMemo(
    () => activity.steps.filter((s) => s.kind === "tool" || s.kind === "step"),
    [activity.steps],
  );
  const [open, setOpen] = useState(streaming);
  const [userToggled, setUserToggled] = useState(false);

  // Follow the run: expand while working, collapse when settled — unless the
  // user took explicit control of the pill.
  useEffect(() => {
    if (!userToggled) setOpen(streaming);
  }, [streaming, userToggled]);

  if (!steps.length) return null;

  const toggle = () => {
    setUserToggled(true);
    setOpen((v) => !v);
  };

  const runningCount = steps.filter((s) => s.status === "running").length;
  const errorCount = steps.filter((s) => s.status === "error").length;

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="group flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-left shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50"
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100">
          <Wrench className="h-3 w-3 text-slate-500" />
        </span>
        <span className="text-[11.5px] font-medium text-slate-600 group-hover:text-slate-800">
          {steps.length} action{steps.length === 1 ? "" : "s"}
        </span>
        {streaming && runningCount > 0 && (
          <span className="ml-0.5 inline-block h-3 w-[2px] animate-pulse bg-indigo-500" aria-hidden />
        )}
        {errorCount > 0 && (
          <span className="rounded-full bg-destructive/10 px-1.5 py-0.5 text-[10px] font-semibold text-destructive">
            {errorCount} failed
          </span>
        )}
        <span className="text-slate-300 transition-transform group-hover:text-slate-500">
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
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
            <ul className="mt-1.5 space-y-1 rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-2">
              {steps.map((s) => (
                <li key={s.key} className="flex min-w-0 items-start gap-2">
                  <span className="mt-0.5 shrink-0">{stepIcon(s.status, streaming)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-medium text-slate-700">
                      {s.label}
                    </span>
                    {s.detail && (
                      <span className="block truncate text-[11px] text-slate-400">{s.detail}</span>
                    )}
                    {s.error && (
                      <span className="block truncate text-[11px] text-destructive">{s.error}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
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
