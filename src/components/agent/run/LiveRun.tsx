// ---------------------------------------------------------------------------
// LiveRun + RunSummaryMessage — the Base44-style run experience.
//
// An original implementation built from an Oct 2026 audit of how Base44's
// builder agent presents a live run (observed on a real build; no Base44
// code or assets are used):
//
//   • "Thinking…" shimmer while the model warms up, then a collapsed
//     "Thought for Ns" accordion holding the model's plan sentence
//   • Step rows: icon + verb + object ("Read index", "Wrote styles…"),
//     spinner while running, quiet check when done
//   • Grouped file operations: "Read 3 files" / "Updated the index, styles,
//     and 13 more" with the per-file rows folded inside
//   • A live status line with the pulsing activity grid + shimmer text for
//     the current phase ("Planning the look & feel…", "Verifying your site…")
//     and a live char counter while reasoning streams
//   • On finish, a compact summary transcript replaces the live block:
//     folded step groups, per-file diffs, "Worked for Xs" footer
//
// Palette (chat): ink #E4E4E7 · muted #A1A1AA · faint #52525B ·
// accent #F97316 (running) · ok #34D399 (verified) · err #F87171.
// Everything renders from the real streamed parts — nothing is simulated.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BotAvatar, type BotAvatarType } from "@/components/brand/BotAvatar";
import {
  Brain,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  PenLine,
  RotateCcw,
  Search,
  Sparkles,
  SquareTerminal,
  ThumbsDown,
  ThumbsUp,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { collectActivity, type Activity, type ActivityStep, type AnyPart } from "@/components/agent/activity";
import { summaryFromParts, summaryVerdict, formatRunDuration } from "@/lib/agent-run-summary";
import { rateAgentMessage } from "@/lib/agent-feedback.functions";
import { WorkingMark } from "@/components/agent/WorkingMark";
import { MorphSpinner, WorkingWord } from "@/components/agent/anim/AgentAnimation";
import { AgentCollapse, BreathingDot, ChevronRotate, ParticleBurst } from "@/components/agent/anim/AgentMotion";
import { CheckDraw } from "@/components/workspace/AgentUx";
import { LiveDuration, DotGrid, MorphCheck } from "./bits";
import { Button } from "@/components/ui/button";

/** Chat ink — Base44's quiet zinc neutrals on the dark chat pane. */
const INK = "var(--run-ink, var(--foreground))";
const MUTED = "var(--run-ink-meta, var(--muted-foreground))";
const FAINT = "var(--muted-foreground)";
const ACCENT = "var(--foreground)";
const OK = "var(--run-ok, var(--success))";
const ERR = "var(--run-err, var(--destructive))";

/* ------------------------------ primitives ------------------------------- */

function Chevron({ open }: { open: boolean }) {
  // Spec: 200 ms rotation, no glyph swap.
  return <ChevronRotate open={open} size={14} color={FAINT} />;
}

function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  // Spec: 220 ms expand, 180 ms collapse, measured height via grid 0fr/1fr.
  return <AgentCollapse open={open}>{children}</AgentCollapse>;
}

function basename(path: string): string {
  const clean = path.split("/").filter(Boolean).pop() ?? path;
  return clean.length > 46 ? `${clean.slice(0, 43)}…` : clean;
}

/* --------------------------- thought accordion ---------------------------- */

/**
 * Base44's reasoning accordion: while the model warms up it reads
 * "Thinking…" with the pulsing grid; once the first real event lands it
 * collapses to "Thought for Ns" and holds the plan sentence inside.
 */
function ThoughtAccordion({
  live,
  seconds,
  chars,
  children,
}: {
  live: boolean;
  seconds: number;
  chars?: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (!live) setOpen(false);
  }, [live]);

  return (
    <div className="text-[13px]">
      <Button variant="ghost"
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="agent-transcript-control flex h-auto w-full items-center justify-start gap-2 px-0 py-1 text-left"
      >
        <WorkingMark active={live} className="agent-working-mark-small" />
        {live ? (
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <DotGrid active={live} />
            <BreathingDot active={live} />
            <span className="agent-live-label text-[13px] font-semibold">Thinking</span>
            {typeof chars === "number" && chars > 0 && (
              <span className="agent-live-chip" data-live="true">
                {chars > 999 ? `${(chars / 1000).toFixed(1)}k` : chars} chars
              </span>
            )}
          </span>
        ) : (
          <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px]" style={{ color: MUTED }}>
            <CheckDraw className="h-3 w-3" />
            Thinking process · {seconds}s
          </span>
        )}
        {!live && <Chevron open={open} />}
      </Button>
      <Collapse open={open}>
        <div
          className="max-w-none whitespace-pre-wrap py-1 pl-5 pr-2 text-[13px] leading-relaxed"
          style={{ color: INK }}
        >
          {children}
        </div>
      </Collapse>
    </div>
  );
}

