// ---------------------------------------------------------------------------
// ThinkingStream — the agent's real reasoning, shown honestly.
//
// While the run streams: a breathing glow, live reasoning text with a caret,
// auto-scrolling. The user can pull it open to read every word.
// When the run settles: collapsed to a quiet "Thinking" row — the user's
// explicit expand/collapse choice is never overridden.
//
// Renders nothing when the model streamed no reasoning — it never fabricates
// plausible-looking thoughts.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Brain, ChevronDown, ChevronRight } from "lucide-react";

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
}: {
  parts: AnyPart[];
  streaming: boolean;
}) {
  const text = reasoningText(parts);
  const [open, setOpen] = useState(streaming);
  const [userToggled, setUserToggled] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-open while streaming unless the user explicitly collapsed it.
  useEffect(() => {
    if (!userToggled) setOpen(streaming);
  }, [streaming, userToggled]);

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
        className="group flex items-center gap-1.5 rounded-md px-1 py-1 text-left"
      >
        <span
          className={`flex h-5 w-5 items-center justify-center rounded-full ${
            streaming ? "run-chip-breathe bg-indigo-100" : "bg-slate-100"
          }`}
        >
          <Brain className={`h-3 w-3 ${streaming ? "text-indigo-600" : "text-slate-400"}`} />
        </span>
        <span className="text-[11.5px] font-medium text-slate-500 group-hover:text-slate-700">
          {streaming ? "Thinking" : "Thought process"}
        </span>
        {streaming && (
          <span className="ml-1 inline-block h-3 w-[2px] animate-pulse bg-indigo-500" aria-hidden />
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
            <motion.div
              ref={scrollRef}
              animate={
                streaming
                  ? { boxShadow: ["0 0 0 0 rgba(99,102,241,0.18)", "0 0 0 6px rgba(99,102,241,0)"] }
                  : { boxShadow: "0 0 0 0 rgba(99,102,241,0)" }
              }
              transition={
                streaming
                  ? { duration: 1.9, repeat: Infinity, ease: "easeInOut" }
                  : { duration: 0.3 }
              }
              className={`mt-1 max-h-56 overflow-y-auto rounded-lg border px-3 py-2.5 text-[12px] leading-5 ${
                streaming
                  ? "border-indigo-200 bg-indigo-50/40 text-slate-600"
                  : "border-slate-200 bg-slate-50 text-slate-500"
              }`}
            >
              <p className="whitespace-pre-wrap">
                {text}
                {streaming && (
                  <span className="ml-0.5 inline-block h-3.5 w-[2px] animate-pulse bg-indigo-500 align-[-2px]" aria-hidden />
                )}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
