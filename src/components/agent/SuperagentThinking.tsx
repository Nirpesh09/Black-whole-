import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import { SuperagentLogo } from "./SuperagentLogo";

const THOUGHTS = [
  "Understanding your request…",
  "Reasoning through the best approach…",
  "Checking what tools I need…",
  "Connecting the dots…",
  "Composing a response…",
  "Almost there…",
];

/**
 * SuperagentThinking — a "max" animated thinking indicator.
 * Living logo + a shifting stream of thoughts + an equalizer pulse.
 */
export function SuperagentThinking() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((p) => (p + 1) % THOUGHTS.length), 1600);
    return () => clearInterval(id);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-3 rounded-2xl border px-4 py-3"
      style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}
    >
      <SuperagentLogo size={34} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-semibold" style={{ color: "#1A1A1A" }}>
            Thinking
          </span>
          <span className="inline-flex gap-[3px]">
            {[0, 1, 2].map((d) => (
              <motion.span
                key={d}
                className="h-1 w-1 rounded-full"
                style={{ background: "#6366F1" }}
                animate={{ scale: [0.5, 1.3, 0.5], opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 1, delay: d * 0.18, repeat: Infinity, ease: "easeInOut" }}
              />
            ))}
          </span>
        </div>
        <div className="mt-0.5 h-4 overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.p
              key={i}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
              className="truncate text-xs"
              style={{ color: "#6B6B6B" }}
            >
              {THOUGHTS[i]}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
      {/* Equalizer */}
      <div className="flex h-6 items-end gap-[3px]">
        {[0, 1, 2, 3, 4].map((b) => (
          <motion.span
            key={b}
            className="w-1 rounded-full"
            style={{ background: "#6366F1" }}
            animate={{ height: ["5px", `${10 + Math.sin(b) * 8 + 8}px`, "5px"] }}
            transition={{ duration: 0.9, delay: b * 0.12, repeat: Infinity, ease: "easeInOut" }}
          />
        ))}
      </div>
    </motion.div>
  );
}
