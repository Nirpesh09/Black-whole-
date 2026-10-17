import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

// Aceternity "Aurora Background"-style drifting light blobs. Always on — the
// page breathes in day and night. Colors shift with the phase.
export function Aurora({ night, className }: { night: boolean; className?: string }) {
  const reduce = useReducedMotion();

  const blobs = night
    ? [
        { c: "rgba(56, 217, 245, 0.20)", x: "8%", y: "6%", s: 560, d: 26 },
        { c: "rgba(124, 92, 255, 0.18)", x: "62%", y: "0%", s: 620, d: 32 },
        { c: "rgba(45, 212, 191, 0.14)", x: "30%", y: "52%", s: 520, d: 38 },
        { c: "rgba(99, 102, 241, 0.15)", x: "72%", y: "48%", s: 480, d: 29 },
      ]
    : [
        { c: "rgba(255, 214, 140, 0.45)", x: "6%", y: "4%", s: 560, d: 26 },
        { c: "rgba(180, 220, 190, 0.50)", x: "60%", y: "0%", s: 620, d: 32 },
        { c: "rgba(197, 173, 245, 0.30)", x: "28%", y: "50%", s: 520, d: 38 },
        { c: "rgba(255, 235, 200, 0.40)", x: "70%", y: "46%", s: 480, d: 29 },
      ];

  return (
    <div
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
      aria-hidden="true"
    >
      {blobs.map((b, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full blur-3xl will-change-transform"
          style={{ left: b.x, top: b.y, width: b.s, height: b.s, background: b.c }}
          animate={
            reduce
              ? undefined
              : {
                  x: [0, 60, -40, 0],
                  y: [0, -40, 30, 0],
                  scale: [1, 1.15, 0.92, 1],
                }
          }
          transition={{ duration: b.d, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}
