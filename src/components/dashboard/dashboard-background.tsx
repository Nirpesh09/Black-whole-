import { motion, useReducedMotion } from "framer-motion";
import { D } from "./theme";

const ORBS = [
  { color: D.orange, size: 520, x: "-12%", y: "-18%", dur: 26, drift: 60 },
  { color: D.violet, size: 460, x: "70%", y: "-10%", dur: 32, drift: -70 },
  { color: D.sky, size: 420, x: "55%", y: "55%", dur: 38, drift: 50 },
];

/**
 * Slow drifting colour orbs under a faint grid — gives the dashboard depth
 * without competing with the content. Honours prefers-reduced-motion.
 */
export function DashboardBackground() {
  const reduce = useReducedMotion();
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden" style={{ background: D.bg }}>
      {ORBS.map((o, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full"
          style={{
            width: o.size,
            height: o.size,
            left: o.x,
            top: o.y,
            background: `radial-gradient(circle at center, ${o.color} 0%, transparent 65%)`,
            opacity: 0.16,
            filter: "blur(48px)",
          }}
          animate={
            reduce
              ? undefined
              : { x: [0, o.drift, -o.drift * 0.6, 0], y: [0, -o.drift * 0.7, o.drift * 0.5, 0], scale: [1, 1.08, 0.96, 1] }
          }
          transition={{ duration: o.dur, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse 80% 60% at 50% 0%, black 30%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 80% 60% at 50% 0%, black 30%, transparent 100%)",
        }}
      />
      <div
        className="absolute inset-0"
        style={{ background: "radial-gradient(ellipse 120% 80% at 50% 110%, rgba(12,10,8,0.9), transparent 60%)" }}
      />
    </div>
  );
}
