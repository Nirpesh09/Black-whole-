import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AgentOrb } from "./AgentOrb";

// Lovable-style "alive" thinking indicator.
// Sequence: pulse (orb wakes) → plan (short intent line) → rotating status →
// crossfade between phrases → collapses into a compact pill once real tokens arrive.
//
// It is DRIVEN by the real stream: `phase` reflects useChat status, and
// `kind`/`toolCount` come from the actual running SSE tool parts (never scripted).

export type ThinkKind =
  | "reasoning"
  | "search"
  | "file"
  | "command"
  | "deploy"
  | "data"
  | null;

const KIND_META: Record<
  Exclude<ThinkKind, null>,
  { color: string; verb: string; steps: string[] }
> = {
  reasoning: {
    color: "#6366F1",
    verb: "Thinking",
    steps: ["Reading your request", "Mapping out the approach", "Reasoning through it"],
  },
  search: {
    color: "#06B6D4",
    verb: "Searching",
    steps: ["Querying the live web", "Scanning fresh sources", "Pulling the best results"],
  },
  file: {
    color: "#F59E0B",
    verb: "Building",
    steps: ["Drafting the layout", "Writing the markup", "Polishing the design"],
  },
  command: {
    color: "#10B981",
    verb: "Running",
    steps: ["Preparing the action", "Executing", "Reading the result"],
  },
  deploy: {
    color: "#8B5CF6",
    verb: "Deploying",
    steps: ["Bundling output", "Rendering live preview", "Finishing up"],
  },
  data: {
    color: "#EC4899",
    verb: "Analyzing",
    steps: ["Loading project data", "Inspecting content", "Summarizing findings"],
  },
};

const IDLE_STEPS = ["Warming up", "Thinking", "Working through it", "Almost there"];

export function ThinkingStatus({
  kind = null,
  toolCount = 0,
  compact = false,
}: {
  kind?: ThinkKind;
  toolCount?: number;
  compact?: boolean;
}) {
  const meta = kind ? KIND_META[kind] : null;
  const steps = useMemo(() => meta?.steps ?? IDLE_STEPS, [meta]);
  const [i, setI] = useState(0);

  // Rotate the status phrase with a gentle crossfade.
  useEffect(() => {
    setI(0);
    const t = setInterval(() => setI((p) => (p + 1) % steps.length), 1600);
    return () => clearInterval(t);
  }, [steps]);

  const color = meta?.color ?? "#6366F1";
  const verb = meta?.verb ?? "Thinking";

  if (compact) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium"
        style={{ background: `${color}14`, color }}
      >
        <span className="relative flex h-1.5 w-1.5">
          <span
            className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
            style={{ background: color }}
          />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: color }} />
        </span>
        {verb}…
      </span>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      className="flex items-center gap-3"
    >
      <div className="grid h-8 w-8 shrink-0 place-items-center">
        <AgentOrb size={32} state="thinking" />
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium" style={{ color: "#1A1A1A" }}>
            {verb}
          </span>
          {toolCount > 1 && (
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
              style={{ background: `${color}14`, color }}
            >
              {toolCount} steps in parallel
            </span>
          )}
          {/* Animated equalizer dots */}
          <span className="flex items-end gap-0.5" aria-hidden>
            {[0, 1, 2].map((d) => (
              <motion.span
                key={d}
                className="w-1 rounded-full"
                style={{ background: color }}
                animate={{ height: [4, 11, 4] }}
                transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15, ease: "easeInOut" }}
              />
            ))}
          </span>
        </div>

        <div className="relative mt-0.5 h-4 overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.p
              key={i}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.35 }}
              className="absolute text-xs"
              style={{ color: "#6B6B6B" }}
            >
              {steps[i]}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
