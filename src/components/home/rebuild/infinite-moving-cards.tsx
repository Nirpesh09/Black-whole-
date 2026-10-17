import { cn } from "@/lib/utils";
import { useReducedMotion } from "framer-motion";

// Aceternity "Infinite Moving Cards": a CSS marquee that pauses on hover.
export function InfiniteMovingCards({
  children,
  direction = "left",
  speedSec = 45,
  pauseOnHover = true,
  className,
}: {
  children: React.ReactNode;
  direction?: "left" | "right" | "up" | "down";
  speedSec?: number;
  pauseOnHover?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const vertical = direction === "up" || direction === "down";
  const axis = vertical ? "vertical" : "horizontal";

  if (reduce) {
    return <div className={cn("flex flex-wrap gap-4", className)}>{children}</div>;
  }

  return (
    <div
      className={cn(
        "group relative overflow-hidden",
        vertical
          ? "h-[520px] [mask-image:linear-gradient(to_bottom,transparent,white_12%,white_88%,transparent)]"
          : "[mask-image:linear-gradient(to_right,transparent,white_12%,white_88%,transparent)]",
        className,
      )}
    >
      <div
        className={cn(
          "flex w-max min-w-full shrink-0 gap-4",
          vertical ? "flex-col" : "flex-row items-stretch",
          pauseOnHover && "group-hover:[animation-play-state:paused]",
        )}
        style={{
          animation: `marquee-${axis}-${direction} ${speedSec}s linear infinite`,
        }}
      >
        {children}
        {children}
      </div>
      <style>{`
        @keyframes marquee-horizontal-left  { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @keyframes marquee-horizontal-right { from { transform: translateX(-50%); } to { transform: translateX(0); } }
        @keyframes marquee-vertical-up      { from { transform: translateY(0); } to { transform: translateY(-50%); } }
        @keyframes marquee-vertical-down    { from { transform: translateY(-50%); } to { transform: translateY(0); } }
      `}</style>
    </div>
  );
}
