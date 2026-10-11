// ---------------------------------------------------------------------------
// ThinkingStream — the agent's real reasoning, shown honestly.
//
// While the agent thinks: auto-expanded pull-down with live reasoning text
// and a caret, auto-scrolling. The moment the live action stream starts
// (first tool call), the pull-down auto-collapses ("pulls up") so the
// activity feed takes focus.
// When the run settles: collapsed to a quiet "Thinking" row — the user's
// explicit expand/collapse choice is never overridden.
//
// Rendered as clean inline text — no card, no border, no background box.
// Renders nothing when the model streamed no reasoning — it never fabricates
// plausible-looking thoughts.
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
        className="group flex items-center gap-1.5 px-0 py-0.5 text-left"
      >
        <span className="text-[12px] text-slate-400 group-hover:text-slate-600">
          {streaming ? "Thinking" : "Thought process"}
        </span>
        {streaming && (
          <span className="inline-block h-3 w-[2px] animate-pulse bg-indigo-400" aria-hidden />
        )}
        <span className="text-slate-300 transition-transform group-hover:text-slate-500">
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
            <div
              ref={scrollRef}
              className="mt-1 max-h-56 overflow-y-auto text-[12.5px] leading-6 text-slate-500"
            >
              <p className="whitespace-pre-wrap">
                {text}
                {streaming && (
                  <span className="ml-0.5 inline-block h-3.5 w-[2px] animate-pulse bg-indigo-400 align-[-2px]" aria-hidden />
                )}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
