import { cn } from "@/lib/utils";

// Aceternity "Background Beams"-style: light beams sweeping vertically behind a
// section. Pure CSS, phase-aware via --primary.
export function BackgroundBeams({ className, count = 6 }: { className?: string; count?: number }) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 overflow-hidden opacity-60", className)}
    >
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className="bg-beam absolute top-0 h-[140%] w-px"
          style={{
            left: `${8 + i * (84 / Math.max(1, count - 1))}%`,
            animationDelay: `${(i * 2.4).toFixed(1)}s`,
            animationDuration: `${7 + (i % 3) * 2.5}s`,
          }}
        />
      ))}
      <style>{`
        .bg-beam {
          background: linear-gradient(to bottom, transparent, color-mix(in oklab, var(--primary) 45%, transparent), transparent);
          transform: translateY(-100%);
          animation: bg-beam-sweep ease-in infinite;
        }
        @keyframes bg-beam-sweep {
          0% { transform: translateY(-110%); opacity: 0; }
          12% { opacity: 1; }
          60% { opacity: 0.7; }
          100% { transform: translateY(90%); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
