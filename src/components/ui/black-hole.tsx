import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export function BlackHole({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    let renderer: { dispose: () => void } | undefined;
    let cancelled = false;
    void import("./black-hole-utils/renderer").then(({ BlackHoleRenderer }) => {
      if (!cancelled && canvasRef.current) renderer = new BlackHoleRenderer(canvasRef.current);
    });
    return () => {
      cancelled = true;
      renderer?.dispose();
    };
  }, []);

  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden bg-[#050607]", className)} aria-hidden="true">
      <canvas ref={canvasRef} className="h-full w-full" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,transparent_0%,rgba(5,6,7,.08)_38%,rgba(5,6,7,.82)_100%)]" />
    </div>
  );
}