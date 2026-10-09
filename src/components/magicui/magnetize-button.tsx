// MagnetizeButton — a wrapper that pulls its child toward the cursor when the
// pointer comes within `radius` px of the element, using framer-motion springs,
// and snaps back when the pointer leaves the zone. The child itself stays fully
// clickable; only its position is translated.

import { useEffect, useRef, type ReactNode } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";

import { cn } from "@/lib/utils";

interface MagnetizeButtonProps {
  children: ReactNode;
  className?: string;
  /** 0–1: how strongly the child follows the cursor. */
  strength?: number;
  /** Activation radius in px around the element's bounding box. */
  radius?: number;
  /** When true, no magnetic motion is applied. */
  disabled?: boolean;
}

export function MagnetizeButton({
  children,
  className,
  strength = 0.35,
  radius = 120,
  disabled = false,
}: MagnetizeButtonProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const x = useSpring(useMotionValue(0), { stiffness: 200, damping: 16, mass: 0.4 });
  const y = useSpring(useMotionValue(0), { stiffness: 200, damping: 16, mass: 0.4 });
  const engaged = useRef(false);

  useEffect(() => {
    if (disabled || reduceMotion) return;

    function onMove(e: PointerEvent) {
      if (e.pointerType === "touch") return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      // Activation zone: the element's own extent plus `radius` on all sides.
      const maxDist = Math.hypot(rect.width, rect.height) / 2 + radius;
      if (dist < maxDist) {
        engaged.current = true;
        // Pull toward the cursor, fading out toward the edge of the zone.
        const pull = strength * (1 - dist / maxDist);
        x.set(dx * pull);
        y.set(dy * pull);
      } else if (engaged.current) {
        engaged.current = false;
        x.set(0);
        y.set(0);
      }
    }

    function onLeave() {
      engaged.current = false;
      x.set(0);
      y.set(0);
    }

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [disabled, reduceMotion, radius, strength, x, y]);

  return (
    <motion.div ref={ref} style={{ x, y }} className={cn("inline-block", className)}>
      {children}
    </motion.div>
  );
}
