import { motion, useReducedMotion } from "framer-motion";
import { EASE } from "./studio-motion";

/**
 * The hero ambience — pure CSS, no WebGL.
 *
 * Three quiet layers: a slow-breathing violet/cyan nebula wash, a field of
 * faint stars, and a single slim "event horizon" ring that sits behind the
 * composer. Everything is static-ish, aria-hidden and pointer-events-none,
 * so the product around it stays the loudest thing on screen.
 */
export function StudioBackdrop() {
  const reduce = useReducedMotion();

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* 1 — nebula wash */}
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 2, ease: EASE }}
        style={{
          background:
            "radial-gradient(ellipse 52% 38% at 50% 34%, rgba(56,217,245,0.09) 0%, transparent 70%), radial-gradient(ellipse 40% 32% at 78% 12%, rgba(167,139,250,0.10) 0%, transparent 72%), radial-gradient(ellipse 46% 36% at 18% 16%, rgba(255,107,138,0.05) 0%, transparent 70%)",
        }}
      />

      {/* 2 — star field: four drifting tiles of tiny dots, masked to the top */}
      <div className="studio-stars absolute inset-x-0 top-0 h-[70dvh]" />

      {/* 3 — the event horizon: one calm ring of light behind the composer */}
      <motion.div
        className="studio-horizon absolute left-1/2 top-[46%]"
        initial={{ opacity: 0, scale: 0.86 }}
        animate={
          reduce
            ? { opacity: 0.5, scale: 1 }
            : { opacity: 0.5, scale: 1, rotate: 360 }
        }
        transition={
          reduce
            ? { duration: 1.6, ease: EASE }
            : { opacity: { duration: 2.2, ease: EASE }, scale: { duration: 2.2, ease: EASE }, rotate: { duration: 90, repeat: Infinity, ease: "linear" } }
        }
      />

      {/* 4 — keep the composer band readable over the nebula */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 62% 46% at 50% 46%, rgba(4,6,10,0.55) 0%, transparent 72%)",
        }}
      />
    </div>
  );
}
