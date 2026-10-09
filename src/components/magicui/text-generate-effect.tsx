// TextGenerateEffect — renders `words` word-by-word with a blur + fade + rise
// stagger, the "AI typing" reveal. SSR-safe: no window access at module scope.

import { motion, useReducedMotion } from "framer-motion";

import { cn } from "@/lib/utils";

interface TextGenerateEffectProps {
  words: string;
  className?: string;
  /** Stagger delay between words, in seconds. */
  duration?: number;
  /** Apply the blur-in filter on each word. */
  filter?: boolean;
}

export function TextGenerateEffect({
  words,
  className,
  duration = 0.08,
  filter = true,
}: TextGenerateEffectProps) {
  const reduceMotion = useReducedMotion();
  const list = words.split(" ");

  // Under prefers-reduced-motion the full text is in the DOM with no animation.
  if (reduceMotion) {
    return <span className={className}>{words}</span>;
  }

  return (
    <span className={cn("inline", className)}>
      {list.map((word, i) => (
        <motion.span
          key={`${word}-${i}`}
          className="inline-block will-change-transform"
          initial={{ opacity: 0, filter: filter ? "blur(8px)" : "blur(0px)", y: 8 }}
          whileInView={{ opacity: 1, filter: "blur(0px)", y: 0 }}
          viewport={{ once: true, margin: "-40px" }}
          transition={{ duration: 0.5, delay: i * duration, ease: [0.22, 1, 0.36, 1] }}
        >
          {word}
          {i < list.length - 1 ? " " : ""}
        </motion.span>
      ))}
    </span>
  );
}
