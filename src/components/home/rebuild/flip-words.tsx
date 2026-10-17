import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

// Aceternity "Flip Words": one slot in a sentence cycles through words.
export function FlipWords({
  words,
  intervalMs = 2200,
  className,
}: {
  words: string[];
  intervalMs?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const id = window.setInterval(() => setI((v) => (v + 1) % words.length), intervalMs);
    return () => window.clearInterval(id);
  }, [reduce, intervalMs, words.length]);

  return (
    <span className={cn("relative inline-grid overflow-hidden", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={words[i]}
          initial={reduce ? { opacity: 0 } : { y: "0.9em", opacity: 0, rotateX: -60 }}
          animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1, rotateX: 0 }}
          exit={reduce ? { opacity: 0 } : { y: "-0.9em", opacity: 0, rotateX: 60 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="col-start-1 row-start-1 inline-block text-primary"
        >
          {words[i]}
        </motion.span>
      </AnimatePresence>
      <span className="invisible col-start-1 row-start-1">
        {words.reduce((a, b) => (a.length > b.length ? a : b), "")}
      </span>
    </span>
  );
}
