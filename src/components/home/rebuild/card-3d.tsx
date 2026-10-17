import { useRef, useState } from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";

// Aceternity "3D Card Effect": pointer-tilting card with inner parallax layers.
export function Card3D({
  children,
  className,
  intensity = 12,
}: {
  children: React.ReactNode;
  className?: string;
  intensity?: number;
}) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const rx = useSpring(0, { stiffness: 180, damping: 18 });
  const ry = useSpring(0, { stiffness: 180, damping: 18 });
  const layerX = useTransform(ry, [-intensity, intensity], [10, -10]);
  const layerY = useTransform(rx, [intensity, -intensity], [10, -10]);

  return (
    <motion.div
      ref={ref}
      onMouseMove={(e) => {
        if (reduce) return;
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        ry.set(px * intensity);
        rx.set(-py * intensity);
        setHover(true);
      }}
      onMouseLeave={() => {
        rx.set(0);
        ry.set(0);
        setHover(false);
      }}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900 }}
      className={cn("relative will-change-transform", className)}
    >
      {children instanceof Array ? null : children}
      <motion.div
        style={{ x: layerX, y: layerY }}
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
      >
        <div
          className={cn(
            "absolute inset-0 rounded-[inherit] transition-opacity duration-300",
            hover ? "opacity-100" : "opacity-0",
          )}
          style={{
            background:
              "radial-gradient(420px circle at 50% 0%, color-mix(in oklab, var(--primary) 16%, transparent), transparent 60%)",
          }}
        />
      </motion.div>
    </motion.div>
  );
}
