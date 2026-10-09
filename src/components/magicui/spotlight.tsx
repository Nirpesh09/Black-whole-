// Spotlight — a soft radial glow that follows the cursor, in the spirit of
// Aceternity UI's Spotlight. Renders a large blurred radial gradient whose
// center tracks the pointer with spring physics, fading in on mount.
// Purely decorative (pointer-events-none, aria-hidden).

import { useEffect, useRef } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useMotionTemplate } from "framer-motion";
import { cn } from "@/lib/utils";

interface SpotlightProps {
  className?: string;
  /** Size of the glow in px. */
  size?: number;
  /** Glow color at full strength. */
  color?: string;
  /** Peak opacity of the glow. */
  opacity?: number;
}

export function Spotlight({
  className,
  size = 640,
  color = "var(--primary)",
  opacity = 0.14,
}: SpotlightProps) {
  const ref = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(-size);
  const my = useMotionValue(-size);
  const sx = useSpring(mx, { stiffness: 120, damping: 20 });
  const sy = useSpring(my, { stiffness: 120, damping: 20 });
  const background = useMotionTemplate`radial-gradient(${size}px circle at ${sx}px ${sy}px, color-mix(in oklab, ${color} ${Math.round(opacity * 100)}%, transparent), transparent 65%)`;
  const reduceMotion = useReducedMotion();

  // Track on window: this layer is pointer-events-none so it never receives
  // its own pointer events. Skipped entirely under prefers-reduced-motion,
  // where a static centered glow is rendered instead.
  useEffect(() => {
    if (reduceMotion) return;
    function onMove(e: PointerEvent) {
      const rect = ref.current?.getBoundingClientRect();
      if (!rect) return;
      mx.set(e.clientX - rect.left);
      my.set(e.clientY - rect.top);
    }
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [mx, my, reduceMotion]);

  if (reduceMotion) {
    return (
      <div
        ref={ref}
        aria-hidden="true"
        className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
      >
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(${size}px circle at 50% 40%, color-mix(in oklab, ${color} ${Math.round(opacity * 100)}%, transparent), transparent 65%)`,
          }}
        />
      </div>
    );
  }

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      <motion.div
        className="absolute inset-0"
        style={{ background }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.2 }}
      />
    </div>
  );
}