/* -------------------------------- step row ------------------------------- */

const KIND_ICON: Record<string, typeof FileText> = {
  read: FileText,
  write: PenLine,
  search: Search,
  browse: Globe,
  command: SquareTerminal,
  skill: Sparkles,
  verify: Check,
  build: Wrench,
};

function kindOf(step: ActivityStep): keyof typeof KIND_ICON {
  if (step.group === "read") return "read";
  if (step.group === "write" || step.kind === "tool" && /patch|build|write/i.test(step.key)) return "write";
  if (step.phase === "verify") return "verify";
  if (step.phase === "research") return "search";
  if (step.phase === "command") return "command";
  if (step.phase === "build") return "build";
  return "read";
}

/**
 * One Base44 step row: icon + verb + object. Running rows shimmer with an
 * accent icon; done rows settle to a quiet check; errors stay loud.
 */
function StepRow({
  step,
  indent = false,
  onToggle,
  expandable,
  open,
  index = 0,
  glowType = "clover",
}: {
  step: ActivityStep;
  indent?: boolean;
  expandable?: boolean;
  open?: boolean;
  onToggle?: () => void;
  /** Position in its group — drives the stagger. */
  index?: number;
  /** Brand BotAvatar type for the running-step glow. */
  glowType?: BotAvatarType;
}) {
  const Icon = KIND_ICON[kindOf(step)] ?? FileText;
  const obj = step.path ? basename(step.path) : step.detail ? String(step.detail).slice(0, 80) : "";
  const running = step.status === "running";
  const errored = step.status === "error";
  // Completion burst: fires once, when this row actually leaves the running
  // state — never on mount, never for a failure.
  const wasRunning = useRef(running);
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (wasRunning.current && !running && !errored) setBurst((n) => n + 1);
    wasRunning.current = running;
  }, [running, errored]);
  // Real clock for this row: the step's own timestamp while it runs.
  const startedAt = running ? (step.ts ?? undefined) : undefined;

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 6, scale: 0.995 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        type: "spring",
        stiffness: 420,
        damping: 34,
        mass: 0.6,
        delay: Math.min(index * 0.035, 0.28),
      }}
      className={`relative ${indent ? "pl-5" : ""}`}
    >
      <ParticleBurst fire={burst} />
      <Button variant="ghost"
        type="button"
        onClick={expandable ? onToggle : undefined}
        className={`agent-step-row flex h-auto w-full items-start justify-start gap-2 px-2 py-2 text-left ${expandable ? "" : "cursor-default"}`}
        data-running={running}
        aria-expanded={expandable ? open : undefined}
      >
        <span className="agent-node relative grid h-3.5 w-3.5 shrink-0 place-items-center">
          <AnimatePresence mode="popLayout" initial={false}>
            {running ? (
              <motion.span
                key="run"
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ duration: 0.18 }}
                className="absolute inset-0 grid place-items-center"
              >
                <MorphSpinner active size={14} />
              </motion.span>
            ) : errored ? (
              <motion.span
                key="err"
                initial={{ opacity: 0, scale: 0.6, rotate: -8 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 500, damping: 22 }}
                className="absolute inset-0 grid place-items-center"
              >
                <X className="h-3.5 w-3.5" style={{ color: ERR }} />
              </motion.span>
            ) : (
              <motion.span
                key="done"
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 560, damping: 20 }}
                className="absolute inset-0 grid place-items-center"
              >
                <MorphCheck color={OK} size={14} />
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <span
          className={`min-w-0 flex-1 whitespace-normal break-words text-[13px] ${running ? "bw-text-shimmer font-medium" : ""}`}
          style={{ color: errored ? ERR : running ? INK : MUTED }}
        >
          {step.label}
          {obj && !step.label.toLowerCase().includes(obj.toLowerCase()) && (
            <span style={{ color: FAINT }}> {obj}</span>
          )}
        </span>
        {(running || step.ts) && (
          <LiveDuration startedAt={startedAt} running={running} />
        )}
        {expandable && <Chevron open={!!open} />}
      </Button>
      {expandable && (
        <Collapse open={!!open}>
          <div
            className="agent-step-detail ml-5 mr-2 mb-1 max-h-[45vh] overflow-auto overscroll-contain whitespace-pre-wrap break-words rounded-md bg-muted px-2 py-1 font-mono text-[11px] text-muted-foreground"
          >
            {String(step.detail ?? step.error ?? step.input ?? "").slice(0, 400)}
          </div>
        </Collapse>
      )}
    </motion.div>
  );
}

