import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Copy,
  FileCode2,
  Globe,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  Search,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { collectActivity, type Activity, type AnyPart } from "./activity";
import { AgentActivityCard } from "./AgentActivityCard";
import { BreathingGlow } from "./ActivityBox";
import { rateAgentMessage } from "@/lib/agent-feedback.functions";
import { PHASE_HUE, type AgentPhase } from "@/lib/agent-phase";

/* ------------------------------------------------------------------ */
/* 1. Thinking → Thought for Xs                                        */
/* ------------------------------------------------------------------ */

/**
 * Real timer. It starts the moment this assistant turn appears (the request
 * is already in flight) and stops the moment the first real streamed event
 * arrives — a text token or a backend step. Nothing is estimated.
 */
function useThinkingClock(hasFirstEvent: boolean, streaming: boolean, startedAt?: number) {
  const startRef = useRef(startedAt ?? Date.now());
  const [now, setNow] = useState(Date.now());
  const [settledMs, setSettledMs] = useState<number | null>(null);

  useEffect(() => {
    if (settledMs !== null || !streaming) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [settledMs, streaming]);

  useEffect(() => {
    if (hasFirstEvent && settledMs === null) setSettledMs(Date.now() - startRef.current);
  }, [hasFirstEvent, settledMs]);

  const ms = settledMs ?? now - startRef.current;
  return { settled: settledMs !== null, seconds: Math.max(0.1, ms / 1000) };
}

export function ThinkingLine({
  hasFirstEvent,
  streaming,
  startedAt,
  phase,
}: {
  hasFirstEvent: boolean;
  streaming: boolean;
  /** Real moment the message was sent, so the timer covers the whole wait. */
  startedAt?: number;
  phase?: { phase: AgentPhase; note: string } | null;
}) {
  const { settled, seconds } = useThinkingClock(hasFirstEvent, streaming, startedAt);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-1"
    >
      <div className="flex items-center gap-2">
        {settled ? <Check className="h-3.5 w-3.5 shrink-0 text-success" /> : <BreathingGlow size={18} />}
        <span
          className={`text-[12px] ${
            settled ? "text-muted-foreground" : "font-medium text-foreground"
          }`}
        >
          {settled
            ? seconds < 1
              ? "Thought for less than a second"
              : `Thought for ${Math.max(1, Math.round(seconds))}s`
            : "Thinking..."}
        </span>
      </div>
      <AnimatePresence initial={false}>
        {settled && streaming && phase && (
          <motion.div
            key={phase.note}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            className="ml-5 flex items-center gap-2 text-[11px]"
            style={{ "--agent-glow": PHASE_HUE[phase.phase] } as React.CSSProperties}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: PHASE_HUE[phase.phase] }} />
            <span className="agent-text-glow" style={{ color: PHASE_HUE[phase.phase] }}>
              {phase.note}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Smooth streaming text + Show more                                */
/* ------------------------------------------------------------------ */

/** Eases the reveal of text that is genuinely already streaming in. */
function useSmoothText(text: string, enabled: boolean) {
  const [shown, setShown] = useState(enabled ? "" : text);
  const target = useRef(text);
  target.current = text;

  useEffect(() => {
    if (!enabled) {
      setShown(text);
      return;
    }
    const t = setInterval(() => {
      setShown((current) => {
        const full = target.current;
        if (current.length >= full.length) return full;
        const step = Math.max(2, Math.ceil((full.length - current.length) / 8));
        return full.slice(0, current.length + step);
      });
    }, 24);
    return () => clearInterval(t);
  }, [enabled, text]);

  return enabled ? shown : text;
}

export function ShowMoreText({
  text,
  limit = 320,
  className = "",
}: {
  text: string;
  limit?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const long = text.length > limit;
  const body = open || !long ? text : `${text.slice(0, limit).trimEnd()}…`;
  return (
    <div className={className}>
      <p className="whitespace-pre-wrap text-sm leading-6 text-foreground/90">{body}</p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
        >
          {open ? "Show less" : "Show more"}
          <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Keep-chatting banner                                             */
/* ------------------------------------------------------------------ */

export function KeepChattingBanner() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      transition={{ duration: 0.2 }}
      className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2"
    >
      <span className="relative inline-flex h-2 w-2 shrink-0">
        <motion.span
          className="absolute inset-0 rounded-full bg-primary"
          animate={{ opacity: [0.35, 1, 0.35], scale: [0.8, 1.3, 0.8] }}
          transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
        />
      </span>
      <span className="agent-text-glow text-[12px] font-medium text-primary">
        Working — you can keep chatting while the agent works
      </span>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Completion summary + controls                                    */
/* ------------------------------------------------------------------ */

function summaryFacts(activity: Activity) {
  const facts: { icon: React.ReactNode; label: string }[] = [];
  if (activity.files.length)
    facts.push({
      icon: <FileCode2 className="h-3.5 w-3.5" />,
      label: `${activity.files.length} file${activity.files.length === 1 ? "" : "s"} written`,
    });
  if (activity.searches)
    facts.push({
      icon: <Search className="h-3.5 w-3.5" />,
      label: `${activity.searches} web search${activity.searches === 1 ? "" : "es"}`,
    });
  if (activity.screenshots.length)
    facts.push({
      icon: <Globe className="h-3.5 w-3.5" />,
      label: `${activity.screenshots.length} page${
        activity.screenshots.length === 1 ? "" : "s"
      } opened`,
    });
  return facts;
}

/** Follow-ups built from what the run actually produced. */
function followUps(activity: Activity, plan?: { pages?: string[]; steps?: string[] }): string[] {
  const chips: string[] = [];
  const pages = plan?.pages ?? [];
  for (const page of pages.slice(0, 2)) chips.push(`Improve the ${page} page`);
  if (activity.files.length) chips.push("Polish the design and spacing");
  if (activity.files.length) chips.push("Make it look great on mobile");
  if (activity.searches) chips.push("Add more detail from those sources");
  return chips.slice(0, 4);
}

export function RunSummary({
  activity,
  text,
  projectId,
  messageId,
  onUndo,
  onSuggestion,
  plan,
  compact,
}: {
  activity: Activity;
  text: string;
  projectId: string;
  messageId: string;
  onUndo?: () => void;
  onSuggestion: (text: string) => void;
  plan?: { pages?: string[]; steps?: string[] };
  /** Plain conversational answer: no "Done" header, just the controls. */
  compact?: boolean;
}) {
  const rate = useServerFn(rateAgentMessage);
  const [rating, setRating] = useState<1 | -1 | null>(null);
  const facts = summaryFacts(activity);
  const chips = useMemo(() => followUps(activity, plan), [activity, plan]);

  const submitRating = useCallback(
    async (value: 1 | -1) => {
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
    const lines = [text, ...facts.map((f) => `• ${f.label}`), ...activity.files.map((f) => f.path)];
    await navigator.clipboard.writeText(lines.filter(Boolean).join("\n"));
    toast.success("Copied");
  }, [text, facts, activity.files]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="rounded-lg border border-border bg-card p-3 shadow-sm"
    >
      {!compact && (
      <div className="flex items-center gap-2">
        <motion.span
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 340, damping: 18 }}
          className="grid h-5 w-5 place-items-center rounded-full bg-emerald-500/15"
        >
          <Check className="h-3.5 w-3.5 text-emerald-500" />
        </motion.span>
        <p className="text-[13px] font-semibold text-foreground">Done</p>
        {activity.seconds > 0 && (
          <span className="text-[11px] tabular-nums text-muted-foreground">
            in {activity.seconds}s
          </span>
        )}
      </div>
      )}

      {text &&
        (() => {
          const bullets = text
            .split("\n")
            .map((l) => l.trim())
            .filter((l) => /^[-•*]\s+/.test(l))
            .map((l) => l.replace(/^[-•*]\s+/, ""));
          if (bullets.length < 2) return <ShowMoreText text={text} className="mt-2" />;
          return (
            <div className="mt-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                What I did
              </p>
              <ul className="mt-1.5 space-y-1">
                {bullets.map((b) => (
                  <li key={b} className="flex gap-2 text-[13px] leading-6 text-foreground/90">
                    <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-primary" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })()}

      {facts.length > 0 && (
        <ul className="mt-2.5 space-y-1">
          {facts.map((f) => (
            <li key={f.label} className="flex items-center gap-2 text-[12px] text-muted-foreground">
              <span className="text-muted-foreground/80">{f.icon}</span>
              {f.label}
            </li>
          ))}
        </ul>
      )}

      {activity.files.length > 0 && (
        <details className="mt-2 group">
          <summary className="cursor-pointer list-none text-[11px] font-medium text-primary">
            Files · {activity.files.length} item{activity.files.length === 1 ? "" : "s"}
          </summary>
          <ul className="mt-1 space-y-0.5">
            {activity.files.map((f) => (
              <li key={f.path} className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
                <span className="truncate">{f.path}</span>
                <span className="ml-auto shrink-0">{(f.bytes / 1024).toFixed(1)} KB</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="mt-3 flex items-center gap-1.5 border-t border-border/50 pt-2.5">
        <button
          type="button"
          onClick={() => void submitRating(1)}
          aria-label="Good response"
          className={`grid h-7 w-7 place-items-center rounded-lg transition-colors hover:bg-muted ${
            rating === 1 ? "text-emerald-500" : "text-muted-foreground"
          }`}
        >
          <ThumbsUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void submitRating(-1)}
          aria-label="Bad response"
          className={`grid h-7 w-7 place-items-center rounded-lg transition-colors hover:bg-muted ${
            rating === -1 ? "text-destructive" : "text-muted-foreground"
          }`}
        >
          <ThumbsDown className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void copy()}
          aria-label="Copy summary"
          className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        {onUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="ml-1 inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Undo
          </button>
        )}
      </div>

      {chips.length > 0 && (
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => onSuggestion(chip)}
            className="inline-flex items-center gap-1 rounded-md border border-primary/20 px-2.5 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary/5"
          >
            <MessageSquarePlus className="h-3 w-3" />
            {chip}
          </button>
        ))}
      </div>
      )}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* 5. The whole run                                                    */
/* ------------------------------------------------------------------ */

/** Splits the real parts into the opening line, the work, and the closing text. */
function splitParts(parts: AnyPart[]) {
  const firstWorkIndex = parts.findIndex(
    (p) =>
      p?.type === "data-step" ||
      (typeof p?.type === "string" && p.type.startsWith("tool-")),
  );
  const textAt = (from: number, to: number) =>
    parts
      .slice(from, to === -1 ? parts.length : to)
      .filter((p) => p?.type === "text" && typeof p.text === "string")
      .map((p) => p.text as string)
      .join("")
      .replace(/```[\s\S]*?```/g, "")
      .trim();

  const intro = firstWorkIndex === -1 ? "" : textAt(0, firstWorkIndex);
  const outro = firstWorkIndex === -1 ? textAt(0, -1) : textAt(firstWorkIndex, -1);
  const hasWork = firstWorkIndex !== -1;
  return { intro, outro, hasWork };
}

function planFromParts(parts: AnyPart[]) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    if (p?.type === "tool-propose_plan" && p.output?.plan) return p.output.plan as {
      pages?: string[];
      steps?: string[];
    };
  }
  return undefined;
}

export function AgentRun({
  parts,
  streaming,
  projectId,
  messageId,
  onSend,
  onUndo,
  startedAt,
}: {
  parts: AnyPart[];
  streaming: boolean;
  projectId: string;
  messageId: string;
  onSend: (text: string) => void;
  onUndo?: () => void;
  startedAt?: number;
}) {
  const activity = useMemo(() => collectActivity(parts, streaming), [parts, streaming]);
  const { intro, outro, hasWork } = useMemo(() => splitParts(parts), [parts]);
  const plan = useMemo(() => planFromParts(parts), [parts]);
  const hasFirstEvent = hasWork || intro.length > 0 || outro.length > 0;
  // With no tool work this is an ordinary answer: stream the text itself.
  const leadText = hasWork ? intro : outro;
  const smoothIntro = useSmoothText(leadText, streaming);

  return (
    <div className="space-y-2.5">
      <ThinkingLine
        hasFirstEvent={hasFirstEvent}
        streaming={streaming}
        startedAt={startedAt}
        phase={streaming ? activity.phase : null}
      />

      {smoothIntro && (
        <motion.p
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-sm leading-6 text-foreground/90"
        >
          {smoothIntro}
        </motion.p>
      )}

      {hasWork && <AgentActivityCard parts={parts} streaming={streaming} />}

      <AnimatePresence initial={false}>
        {streaming && hasWork && <KeepChattingBanner key="banner" />}
      </AnimatePresence>

      {!streaming && (hasWork || outro) && (
        <RunSummary
          activity={activity}
          text={hasWork ? outro : ""}
          compact={!hasWork}
          projectId={projectId}
          messageId={messageId}
          onUndo={onUndo}
          onSuggestion={onSend}
          plan={plan}
        />
      )}
    </div>
  );
}
