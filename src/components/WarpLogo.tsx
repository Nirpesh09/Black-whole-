import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Official Warp logo — a circular warp-tunnel icon with a W letterform inside.
 * Brand colors: Indigo #6366f1, Light #818cf8, Violet #7c3aed.
 */
export function WarpLogo({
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
      aria-hidden="true"
    >
      <motion.svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        className="relative"
        animate={animated ? { rotate: 360 } : undefined}
        transition={animated ? { duration: 36, repeat: Infinity, ease: "linear" } : undefined}
      >
        <defs>
          <linearGradient id="wg" x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#818cf8" />
            <stop offset="50%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#7c3aed" />
          </linearGradient>
          <radialGradient id="wglow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#a5b4fc" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="60" cy="60" r="56" stroke="url(#wg)" strokeWidth="1.5" strokeOpacity="0.3" />
        <circle cx="60" cy="60" r="46" stroke="url(#wg)" strokeWidth="1" strokeOpacity="0.15" />
        <line x1="60" y1="6" x2="60" y2="32" stroke="#818cf8" strokeWidth="1.2" strokeOpacity="0.3" />
        <line x1="60" y1="88" x2="60" y2="114" stroke="#818cf8" strokeWidth="1.2" strokeOpacity="0.3" />
        <line x1="6" y1="60" x2="32" y2="60" stroke="#818cf8" strokeWidth="1.2" strokeOpacity="0.3" />
        <line x1="88" y1="60" x2="114" y2="60" stroke="#818cf8" strokeWidth="1.2" strokeOpacity="0.3" />
        <line x1="15" y1="15" x2="33" y2="33" stroke="#818cf8" strokeWidth="0.8" strokeOpacity="0.2" />
        <line x1="87" y1="87" x2="105" y2="105" stroke="#818cf8" strokeWidth="0.8" strokeOpacity="0.2" />
        <line x1="105" y1="15" x2="87" y2="33" stroke="#818cf8" strokeWidth="0.8" strokeOpacity="0.2" />
        <line x1="15" y1="105" x2="33" y2="87" stroke="#818cf8" strokeWidth="0.8" strokeOpacity="0.2" />
        <circle cx="60" cy="60" r="24" fill="url(#wglow)" />
        <circle cx="60" cy="60" r="22" fill="#0d0d1f" stroke="url(#wg)" strokeWidth="1.5" />
        <polyline
          points="46,50 51,70 60,56 69,70 74,50"
          fill="none"
          stroke="url(#wg)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="88" cy="78" r="2.5" fill="#6366f1" opacity="0.9" />
        <circle cx="95" cy="73" r="1.8" fill="#818cf8" opacity="0.6" />
        <circle cx="100" cy="67" r="1.2" fill="#a5b4fc" opacity="0.4" />
      </motion.svg>
    </div>
  );
}

export function WarpWordmark({ size = 36 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <WarpLogo size={size} animated={false} />
      <span
        className="font-display font-extrabold"
        style={{
          fontSize: 28,
          letterSpacing: "-1.5px",
          backgroundImage: "linear-gradient(90deg, #a5b4fc, #7c3aed)",
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
        }}
      >
        WARP
      </span>
    </div>
  );
}
