import { useReducedMotion } from "framer-motion";

/**
 * StudioBackdrop — the light, fast replacement for the old canvas black-hole
 * backdrop. Pure CSS layers, zero JS per frame, no parallax listeners:
 *   • two soft aurora blooms (indigo / sky)
 *   • a faint dot grid for depth
 *   • respects prefers-reduced-motion
 * The old backdrop ran a canvas starfield + particle system on every frame and
 * dominated paint time on the dashboard; this keeps the studio feel at ~0 cost.
 */
export function StudioBackdrop() {
  const reduce = useReducedMotion();
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-slate-50">
      {/* aurora blooms */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(60vw 46vw at 12% 0%, rgba(99,102,241,0.10), transparent 60%), radial-gradient(52vw 40vw at 88% 8%, rgba(14,165,233,0.09), transparent 62%), radial-gradient(46vw 40vw at 50% 110%, rgba(139,92,246,0.07), transparent 60%)",
        }}
      />
      {/* faint dot grid */}
      <div
        className={reduce ? "" : "bw-grid-drift absolute inset-0 opacity-70"}
        style={{
          backgroundImage:
            "radial-gradient(rgba(15,23,42,0.14) 1px, transparent 1px)",
          backgroundSize: "26px 26px",
          maskImage: "radial-gradient(75vw 60vh at 50% 20%, black, transparent 85%)",
          WebkitMaskImage: "radial-gradient(75vw 60vh at 50% 20%, black, transparent 85%)",
        }}
      />
      {/* top hairline */}
      <div className="absolute inset-x-0 top-0 h-px" style={{ background: "linear-gradient(90deg, transparent, rgba(99,102,241,0.25), transparent)" }} />
    </div>
  );
}
