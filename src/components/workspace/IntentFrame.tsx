// ---------------------------------------------------------------------------
// IntentFrame — what the agent understood before it acted.
//
// The server classifies every request (`data-classify`) with a real
// confidence score. This shows that classification honestly as a subtle
// inline line — no card, no border, just flowing chat text.
// Renders nothing when no classification part has streamed yet.
// ---------------------------------------------------------------------------

import { motion } from "framer-motion";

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
    <motion.p
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
      className="text-[12px] text-slate-400"
      aria-label={`Understood as ${classify.label}`}
    >
      Understood as <span className="font-medium text-slate-500">{classify.label}</span>
      {classify.confidence > 0 && (
        <span className="tabular-nums"> · {classify.confidence}%</span>
      )}
    </motion.p>
  );
}
