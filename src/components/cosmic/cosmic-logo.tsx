import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export function CosmicLogo({
  size = 40,
  animated = true,
  className,
}: {
  size?: number;
  animated?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn("relative", className)}
      style={{ width: size, height: size }}
    >
      {/* glow */}
      <div
        className="absolute inset-0 rounded-full blur-md"
        style={{
          background:
            "radial-gradient(circle, oklch(0.65 0.205 295 / 0.8), transparent 70%)",
        }}
      />
      <motion.svg
        viewBox="0 0 48 48"
        width={size}
        height={size}
        className="relative"
        animate={animated ? { rotate: 360 } : undefined}
        transition={animated ? { duration: 24, repeat: Infinity, ease: "linear" } : undefined}
      >
        <defs>
          <linearGradient id="cosmicGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="oklch(0.7 0.2 295)" />
            <stop offset="100%" stopColor="oklch(0.8 0.13 200)" />
          </linearGradient>
        </defs>
        {/* orbit rings */}
        <ellipse cx="24" cy="24" rx="20" ry="8" fill="none" stroke="url(#cosmicGrad)" strokeWidth="1.5" opacity="0.6" transform="rotate(30 24 24)" />
        <ellipse cx="24" cy="24" rx="20" ry="8" fill="none" stroke="url(#cosmicGrad)" strokeWidth="1.5" opacity="0.6" transform="rotate(-30 24 24)" />
        {/* core */}
        <circle cx="24" cy="24" r="6" fill="url(#cosmicGrad)" />
      </motion.svg>
    </div>
  );
}

export function CosmicWordmark({ size = 40 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <CosmicLogo size={size} />
      <span className="font-display text-xl font-semibold tracking-tight">
        Cosmic<span className="text-gradient-cosmic"> AI</span>
      </span>
    </div>
  );
}
