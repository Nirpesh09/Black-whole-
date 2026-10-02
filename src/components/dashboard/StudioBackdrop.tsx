import { motion, useReducedMotion } from "framer-motion";
import SingularityHorizon from "@/components/cosmic/SingularityHorizon";
import { EASE } from "./studio-motion";

/**
 * The hero scene: a real WebGL accretion disk sitting behind drifting
 * aurora light, an engineering grid, grain and a vignette.
 *
 * The disk is deliberately held back — dimmed, softened and sunk below the
 * fold. At full strength it is a beautiful object and a terrible background:
 * it out-contrasts every label it sits behind. Here it is treated as depth,
 * and a scrim guarantees the composer and its blueprints keep their contrast
 * no matter what state the shader is in.
 *
 * Every layer is `aria-hidden` and `pointer-events-none`.
 */
export function StudioBackdrop() {
  const reduce = useReducedMotion();

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* 1 — the singularity, dimmed and pushed down out of the text band */}
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0, scale: 1.5, y: "0%" }}
        animate={{ opacity: 0.42, scale: 1.35, y: "9%" }}
        transition={{ duration: 2.4, ease: EASE }}
        style={{ filter: reduce ? undefined : "blur(1.5px) saturate(115%)" }}
      >
        <SingularityHorizon
          height="100%"
          particles={reduce ? 2000 : 7000}
          interactive={!reduce}
          hud={false}
          interval={14000}
        />
      </motion.div>

      {/* 2 — colour wash so the disk bleeds into the page rather than
             stopping at a hard rectangle */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 52% at 50% 62%, rgba(56,217,245,0.12) 0%, transparent 64%), radial-gradient(ellipse 46% 38% at 24% 22%, rgba(167,139,250,0.10) 0%, transparent 66%)",
        }}
      />

      {/* 3 — drifting aurora */}
      <div
        className="studio-aurora studio-aurora--cyan"
        style={{ top: "-14%", left: "-10%", width: "58%", height: "58%" }}
      />
      <div
        className="studio-aurora studio-aurora--violet"
        style={{ top: "14%", right: "-16%", width: "52%", height: "52%" }}
      />
      <div
        className="studio-aurora studio-aurora--rose"
        style={{ bottom: "-20%", left: "22%", width: "62%", height: "48%" }}
      />

      {/* 4 — floor grid + grain */}
      <div className="studio-gridlines" />
      <div className="studio-grain" />

      {/* 5 — the legibility scrim. This is the layer that does the real work:
             it holds a dark core exactly where the composer and blueprints sit,
             so the shader can be as loud as it likes without costing a single
             point of text contrast. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 58% 46% at 50% 52%, rgba(4,6,10,0.9) 0%, rgba(4,6,10,0.72) 45%, transparent 78%)",
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(4,6,10,0.72) 0%, rgba(4,6,10,0.2) 26%, rgba(4,6,10,0.3) 58%, rgba(5,7,10,0.92) 100%)",
        }}
      />
    </div>
  );
}
