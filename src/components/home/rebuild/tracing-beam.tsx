import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";

// Aceternity "Tracing Beam": a vertical beam that fills with scroll progress.
export function TracingBeam({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 20%", "end 65%"],
  });
  const scaleY = useSpring(scrollYProgress, { stiffness: 120, damping: 24, mass: 0.4 });
  const height = useTransform(scaleY, (v) => `${Math.round(v * 100)}%`);

  return (
    <div ref={ref} className={cn("relative", className)}>
      {!reduce && (
        <div className="absolute left-4 top-0 hidden h-full w-px bg-border/70 sm:block md:left-1/2 md:-translate-x-1/2">
          <motion.div
            style={{ height }}
            className="w-full origin-top bg-gradient-to-b from-primary via-primary/80 to-transparent shadow-[0_0_12px_color-mix(in_oklab,var(--primary)_60%,transparent)]"
          />
        </div>
      )}
      {children}
    </div>
  );
}
