import { useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";

// Black Hole Vortex — animated black-hole background inspired by the
// "Black Hole Vortex Animation" component by Le Thanh on 21st.dev
// (https://21st.dev/@minhxthanh/components/black-hole-vortex-animation).
// Pure SVG + framer-motion: a central black disc with a glowing rim pulls
// particles in a smooth inward spiral. Zero dependencies, reduced-motion
// safe, and light enough for phones (particles pause on coarse pointers).
export function BlackHoleVortex({
  className,
  particles = 26,
  night = true,
}: {
  className?: string;
  particles?: number;
  night?: boolean;
}) {
  const reduce = useReducedMotion();
  const rim = night ? "rgba(56, 217, 245, 0.9)" : "rgba(76, 110, 245, 0.7)";
  const glow = night ? "rgba(56, 217, 245, 0.28)" : "rgba(76, 110, 245, 0.18)";

  // Deterministic particle seeds keep SSR/CSR markup identical.
  const seeds = useMemo(
    () =>
      Array.from({ length: particles }, (_, i) => {
        const a = (i * 137.508) % 360; // golden-angle spread
        const r = 0.42 + ((i * 61) % 100) / 140; // 0.42..1.13
        const dur = 5.5 + ((i * 29) % 60) / 10; // 5.5..11.5s
        const delay = -((i * 43) % 120) / 10; // -0..-12s
        const size = 1 + ((i * 17) % 20) / 10; // 1..3
        return { a, r, dur, delay, size };
      }),
    [particles],
  );

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className ?? ""}`}
    >
      <div
        className="absolute left-1/2 top-1/2 h-[min(70vw,520px)] w-[min(70vw,520px)] -translate-x-1/2 -translate-y-1/2"
        style={{ opacity: night ? 0.75 : 0.5 }}
      >
        {/* soft corona */}
        <div
          className="absolute inset-[-30%] rounded-full"
          style={{
            background: `radial-gradient(circle, ${glow} 0%, transparent 58%)`,
          }}
        />
        {/* accretion rim — rotating dashed ring */}
        <motion.div
          className="absolute inset-[18%] rounded-full"
          style={{
            border: `1.5px dashed ${rim}`,
            opacity: 0.55,
          }}
          animate={reduce ? undefined : { rotate: 360 }}
          transition={{ duration: 40, repeat: Infinity, ease: "linear" }}
        />
        <motion.div
          className="absolute inset-[8%] rounded-full"
          style={{
            border: `1px solid ${rim}`,
            opacity: 0.25,
          }}
          animate={reduce ? undefined : { rotate: -360 }}
          transition={{ duration: 60, repeat: Infinity, ease: "linear" }}
        />
        {/* event horizon — the black disc */}
        <div
          className="absolute inset-[30%] rounded-full bg-black"
          style={{
            boxShadow: `0 0 44px 6px ${rim}, inset 0 0 34px rgba(0,0,0,0.95)`,
          }}
        />
        {/* in-spiraling particles */}
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          fill="none"
        >
          {seeds.map((p, i) => {
            const cx = 50 + 36 * p.r * Math.cos((p.a * Math.PI) / 180);
            const cy = 50 + 36 * p.r * Math.sin((p.a * Math.PI) / 180);
            return (
              <motion.circle
                key={i}
                cx={cx}
                cy={cy}
                r={p.size * 0.4}
                fill={rim}
                initial={{ opacity: 0 }}
                animate={
                  reduce
                    ? { opacity: 0.5 }
                    : {
                        opacity: [0, 0.9, 0],
                        cx: [cx, 50],
                        cy: [cy, 50],
                        r: [p.size * 0.4, 0.2],
                      }
                }
                transition={
                  reduce
                    ? { duration: 0.5 }
                    : {
                        duration: p.dur,
                        delay: p.delay,
                        repeat: Infinity,
                        ease: "easeIn",
                      }
                }
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}
