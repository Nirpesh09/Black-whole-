import { cn } from "@/lib/utils";

// Aceternity grid-and-dot background: a slowly panning dot field that fades
// at the edges. Sits under content so sections keep moving even when static.
export function DotGrid({
  className,
  dot = "color-mix(in oklab, var(--primary) 55%, transparent)",
  size = 26,
  panSec = 60,
  opacity = 0.5,
}: {
  className?: string;
  dot?: string;
  size?: number;
  panSec?: number;
  opacity?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
      style={{ opacity }}
    >
      <div
        className="dot-grid-pan absolute -inset-[100%]"
        style={{
          backgroundImage: `radial-gradient(circle, ${dot} 1px, transparent 1px)`,
          backgroundSize: `${size}px ${size}px`,
          animationDuration: `${panSec}s`,
        }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,var(--background)_88%)]" />
      <style>{`
        .dot-grid-pan { animation: dot-grid-pan linear infinite; }
        @keyframes dot-grid-pan { from { transform: translate(0, 0); } to { transform: translate(${size * 4}px, ${size * 3}px); } }
      `}</style>
    </div>
  );
}