/** "Read 3 files" / "Updated the index, styles, and 13 more" — Base44's
 *  collapsed file-operation groups. */
function GroupRow({
  title,
  children,
  defaultOpen = false,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <Button variant="ghost"
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="agent-transcript-control flex h-auto w-full items-center justify-start gap-1.5 px-0 py-1 text-left"
      >
        <CheckDraw className="h-3.5 w-3.5 shrink-0" style={{ color: OK }} />
        <span className="min-w-0 flex-1 whitespace-normal break-words text-[13px]" style={{ color: MUTED }}>
          {title}
        </span>
        <Chevron open={open} />
      </Button>
      <Collapse open={open}>
        <div className="space-y-0">{children}</div>
      </Collapse>
    </div>
  );
}

/** "Updated the index, styles, and 13 more" — Base44's exact phrasing. */
function wroteTitle(paths: string[]): string {
  if (paths.length === 0) return "Edited files";
  if (paths.length === 1) return `Updated the ${basename(paths[0])}`;
  if (paths.length === 2)
    return `Updated the ${basename(paths[0])} and ${basename(paths[1])}`;
  const rest = paths.length - 2;
  return `Updated the ${basename(paths[0])}, ${basename(paths[1])}, and ${rest} more`;
}

/* ------------------------------ grouping -------------------------------- */

type Groups = {
  reads: ActivityStep[];
  writes: ActivityStep[];
  rest: ActivityStep[];
  wrotePaths: string[];
};

function groupSteps(activity: Activity): Groups {
  const reads: ActivityStep[] = [];
  const writes: ActivityStep[] = [];
  const rest: ActivityStep[] = [];
  for (const s of activity.steps) {
    if (s.group === "read") reads.push(s);
    else if (s.group === "write") writes.push(s);
    else rest.push(s);
  }
  const wrotePaths = writes.map((s) => s.path).filter((x): x is string => Boolean(x));
  for (const d of activity.diffs) {
    if (!wrotePaths.includes(d.path)) wrotePaths.push(d.path);
  }
  return { reads, writes, rest, wrotePaths };
}

/**
 * ThinkingGlow — the glowing thinking effect. The brand BotAvatar (same as
 * the loading screen) with a soft breathing halo. Shown first when the
 * agent starts, and again at every running step: when a step finishes the
 * glow moves down the rail to the next one.
 */
function ThinkingGlow({ type = "clover", size = 20 }: { type?: BotAvatarType; size?: number }) {
  return (
    <span
      className="agent-brain-glow relative grid shrink-0 place-items-center rounded-full"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <BotAvatar type={type} state="working" size={size} />
    </span>
  );
}

/* -------------------------------- live run ------------------------------- */

