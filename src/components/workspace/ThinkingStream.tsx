// ---------------------------------------------------------------------------
// ThinkingStream — the agent's real reasoning, shown honestly and beautifully.
//
// While the agent thinks: an open, auto-scrolling reasoning view with a
// shimmering live label, a live character counter, and a breathing caret.
// A vertical hairline rail frames the text like a code gutter. The moment
// the live action stream starts (first tool call), the view pulls itself up
// into the header row. When the run settles: a quiet "Thought process" row.
// The user's explicit expand/collapse choice is never overridden.
//
// Renders nothing when the model streamed no reasoning — never fabricated.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronRight } from "lucide-react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

function reasoningText(parts: AnyPart[]): string {
  return (parts ?? [])
    .filter((p) => p?.type === "reasoning" && typeof p?.text === "string")
    .map((p) => p.text)
    .join("");
}

/** The run's recorded thinking time, when the server wrote one. */
function thoughtSeconds(parts: AnyPart[]): number | null {
  for (let i = (parts ?? []).length - 1; i >= 0; i--) {
    const p = parts[i];
    if (p?.type === "data-summary" && typeof p.data?.thoughtMs === "number" && p.data.thoughtMs >= 1000) {
      return Math.max(1, Math.round(p.data.thoughtMs / 1000));
    }
  }
  return null;
}

function CharCount({ chars }: { chars: number }) {
  const label =
    chars > 999 ? `${(chars / 1000).toFixed(1)}k` : `${chars}`;
  return (
    <span className="agent-live-chip" data-live="true" title={`${chars} characters of reasoning`}>
      {label} chars
    </span>
  );
}

export function ThinkingStream({
  parts,
  streaming,
  hasActions = false,
}: {
  parts: AnyPart[];
  streaming: boolean;
  /** True once the agent's live action stream has started (first tool call). */
  hasActions?: boolean;
}) {
  const text = reasoningText(parts);
  const seconds = thoughtSeconds(parts);
  const [open, setOpen] = useState(streaming);
  const [userToggled, setUserToggled] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-open while the agent is thinking; auto-collapse ("pull up") the
  // moment the live action stream starts — unless the user explicitly
  // expanded/collapsed it themselves, which is never overridden.
  useEffect(() => {
    if (!userToggled) setOpen(streaming && !hasActions);
  }, [streaming, hasActions, userToggled]);

  // Keep the live text pinned to the bottom while it streams.
  useEffect(() => {
    if (streaming && open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [text, streaming, open]);

  if (!text) return null;

  const toggle = () => {
    setUserToggled(true);
    setOpen((v) => !v);
  };

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="group flex w-full items-center gap-2 px-0 py-1 text-left"
      >
        <span className="agent-brain" data-live={streaming ? "true" : "false"} aria-hidden="true">🧠</span>
        {streaming ? (
          <span className="agent-live-label text-[12.5px] font-semibold">Thinking</span>
        ) : (
          <span className="text-[12.5px] font-medium text-muted-foreground group-hover:text-foreground">
            {seconds ? `Thought for ${seconds}s` : "Thought process"}
          </span>
        )}
        {streaming && <CharCount chars={text.length} />}
        <span className="ml-auto text-muted-foreground transition-transform group-hover:text-foreground">
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="agent-rail ml-[7px] mt-0.5 mb-1 pl-3.5">
              <div
                ref={scrollRef}
                className="max-h-56 overflow-y-auto text-[13px] leading-[1.7] text-muted-foreground"
              >
                <p className="whitespace-pre-wrap">
                  {text}
                  {streaming && (
                    <span className="agent-caret ml-0.5 align-[-2px]" aria-hidden />
                  )}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
