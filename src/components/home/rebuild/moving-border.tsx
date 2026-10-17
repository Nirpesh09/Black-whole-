import { useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

// Aceternity "Moving Border" button: a light chases around the border ring.
export function MovingBorder({
  as: Component = "button",
  children,
  duration = 3000,
  radius = "0.75rem",
  className,
  ...rest
}: React.ComponentProps<"button"> & {
  as?: "button" | "div";
  duration?: number;
  radius?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  return (
    <Component
      {...(rest as object)}
      className={cn("relative overflow-hidden p-[1.5px] text-sm font-semibold", className)}
      style={{ borderRadius: radius }}
    >
      <div
        ref={ref}
        aria-hidden="true"
        className="absolute inset-0"
        style={{ borderRadius: `calc(${radius} - 1px)` }}
      >
        {reduce ? (
          <div
            className="absolute inset-0 bg-primary/40"
            style={{ borderRadius: `calc(${radius} - 1px)` }}
          />
        ) : (
          <motion.div
            className="absolute inset-0"
            style={{ borderRadius: `calc(${radius} - 1px)` }}
          >
            <div
              className="moving-border-comet h-full w-[220%]"
              style={{
                animationDuration: `${duration}ms`,
                borderRadius: `calc(${radius} - 1px)`,
              }}
            />
          </motion.div>
        )}
      </div>
      <div
        className="relative z-10 flex h-full w-full items-center justify-center border border-white/10 bg-background text-foreground"
        style={{ borderRadius: `calc(${radius} - 1.5px)` }}
      >
        {children}
      </div>
      <style>{`
        .moving-border-comet {
          background: conic-gradient(from 0deg, transparent 0 78%, color-mix(in oklab, var(--primary) 90%, white) 92%, transparent 100%);
          animation: moving-border-spin linear infinite;
        }
        @keyframes moving-border-spin { to { transform: rotate(1turn); } }
      `}</style>
    </Component>
  );
}
