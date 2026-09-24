import { useEffect, useRef } from "react";
import type { MotionValue } from "framer-motion";
import { cn } from "@/lib/utils";

export function BlackHole({
  className,
  variant = "ambient",
  progress,
}: {
  className?: string;
  variant?: "ambient" | "finale";
  progress?: MotionValue<number>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    let renderer: { dispose: () => void; setProgress: (value: number) => void } | undefined;
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    void import("./black-hole-utils/renderer").then(({ BlackHoleRenderer }) => {
      if (!cancelled && canvasRef.current) {
        renderer = new BlackHoleRenderer(canvasRef.current, { finale: variant === "finale" });
        if (progress) {
          renderer.setProgress(progress.get());
          unsubscribe = progress.on("change", (value) => renderer?.setProgress(value));
        }
      }
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
      renderer?.dispose();
    };
  }, [progress, variant]);

  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden bg-background", className)} aria-hidden="true">
      <canvas ref={canvasRef} className="h-full w-full" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,transparent_0%,color-mix(in_oklab,var(--background)_8%,transparent)_38%,color-mix(in_oklab,var(--background)_82%,transparent)_100%)]" />
    </div>
  );
}