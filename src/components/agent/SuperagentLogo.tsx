import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * SuperagentLogo — a "max-animated" mark for the Black Whole Superagent.
 * A living neural core: a pulsing gradient orb, three orbiting electrons on
 * tilted rings, and a soft breathing glow. Base44-superagent energy, Black Whole brand.
 */
export function SuperagentLogo({
  size = 40,
  animated = true,
  className,
}: {
  size?: number;
  animated?: boolean;
  className?: string;
}) {
  const ring = (i: number, rx: number, ry: number, rotate: number, dur: number, delay: number) => (
    <g transform={`rotate(${rotate} 60 60)`} key={i}>
      <ellipse
        cx="60"
        cy="60"
        rx={rx}
        ry={ry}
        fill="none"
        stroke="url(#sa-grad)"
        strokeWidth="1.4"
        strokeOpacity="0.35"
      />
      {/* Orbiting electron travelling around this ring */}
      <motion.g
        animate={animated ? { rotate: 360 } : undefined}
        transition={animated ? { duration: dur, repeat: Infinity, ease: "linear", delay } : undefined}
        style={{ transformOrigin: "60px 60px", transformBox: "fill-box" } as React.CSSProperties}
      >
        <motion.circle
          cx={60 + rx}
          cy="60"
          r="4"
          fill="url(#sa-grad)"
          animate={animated ? { r: [3.2, 4.6, 3.2] } : undefined}
          transition={animated ? { duration: 1.6, repeat: Infinity, ease: "easeInOut", delay } : undefined}
        />
      </motion.g>
    </g>
  );

  return (
    <div
      className={cn("relative", className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {/* Breathing outer glow */}
      {animated && (
        <motion.div
          className="absolute inset-0 rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(129,140,248,0.55), rgba(124,58,237,0) 70%)",
          }}
          animate={{ scale: [0.9, 1.15, 0.9], opacity: [0.5, 0.85, 0.5] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none" className="relative">
        <defs>
          <linearGradient id="sa-grad" x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#a5b4fc" />
            <stop offset="50%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#7c3aed" />
          </linearGradient>
          <radialGradient id="sa-core" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#c7d2fe" />
            <stop offset="55%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#4338ca" />
          </radialGradient>
        </defs>

        {/* Tilted orbital rings with orbiting electrons */}
        {ring(0, 50, 20, 0, 7, 0)}
        {ring(1, 50, 20, 60, 9, 0.4)}
        {ring(2, 50, 20, 120, 11, 0.8)}

        {/* Pulsing neural core */}
        <motion.circle
          cx="60"
          cy="60"
          r="18"
          fill="url(#sa-core)"
          animate={animated ? { r: [16, 20, 16] } : undefined}
          transition={animated ? { duration: 2.2, repeat: Infinity, ease: "easeInOut" } : undefined}
        />
        {/* Inner spark */}
        <motion.circle
          cx="60"
          cy="60"
          r="7"
          fill="#eef2ff"
          animate={animated ? { opacity: [0.65, 1, 0.65], r: [6, 8, 6] } : undefined}
          transition={animated ? { duration: 1.4, repeat: Infinity, ease: "easeInOut" } : undefined}
        />
      </svg>
    </div>
  );
}

export function SuperagentWordmark({ size = 34 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <SuperagentLogo size={size} />
      <span
        className="font-display font-extrabold"
        style={{
          fontSize: size * 0.62,
          letterSpacing: "-1px",
          backgroundImage: "linear-gradient(90deg, #818cf8, #7c3aed)",
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
        }}
      >
        Superagent
      </span>
    </div>
  );
}
