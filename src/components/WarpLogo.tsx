import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

// Black Whole mark — the ring only (no wordmark). A white accretion-disk ring
// tilted -20°, passing behind the top of the event horizon and in front at
// the bottom, with the hole knocked out so the background shows through.
function RingMark({ id }: { id: string }) {
  return (
    <g>
      <defs>
        <clipPath id={`rg-front-${id}`}>
          <rect x="0" y="60" width="120" height="60" transform="rotate(-20 60 60)" />
        </clipPath>
        <mask id={`rg-hole-${id}`}>
          <rect x="0" y="0" width="120" height="120" fill="#ffffff" />
          <circle cx="60" cy="60" r="25" fill="#000000" />
        </mask>
      </defs>
      <g mask={`url(#rg-hole-${id})`} fill="none" stroke="currentColor" strokeWidth="11">
        <ellipse
          cx="60"
          cy="60"
          rx="52"
          ry="18"
          transform="rotate(-20 60 60)"
          strokeLinecap="round"
        />
        <g clipPath={`url(#rg-front-${id})`}>
          <ellipse cx="60" cy="60" rx="52" ry="18" transform="rotate(-20 60 60)" />
        </g>
      </g>
    </g>
  );
}

export function WarpLogo({
  size = 40,
  animated = true,
  className,
}: {
  size?: number;
  animated?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const reduceMotion = useReducedMotion();
  const animate = animated && !reduceMotion;
  return (
    <div
      className={cn("relative shrink-0 text-foreground", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label="Black Whole"
    >
      <motion.svg
        viewBox="0 0 120 120"
        className="h-full w-full"
        style={{ filter: "drop-shadow(0 0 10px rgba(232, 121, 249, 0.35))" }}
        animate={animate ? { scale: [1, 1.05, 1] } : undefined}
        transition={animate ? { duration: 7.2, repeat: Infinity, ease: "easeInOut" } : undefined}
      >
        <RingMark id={uid} />
      </motion.svg>
    </div>
  );
}

// Ring only — the wordmark text was intentionally removed (brand decision:
// the ring is the logo, no name).
export function WarpWordmark({ size = 36 }: { size?: number }) {
  return <WarpLogo size={size} animated={false} />;
}
