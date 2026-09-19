import { motion, useReducedMotion } from "framer-motion";

/** Ambient animated backdrop: dot grid, drifting gradient orbs, soft vignette. */
export function DashBackground() {
  const reduce = useReducedMotion();
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      {/* dot grid */}
      <div
        className="absolute inset-0 opacity-[0.5]"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.10) 1px, transparent 1px)",
          backgroundSize: "26px 26px",
          maskImage:
            "radial-gradient(ellipse 90% 70% at 50% 0%, black 30%, transparent 80%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 90% 70% at 50% 0%, black 30%, transparent 80%)",
        }}
      />
      {/* drifting orbs */}
      <motion.div
        className="absolute -left-40 -top-48 h-[38rem] w-[38rem] rounded-full blur-[120px]"
        style={{ background: "radial-gradient(circle, rgba(99,102,241,0.45), transparent 65%)" }}
        animate={reduce ? undefined : { x: [0, 70, -30, 0], y: [0, 40, -50, 0], scale: [1, 1.08, 0.96, 1] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute right-[-16rem] top-10 h-[34rem] w-[34rem] rounded-full blur-[120px]"
        style={{ background: "radial-gradient(circle, rgba(34,211,238,0.30), transparent 65%)" }}
        animate={reduce ? undefined : { x: [0, -60, 40, 0], y: [0, 60, -30, 0], scale: [1, 1.1, 0.94, 1] }}
        transition={{ duration: 26, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute bottom-[-20rem] left-1/3 h-[40rem] w-[40rem] rounded-full blur-[130px]"
        style={{ background: "radial-gradient(circle, rgba(139,92,246,0.34), transparent 65%)" }}
        animate={reduce ? undefined : { x: [0, 50, -50, 0], y: [0, -40, 30, 0], scale: [1, 1.12, 0.95, 1] }}
        transition={{ duration: 30, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* top sheen */}
      <div
        className="absolute inset-x-0 top-0 h-px"
        style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.35), transparent)" }}
      />
    </div>
  );
}