export function LiveRun({
  parts,
  streaming,
  startedAt,
  timelineFallback = false,
  avatarType = "clover",
  collapsed = false,
  reasoningShownElsewhere = false,
}: {
  parts: AnyPart[];
  streaming: boolean;
  startedAt?: number;
  /** Brand BotAvatar type so the thinking glow matches the message avatar. */
  avatarType?: BotAvatarType;
  /**
   * BuildChat-only: when true, the thought accordion and the step rail fold
   * away behind the card toggle; the status line stays visible. Absent =
   * always open (superagent call sites pass nothing, unchanged).
   */
  collapsed?: boolean;
  /**
   * Normal-agent only (BuildChat passes it; the superagent chat does not).
   * Background runs stream their progress as a data-timeline part, not as
   * tool parts, so with no tool steps LiveRun would otherwise show only a
   * bare "Working". With this on, the timeline lines become the live rows
   * and the last line becomes the status label — the single live surface
   * after LiveRunCards was removed from BuildChat. Superagent call sites
   * pass no timeline part and no prop, so their rendering is unchanged.
   */
  timelineFallback?: boolean;
  /**
   * The caller already renders the model's reasoning (BuildChat's
   * ThinkingStream), so the thought block must not repeat it.
   */
  reasoningShownElsewhere?: boolean;
}) {
  const activity = useMemo(() => collectActivity(parts, streaming), [parts, streaming]);
  const { reads, writes, rest, wrotePaths } = useMemo(() => groupSteps(activity), [activity]);
  // Background-run timeline lines (data-timeline part) and the drain's
  // record stamp (data-heartbeat part, written by use-background-chat's
  // poll loop). Neither exists on superagent parts.
  const timelineEntries = useMemo(() => {
    if (!timelineFallback) return [];
    const part = (parts ?? []).find((p) => p?.type === "data-timeline");
    return Array.isArray(part?.entries) ? (part.entries as string[]) : [];
  }, [parts, timelineFallback]);
  const cleanTimelineLine = (line: string) =>
    String(line ?? "").replace(/^[▶✓✕⚠⏸→↻]\s*/, "").trim();
  const timelineLines = useMemo(
    () => timelineEntries.map(cleanTimelineLine).filter(Boolean),
    [timelineEntries],
  );
  const heartbeatAt = useMemo(() => {
    const part = (parts ?? []).find((p) => p?.type === "data-heartbeat");
    const ms = Number(part?.data?.updatedAt ?? 0);
    return ms > 0 ? ms : null;
  }, [parts]);

  // The model's first streamed sentence — Base44 parks it in the Thought block.
  // Timeline-only exception: a background synthetic message's text part is
  // the timeline itself joined with newlines, not reasoning — parking that
  // in the Thought block would duplicate the rows below. There, only a
  // real reasoning part counts as thought; otherwise the rows + status
  // line are the whole live surface.
  const lead = useMemo(() => {
    if (timelineFallback && activity.steps.length === 0) {
      // One reasoning surface per message: never show the same thoughts twice.
      if (reasoningShownElsewhere) return "";
      for (const p of parts ?? []) {
        if (p?.type === "reasoning" && typeof p.text === "string" && p.text.trim()) {
          return p.text.trim().slice(0, 600);
        }
      }
      return "";
    }
    for (const p of parts ?? []) {
      if (p?.type === "text" && typeof p.text === "string" && p.text.trim()) {
        return p.text.trim().slice(0, 600);
      }
    }
    return "";
  }, [parts, timelineFallback, activity.steps.length, reasoningShownElsewhere]);

  // Thinking seconds: run start → first real event; ticks live until then.
  const firstTs = activity.steps[0]?.ts;
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!streaming) return;
    const base = startedAt ?? Date.now();
    setElapsed(Math.max(0, Math.round((Date.now() - base) / 1000)));
    const t = setInterval(() => setElapsed(Math.max(0, Math.round((Date.now() - base) / 1000))), 1000);
    return () => clearInterval(t);
  }, [streaming, startedAt]);
  const thoughtSeconds =
    firstTs && startedAt ? Math.max(1, Math.round((firstTs - startedAt) / 1000)) : elapsed;

  const thinking = streaming && activity.steps.length === 0 && !activity.phase;
  const lastRef = useRef("");
  const [openStep, setOpenStep] = useState<string | null>(null);
  useEffect(() => {
    const run = rest.find((s) => s.status === "running") ?? [...writes].reverse().find((s) => s.status === "running");
    if (run && run.key !== lastRef.current) {
      lastRef.current = run.key;
      setOpenStep(run.key);
    }
  }, [rest, writes]);

  if (!streaming) return null;
  const runningStep = rest.find((s) => s.status === "running");
  // One ambient signal for the whole session: alive while any step runs or the
  // model is still thinking, independent of individual row changes.
  const ambientActive = !!thinking || !!runningStep || activity.phase?.phase === "verify";
  const verifying = activity.phase?.phase === "verify";
  // Silent-model gap: never fall back to a bare "Working" while there is
  // real signal — the current phase note, then the last timeline line.
  // The heartbeat age (recomputed on every 1s elapsed tick) tells a
  // quiet-but-alive run apart from a frozen one.
  const statusLabel = verifying
    ? "Verifying your site"
    : (runningStep?.label ??
      activity.phase?.note ??
      (timelineLines.length ? timelineLines[timelineLines.length - 1] : undefined) ??
      "Working");
  const heartbeatAge =
    heartbeatAt != null ? Math.max(0, Math.round((Date.now() - heartbeatAt) / 1000)) : null;
  // Timeline-only run (background synthetic message): no tool steps yet,
  // so the timeline lines are the rows. The "Agent started" opener is
  // noise — the status line above the composer already says it started.
  const timelineRows = timelineLines.filter((l) => !/^Agent started/i.test(l));

  return (
    <div className="agent-live-run space-y-1.5 py-1" aria-label="Live agent work">
      {/* Glowing thinking effect first, then the small summary of what the
          agent is doing right now. */}
      <div className="flex items-center gap-2.5" role="status">
        <MorphSpinner active={ambientActive} />
        <span className="agent-live-label text-[13px] font-semibold">
          {statusLabel}
        </span>
        {heartbeatAge != null && heartbeatAge >= 2 && (
          <span className="text-[11px] tabular-nums" style={{ color: FAINT }}>
            · last server update {heartbeatAge}s ago
          </span>
        )}
      </div>
      {ambientActive && (
        <div className="pl-[30px] text-[12px] text-muted-foreground">
          <WorkingWord active />
        </div>
      )}

      {/* The agent's own summary when it has one (thought accordion).
          Folded away by the BuildChat card toggle; the status line above
          stays visible so the run is never hidden entirely. */}
      <Collapse open={!collapsed}>
      {(lead || thinking) && !(timelineFallback && activity.steps.length === 0 && !lead) && (
        <ThoughtAccordion
          live={thinking}
          seconds={thoughtSeconds}
          chars={thinking ? lead.length : undefined}
        >
          {lead || "Working out the plan…"}
        </ThoughtAccordion>
      )}

      {/* Steps on a rail: a line goes down from one step to the next. */}
      <div className="bw-think-rail">
        {/* Grouped reads — "Read 3 files". */}
        {reads.length > 0 && (
          <GroupRow title={reads.length === 1 ? `Read the ${basename(reads[0].path ?? "")}` : `Read ${reads.length} files`}>
            {reads.map((s, i) => (
              <StepRow key={s.key} step={s} indent index={i} glowType={avatarType} />
            ))}
          </GroupRow>
        )}

        {/* Loose steps — searches, commands, skills, verify… */}
        {rest.map((s, i) => (
          <StepRow
            key={s.key}
            step={s}
            index={i}
            expandable={!!s.detail || !!s.error}
            open={openStep === s.key}
            onToggle={() => setOpenStep(openStep === s.key ? null : s.key)}
            glowType={avatarType}
          />
        ))}

        {/* Grouped writes — "Updated the index, styles, and 13 more". */}
        {(writes.length > 0 || activity.diffs.length > 0) && (
          <GroupRow title={wroteTitle(wrotePaths)}>
            {(writes.length > 0 ? writes : activity.diffs.map((d) => ({
              key: `d-${d.path}`,
              label: `Wrote ${basename(d.path)}`,
              status: "done" as const,
              kind: "step" as const,
              path: d.path,
            }))).map((s: ActivityStep, i: number) => (
              <StepRow key={s.key} step={s} indent index={i} glowType={avatarType} />
            ))}
          </GroupRow>
        )}

        {/* Timeline-only rows: shown only when there are no tool steps, so
            the background run's progress is still visible as rows, not just
            as one summary line. */}
        {activity.steps.length === 0 && timelineRows.length > 0 && (
          <div className="space-y-0.5 py-1">
            {timelineRows.map((line, i) => (
              <div key={i} className="flex items-start gap-2 px-2 py-1 text-[13px]" style={{ color: MUTED }}>
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full" style={{ background: FAINT }} />
                <span className="min-w-0 flex-1 whitespace-normal break-words">{line}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      </Collapse>

    </div>
  );
}

/* ------------------------------ run summary ------------------------------ */

function RunSummaryMessage({
  parts,
  projectId,
  messageId,
  hideBody = false,
  onUndo,
  onOpenActivity,
}: {
  parts: AnyPart[];
  projectId?: string;
  messageId: string;
  hideBody?: boolean;
  onUndo?: () => void;
  onOpenActivity?: (activity: Activity, parts: AnyPart[]) => void;
}) {
  const summary = useMemo(() => summaryFromParts(parts), [parts]);
  const activity = useMemo(() => collectActivity(parts, false), [parts]);
  const { reads, writes, rest, wrotePaths } = useMemo(() => groupSteps(activity), [activity]);

  // The model's closing text is the summary body.
  const body = useMemo(() => {
    const texts = (parts ?? [])
      .filter((p) => p?.type === "text" && typeof p.text === "string" && p.text.trim())
      .map((p) => p.text.trim());
    return texts.at(-1) ?? "";
  }, [parts]);

  const verdict = summary ? summaryVerdict(summary) : null;
  const rate = useServerFn(rateAgentMessage);
  const [rating, setRating] = useState<1 | -1 | null>(null);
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
  const hasTranscript = reads.length + writes.length + rest.length > 0 || activity.diffs.length > 0;

  return (
    <div className="min-w-0 space-y-2">
      {!hideBody && body && (
        <div className="whitespace-pre-wrap text-[13.5px] leading-6 text-foreground">{body}</div>
      )}

      {/* Base44 transcript: folded groups, quiet checks, dim footer. */}
      {hasTranscript && (
        <div className="space-y-1 border-t border-border py-3 text-[13px]">
          {reads.length > 0 && (
            <GroupRow
              title={reads.length === 1 ? `Read the ${basename(reads[0].path ?? "")}` : `Read ${reads.length} files`}
            >
              {reads.map((s, i) => (
                <StepRow key={s.key} step={s} indent index={i} />
              ))}
            </GroupRow>
          )}
          {rest
            .filter((s) => s.status !== "error")
            .map((s, i) => (
              <StepRow key={s.key} step={s} index={i} />
            ))}
          {rest
            .filter((s) => s.status === "error")
            .map((s, i) => (
              <StepRow key={s.key} step={s} index={i} />
            ))}
          {(writes.length > 0 || activity.diffs.length > 0) && (
            <GroupRow title={wroteTitle(wrotePaths)}>
              {(writes.length > 0
                ? writes
                : activity.diffs.map((d) => ({
                    key: `d-${d.path}`,
                    label: `Wrote ${basename(d.path)}`,
                    status: "done" as const,
                    kind: "step" as const,
                    path: d.path,
                  }))
              ).map((s: ActivityStep, i: number) => (
                <StepRow key={s.key} step={s} indent index={i} />
              ))}
            </GroupRow>
          )}
          {verdict && !verdict.ok && (
            <div className="whitespace-pre-wrap break-words pt-1 text-[12px]" style={{ color: ERR }}>
              ⚠ {verdict.reasons.join(" · ")}
            </div>
          )}
          {summary?.durationMs != null && summary.durationMs > 0 && (
            <div
              className="flex items-center gap-1.5 border-t border-white/5 pt-1.5 text-[12px] tabular-nums"
              style={{ color: FAINT }}
            >
              <Clock className="h-3 w-3" /> Worked for {formatRunDuration(summary.durationMs)}
            </div>
          )}
        </div>
      )}

      {facts.length > 0 && (
        <p className="text-[12px] leading-5 text-muted-foreground">{facts.join(" · ")}</p>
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
            <Button variant="ghost"
              type="button"
              onClick={() => submitRating(1)}
              className={`flex items-center gap-1 text-[11.5px] transition-colors ${
                rating === 1
                  ? "font-semibold text-[color:var(--run-ok-strong,#047857)]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ThumbsUp className="h-3 w-3" /> Good
            </Button>
            <Button variant="ghost"
              type="button"
              onClick={() => submitRating(-1)}
              className={`flex items-center gap-1 text-[11.5px] transition-colors ${
                rating === -1
                  ? "font-semibold text-[color:var(--run-err,#dc2626)]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ThumbsDown className="h-3 w-3" /> Needs work
            </Button>
          </>
        )}
        {onUndo && (
          <Button variant="ghost"
            type="button"
            onClick={onUndo}
            className="flex items-center gap-1 text-[11.5px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <RotateCcw className="h-3 w-3" /> Undo
          </Button>
        )}
        {onOpenActivity && activity.steps.length > 0 && (
          <Button variant="ghost"
            type="button"
            onClick={() => onOpenActivity(activity, parts)}
            className="flex items-center gap-1 text-[11.5px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <Check className="h-3 w-3" /> Full timeline
          </Button>
        )}
      </div>
    </div>
  );
}

export { RunSummaryMessage };
