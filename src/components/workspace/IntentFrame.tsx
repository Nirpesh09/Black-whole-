// ---------------------------------------------------------------------------
// IntentFrame — what the agent understood before it acted.
//
// The server classifies every request (`data-classify`) with a real
// confidence score. This frame shows that classification honestly: the
// humanised intent and the confidence, nothing more. Renders nothing when
// no classification part has streamed yet.
// ---------------------------------------------------------------------------

import { motion } from "framer-motion";
import { ScanSearch } from "lucide-react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

const INTENT_LABEL: Record<string, string> = {
  code_generation: "Building",
  real_action: "Doing",
  conversation: "Chatting",
};

export function classifyFromParts(
  parts: AnyPart[],
): { intent: string; label: string; confidence: number } | null {
  let found: { intent: string; label: string; confidence: number } | null = null;
  for (const p of parts ?? []) {
    if (p?.type === "data-classify" && p?.data) {
      const intent = String(p.data.intent ?? "");
      found = {
        intent,
        label:
          (typeof p.data.path === "string" && INTENT_LABEL[p.data.path]) ||
          INTENT_LABEL[intent] ||
          intent ||
          "Working",
        confidence:
          typeof p.data.confidence === "number" ? Math.round(p.data.confidence * 100) : 0,
      };
    }
  }
  return found;
}

export function IntentFrame({ parts }: { parts: AnyPart[] }) {
  const classify = classifyFromParts(parts);
  if (!classify) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="flex items-center gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5"
      aria-label={`Understood as ${classify.label}`}
    >
      <ScanSearch className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      <p className="min-w-0 truncate text-[11.5px] text-slate-500">
        Understood as <span className="font-semibold text-slate-700">{classify.label}</span>
        {classify.confidence > 0 && (
          <span className="tabular-nums text-slate-400"> · {classify.confidence}% confidence</span>
        )}
      </p>
    </motion.div>
  );
}
