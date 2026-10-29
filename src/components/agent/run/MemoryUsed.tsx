// ---------------------------------------------------------------------------
// MemoryUsed — the durable facts this run started with.
//
// A single quiet line under the agent's name: what it already knew about the
// user before they typed. Expanding shows the real saved memories (a hairline
// rail, kind tag, the fact itself) — no card, no chrome, same language as the
// reasoning stream beside it.
//
// Everything renders from the real `data-memory` part the server streams, so a
// run with no saved memory shows nothing at all. Nothing is fabricated.
// ---------------------------------------------------------------------------

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Sparkles } from "lucide-react";
import type { ActivityMemory } from "@/components/agent/activity";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

const INK = "var(--run-ink, var(--foreground))";
const MUTED = "var(--run-ink-meta, var(--muted-foreground))";
const FAINT = "var(--muted-foreground)";

function memoriesFromParts(parts: AnyPart[]): ActivityMemory[] {
  let found: ActivityMemory[] = [];
  for (const part of parts ?? []) {
    if (part?.type === "data-memory" && Array.isArray(part.data?.items)) {
      found = part.data.items as ActivityMemory[];
    }
  }
  return found;
}

export function MemoryUsed({ parts }: { parts: AnyPart[] }) {
  const items = useMemo(() => memoriesFromParts(parts), [parts]);
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();

  if (!items.length) return null;

  const label = `${items.length} ${items.length === 1 ? "memory" : "memories"}`;

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="group flex w-full items-center gap-1.5 py-1 text-left"
      >
        <Sparkles className="h-3 w-3 shrink-0" style={{ color: FAINT }} aria-hidden="true" />
        <span className="text-[12px]" style={{ color: MUTED }}>
          Remembered <span style={{ color: INK }}>{label}</span> about you
        </span>
        <motion.span
          animate={{ rotate: open ? 0 : -90 }}
          transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
          className="shrink-0"
          style={{ color: FAINT }}
        >
          <ChevronDown className="h-3 w-3" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <ul className="ml-[5px] space-y-1 border-l py-1 pl-3" style={{ borderColor: FAINT }}>
              {items.map((item) => (
                <li key={item.id} className="text-[12px] leading-5" style={{ color: MUTED }}>
                  <span
                    className="mr-1.5 rounded px-1 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                    style={{
                      background: "color-mix(in srgb, currentColor 10%, transparent)",
                      color: INK,
                    }}
                  >
                    {item.kind}
                  </span>
                  {item.content}
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
