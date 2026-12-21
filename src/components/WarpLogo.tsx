import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

// The B glyph is extracted from the owner's BLCW wordmark for square slots.
const MARK =
  "M0 0 L79 0 L96 16 L96 36 L84 49 L96 60 L96 83 L78 100 L0 100 Z M28 21 L63 21 L68 26 L68 34 L63 39 L28 39 Z M28 60 L63 60 L68 65 L68 74 L63 79 L28 79 Z";
const WORDMARK =
  "M0 0 L79 0 L96 16 L96 36 L84 49 L96 60 L96 83 L78 100 L0 100 Z M28 21 L63 21 L68 26 L68 34 L63 39 L28 39 Z M28 60 L63 60 L68 65 L68 74 L63 79 L28 79 Z M104 0 L134 0 L134 74 L180 74 L180 100 L104 100 Z M207 0 L266 0 L282 16 L282 37 L253 37 L253 30 L248 25 L220 25 L215 31 L215 70 L220 75 L248 75 L253 70 L253 63 L282 63 L282 84 L266 100 L207 100 L186 79 L186 21 Z M286 0 L316 0 L328 57 L346 0 L370 0 L384 57 L400 0 L430 0 L399 100 L369 100 L356 53 L339 100 L308 100 Z";

export function WarpLogo({
  size = 40,
  animated = true,
  className,
}: {
  size?: number;
  animated?: boolean;
  className?: string;
}) {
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
        aria-hidden="true"
        animate={animate ? { scale: [1, 1.05, 1] } : undefined}
        transition={animate ? { duration: 7.2, repeat: Infinity, ease: "easeInOut" } : undefined}
      >
        <path
          fill="currentColor"
          fillRule="evenodd"
          transform="matrix(1 0 -.18 1 20 10)"
          d={MARK}
        />
      </motion.svg>
    </div>
  );
}

export function WarpWordmark({ size = 36 }: { size?: number }) {
  return (
    <svg
      role="img"
      aria-label="BLCW — Black Whole"
      viewBox="0 0 453 106"
      className="block shrink-0"
      width={size * 3.2}
      height={(size * 3.2 * 106) / 453}
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        transform="matrix(1 0 -.18 1 20 3)"
        d={WORDMARK}
      />
    </svg>
  );
}
