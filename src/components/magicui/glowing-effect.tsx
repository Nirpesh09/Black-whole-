// GlowingEffect — an absolutely-positioned radial glow that follows the cursor
// inside its relatively-positioned parent card, extending the page-level
// Spotlight idea down to individual cards. Pointer tracking is attached to the
// parent element; the glow itself is pointer-events-none and aria-hidden.

import { useEffect, useRef } from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";

import { cn } from "@/lib/utils";

interface GlowingEffectProps {
  className?: string;
  /** Glow diameter in px. */
  spread?: number;
  /** 0–1: peak glow strength. */
  proximity?: number;
  /** When true, renders nothing. */
  disabled?: boolean;
  /** Glow color at full strength. */
  color?: string;
}

export function GlowingEffect({
  className,
  spread = 320,
  proximity = 0.5,
  disabled = false,
  color = "var(--primary)",
}: GlowingEffectProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const mx = useMotionValue(-spread);
  const my = useMotionValue(-spread);
  const sx = useSpring(mx, { stiffness: 160, damping: 24 });
  const sy = useSpring(my, { stiffness: 160, damping: 24 });
  const opacity = useMotionValue(0);
  const background = useMotionTemplate`radial-gradient(${spread}px circle at ${sx}px ${sy}px, color-mix(in oklab, ${color} ${(proximity * 100).toFixed(0)}%, transparent), transparent 70%)`;

  useEffect(() => {
    if (disabled || reduceMotion) return;
    const parent = ref.current?.parentElement;
    if (!parent) return;

    function onMove(e: PointerEvent) {
      const rect = parent!.getBoundingClientRect();
      mx.set(e.clientX - rect.left);
      my.set(e.clientY - rect.top);
      opacity.set(1);
    }
    function onLeave() {
      opacity.set(0);
    }

    parent.addEventListener("pointermove", onMove, { passive: true });
    parent.addEventListener("pointerleave", onLeave);
    return () => {
      parent.removeEventListener("pointermove", onMove);
      parent.removeEventListener("pointerleave", onLeave);
    };
  }, [disabled, reduceMotion, mx, my, opacity]);

  if (disabled) return null;

  // Under prefers-reduced-motion, a soft static glow instead of a tracking one.
  if (reduceMotion) {
    return (
      <div
        aria-hidden="true"
        className={cn("pointer-events-none absolute inset-0", className)}
        style={{
          background: `radial-gradient(${spread}px circle at 50% 30%, color-mix(in oklab, ${color} ${(proximity * 50).toFixed(0)}%, transparent), transparent 70%)`,
        }}
      />
    );
  }

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      <motion.div className="absolute inset-0" style={{ background, opacity }} />
    </div>
  );
}
