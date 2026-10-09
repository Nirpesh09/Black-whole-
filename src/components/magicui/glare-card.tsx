// GlareCard — a card that tilts toward the pointer in 3-D (capped at ~10deg)
// with a light-glare sweep following the cursor across the surface. The root
// carries the `group/tilt` name so existing `group-hover/tilt:` utilities keep
// working, matching the older TiltCard convention.

import {
  useRef,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";

import { cn } from "@/lib/utils";

interface GlareCardProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** Maximum tilt in degrees. */
  maxTilt?: number;
  /** Glare highlight color. */
  glareColor?: string;
}

export function GlareCard({
  children,
  className,
  style,
  maxTilt = 10,
  glareColor = "#ffffff",
}: GlareCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rotateX = useSpring(useTransform(my, [0, 1], [maxTilt, -maxTilt]), {
    stiffness: 200,
    damping: 20,
  });
  const rotateY = useSpring(useTransform(mx, [0, 1], [-maxTilt, maxTilt]), {
    stiffness: 200,
    damping: 20,
  });
  const glareX = useTransform(mx, (v) => `${(v * 100).toFixed(1)}%`);
  const glareY = useTransform(my, (v) => `${(v * 100).toFixed(1)}%`);
  const glareOpacity = useMotionValue(0);
  const glare = useMotionTemplate`radial-gradient(480px circle at ${glareX} ${glareY}, ${glareColor} 0%, transparent 55%)`;

  function onMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType === "touch") return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    mx.set((e.clientX - rect.left) / rect.width);
    my.set((e.clientY - rect.top) / rect.height);
    glareOpacity.set(0.14);
  }

  function onLeave() {
    mx.set(0.5);
    my.set(0.5);
    glareOpacity.set(0);
  }

  return (
    <div style={{ perspective: 1200 }} className="h-full">
      <motion.div
        ref={ref}
        onPointerMove={reduceMotion ? undefined : onMove}
        onPointerLeave={onLeave}
        style={{
          rotateX: reduceMotion ? 0 : rotateX,
          rotateY: reduceMotion ? 0 : rotateY,
          transformStyle: "preserve-3d",
          ...style,
        }}
        className={cn("group/tilt relative h-full overflow-hidden rounded-2xl", className)}
      >
        {children}
        {/* Light-glare sweep across the surface. */}
        <motion.div
          aria-hidden="true"
          style={{ background: glare, opacity: reduceMotion ? 0 : glareOpacity }}
          className="pointer-events-none absolute inset-0 mix-blend-overlay"
        />
      </motion.div>
    </div>
  );
}
