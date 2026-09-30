// The agent's real thinking, streamed.
//
// The model already emits genuine reasoning parts (`forceReasoning: true`,
// `reasoningSummary: "auto"` in ai-gateway.server) and BuildChat was filtering
// them into the message and then never rendering a single character of them. So
// the user watched a spinner while the agent reasoned in private.
//
// This shows that reasoning for what it is: a breathing indicator while it thinks,
// the actual thought stream appearing live, and a pull-down so the user can read
// every word of it — then a collapsed "Thought for Ns" once it commits to acting,
// which is how a real coding agent's transcript reads.
//
// Nothing here is invented. If the model produced no reasoning, this renders
// nothing at all rather than fabricating plausible-looking thoughts.
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Brain, ChevronDown, ChevronRight, Sparkles } from "lucide-react";
import { BreathingGlow } from "@/components/agent/ActivityBox";
import { intentFromParts, reasoningFromParts, type AnyPart } from "@/lib/agent-reasoning";

function useElapsed(active: boolean, startedAt?: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [active]);
  const from = startedAt ?? now;
  return Math.max(0, (now - from) / 1000);
}

export function ThinkingStream({
  parts,
  streaming,
  startedAt,
}: {
  parts: AnyPart[];
  /** True while this message is still being generated. */
  streaming: boolean;
  startedAt?: number;
}) {
  const reasoning = useMemo(() => reasoningFromParts(parts), [parts]);
  // Live elapsed time only while it is actually thinking; then it freezes on the
  // real duration rather than ticking forever.
  const elapsed = useElapsed(streaming && !!reasoning, startedAt);
  const [settledSeconds, setSettledSeconds] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [userToggled, setUserToggled] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!streaming && reasoning && settledSeconds === null) {
      setSettledSeconds(elapsed);
    }
  }, [streaming, reasoning, elapsed, settledSeconds]);

  // While it is thinking, the transcript is open so the user watches it reason.
  // The moment the user pulls it up or down themselves, that choice is respected
  // and never overridden again.
  const expanded = userToggled ? open : streaming;

  // Follow the stream, but only while the user has not taken control.
  useEffect(() => {
    if (!streaming || userToggled) return;
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [reasoning, streaming, userToggled]);

  if (!reasoning) return null;

  const seconds = settledSeconds ?? elapsed;

  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-card/60">
      <button
        type="button"
        onClick={() => {
          setUserToggled(true);
          setOpen((v) => !v);
        }}
        aria-expanded={expanded}
        className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-secondary/50"
      >
        <span className="relative grid h-5 w-5 shrink-0 place-items-center">
          {streaming ? (
            <BreathingGlow size={20} />
          ) : (
            <Brain className="h-3.5 w-3.5 text-muted-foreground" />
          )}
        </span>
        <span
          className={`text-[12px] tabular-nums ${
            streaming ? "font-medium text-foreground" : "text-muted-foreground"
          }`}
        >
          {streaming ? "Thinking" : "Thought for"} {seconds.toFixed(1)}s
        </span>
        {streaming && (
          <span className="flex items-center gap-1 text-[11px] text-primary">
            <Sparkles className="h-3 w-3" />
            reasoning live
          </span>
        )}
        <span className="ml-auto shrink-0 text-muted-foreground">
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="reasoning"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div
              ref={bodyRef}
              className="max-h-64 overflow-y-auto border-t border-border/60 bg-background/40 px-3 py-2.5"
            >
              <p className="whitespace-pre-wrap font-mono text-[11.5px] leading-[1.65] text-muted-foreground">
                {reasoning}
                {streaming && (
                  <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-primary align-middle" />
                )}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * The opening frame: what the agent understood the request to be, from the real
 * intent classification, before any tool runs.
 */
export function IntentFrame({ parts }: { parts: AnyPart[] }) {
  const intent = useMemo(() => intentFromParts(parts), [parts]);
  if (!intent) return null;
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-2.5 py-1.5">
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
      <span className="text-[11px] text-muted-foreground">
        Read the request as <span className="font-medium text-foreground">{intent.label}</span>
        {intent.confidence > 0 && (
          <span className="tabular-nums opacity-70">
            {" "}
            · {Math.round(intent.confidence * 100)}% confidence
          </span>
        )}
      </span>
    </div>
  );
}
