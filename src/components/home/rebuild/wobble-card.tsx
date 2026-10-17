import { useRef, useState } from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";
import { cn } from "@/lib/utils";

// Aceternity "Wobble Card": playful flex-following gradient card.
export function WobbleCard({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 150, damping: 20 });
  const sy = useSpring(my, { stiffness: 150, damping: 20 });
  const transform = useMotionTemplate`translateX(${sx}px) translateY(${sy}px)`;
  const [glowPos, setGlowPos] = useState({ x: 50, y: 50 });

  return (
    <div
      ref={ref}
      onMouseMove={(e) => {
        if (reduce) return;
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        mx.set(px * 22);
        my.set(py * 22);
        setGlowPos({ x: (px + 0.5) * 100, y: (py + 0.5) * 100 });
      }}
      onMouseLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      className={cn(
        "relative overflow-hidden rounded-3xl border border-white/10 bg-card/70",
        className,
      )}
    >
      <motion.div style={reduce ? undefined : { transform }} className="h-full">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(480px circle at ${glowPos.x}% ${glowPos.y}%, color-mix(in oklab, var(--primary) 14%, transparent), transparent 65%)`,
          }}
        />
        {children}
      </motion.div>
    </div>
  );
}
