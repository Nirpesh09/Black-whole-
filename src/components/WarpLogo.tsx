import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import logoAsset from "@/assets/warp-logo.jpeg.asset.json";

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
      className={cn("relative shrink-0 overflow-hidden rounded-full", className)}
      style={{ width: size, height: size }}
    >
      <motion.img
        src={logoAsset.url}
        alt="Black Hole"
        className="h-full w-full object-cover"
        animate={animated ? { scale: [1, 1.035, 1] } : undefined}
        transition={animated ? { duration: 4.8, repeat: Infinity, ease: "easeInOut" } : undefined}
      />
    </div>
  );
}

export function WarpWordmark({ size = 36 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <WarpLogo size={size} animated={false} />
      <span className="font-display text-[22px] font-extrabold tracking-tight whitespace-nowrap text-foreground">
        BLACK HOLE
      </span>
    </div>
  );
}
