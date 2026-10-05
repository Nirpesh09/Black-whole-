import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import logoAsset from "@/assets/black-hole-logo.png.asset.json";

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
      className={cn("relative shrink-0 overflow-hidden rounded-full bg-background shadow-[0_0_28px_color-mix(in_oklab,var(--primary)_24%,transparent)]", className)}
      style={{ width: size, height: size }}
    >
      <motion.img
        src={logoAsset.url}
        alt="Black Whole"
        className="h-full w-full object-cover"
        animate={animated ? { scale: [1, 1.045, 1], rotate: [0, 0.6, 0] } : undefined}
        transition={animated ? { duration: 7.2, repeat: Infinity, ease: "easeInOut" } : undefined}
      />
    </div>
  );
}

export function WarpWordmark({ size = 36 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <WarpLogo size={size} animated={false} />
      <span className="font-display text-[22px] font-extrabold tracking-tight whitespace-nowrap text-foreground">
        BLACK WHOLE
      </span>
    </div>
  );
}
