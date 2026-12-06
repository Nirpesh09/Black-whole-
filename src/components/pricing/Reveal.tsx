/**
 * Small scroll-reveal wrapper for the pricing page.
 *
 * Deliberately fails open: if IntersectionObserver is missing, the visitor
 * prefers reduced motion, or the observer never fires, the content is shown
 * anyway after a short fallback. The project has been bitten by reveal
 * animations that left real content invisible, so this never hides anything
 * for longer than one animation beat.
 */
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

export function Reveal({
  children,
  index = 0,
  className,
}: {
  children: React.ReactNode;
  index?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || reduceMotion || typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.04 },
    );
    observer.observe(node);

    // Fail open: never leave content hidden if the observer stays silent.
    const fallback = window.setTimeout(() => setShown(true), 1200);

    return () => {
      observer.disconnect();
      window.clearTimeout(fallback);
    };
  }, [reduceMotion]);

  return (
    <motion.div
      ref={ref}
      animate={
        shown
          ? { opacity: 1, y: 0, filter: "blur(0px)" }
          : { opacity: 0, y: 16, filter: "blur(6px)" }
      }
      className={className}
      initial={false}
      transition={{
        duration: 0.5,
        delay: Math.min(index * 0.07, 0.35),
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </motion.div>
  );
}
