import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

// Animmaster/Aceternity-style meteors background: streaking light tails.
export function Meteors({ number = 14, className }: { number?: number; className?: string }) {
  const [styles, setStyles] = useState<Array<Record<string, string>>>([]);

  useEffect(() => {
    const arr = Array.from({ length: number }).map(() => {
      const left = Math.floor(Math.random() * 100);
      const delay = (Math.random() * 8).toFixed(2);
      const duration = (4 + Math.random() * 6).toFixed(2);
      const size = Math.floor(1 + Math.random() * 2.2);
      return {
        "--met-left": `${left}%`,
        "--met-delay": `${delay}s`,
        "--met-duration": `${duration}s`,
        "--met-size": `${size}px`,
        "--met-color": "var(--primary)",
      } as Record<string, string>;
    });
    setStyles(arr);
  }, [number]);

  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {styles.map((s, i) => (
        <span
          key={i}
          style={s}
          className={cn(
            "meteor absolute top-1/2 h-[1px] w-[1px] rounded-full rotate-[215deg] shadow-[0_0_0_1px_#ffffff10]",
            "before:absolute before:top-1/2 before:h-[1px] before:w-[50px] before:transform before:-translate-y-1/2 before:bg-gradient-to-r before:from-[var(--primary)] before:to-transparent before:content-['']",
          )}
        />
      ))}
      <style>{`
        .meteor {
          animation: meteors-fall var(--met-duration) linear var(--met-delay) infinite;
        }
        @keyframes meteors-fall {
          0% { transform: rotate(215deg) translateX(0); opacity: 0; }
          40% { opacity: 1; }
          80% { opacity: 1; }
          100% { transform: rotate(215deg) translateX(-600px); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
