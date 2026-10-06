import { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useReducedMotion } from "framer-motion";
import { createRenderer } from "@/components/dashboard/optimized-black-hole-utils/renderer";

/**
 * Living Black Hole backdrop calibrated specifically for the Light Theme Studio OS.
 * Features:
 * - Seamless radial aperture mask (zero hard rectangular edges)
 * - Kinetic damped mouse parallax depth
 * - Ethereal cosmic halo blooms tuned for daylight contrast
 * - Reduced-motion compliance
 */
export function BlackHoleBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isReady, setIsReady] = useState(false);
  const reduceMotion = useReducedMotion();

  // Mouse parallax motion values
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springConfig = { stiffness: 80, damping: 20, mass: 1 };
  const parallaxX = useSpring(mouseX, springConfig);
  const parallaxY = useSpring(mouseY, springConfig);

  // Initialize WebGL Black Hole renderer
  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = createRenderer({ canvas });
    void renderer.ready.then(() => {
      if (!cancelled) setIsReady(true);
    });

    return () => {
      cancelled = true;
      renderer.dispose();
    };
  }, []);

  // Parallax tracker
  useEffect(() => {
    if (reduceMotion) return;

    const handlePointerMove = (e: MouseEvent) => {
      const { innerWidth, innerHeight } = window;
      const offsetX = (e.clientX / innerWidth - 0.5) * 24;
      const offsetY = (e.clientY / innerHeight - 0.5) * 16;
      mouseX.set(offsetX);
      mouseY.set(offsetY);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", handlePointerMove);
  }, [reduceMotion, mouseX, mouseY]);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden select-none" aria-hidden="true">
      {/* Daylight ambient background glow layers */}
      <div className="absolute inset-0 bg-radial from-transparent via-slate-50/40 to-slate-100/80" />

      {/* Floating subtle orbital rings */}
      <motion.div
        style={{
          x: reduceMotion ? 0 : parallaxX,
          y: reduceMotion ? 0 : parallaxY,
        }}
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[840px] h-[840px] opacity-40"
      >
        <svg className="w-full h-full" viewBox="0 0 840 840" fill="none">
          <circle
            cx="420"
            cy="420"
            r="380"
            stroke="url(#orbitGradient1)"
            strokeWidth="1"
            strokeDasharray="4 8"
            className="animate-[spin_120s_linear_infinite]"
          />
          <circle
            cx="420"
            cy="420"
            r="280"
            stroke="url(#orbitGradient2)"
            strokeWidth="1.2"
            strokeDasharray="6 10"
            className="animate-[spin_90s_linear_infinite_reverse]"
          />
          <circle
            cx="420"
            cy="420"
            r="190"
            stroke="rgba(99, 102, 241, 0.12)"
            strokeWidth="1"
          />
          <defs>
            <linearGradient id="orbitGradient1" x1="0" y1="0" x2="840" y2="840" gradientUnits="userSpaceOnUse">
              <stop stopColor="#6366f1" stopOpacity="0.25" />
              <stop offset="0.5" stopColor="#0ea5e9" stopOpacity="0.15" />
              <stop offset="1" stopColor="#a855f7" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="orbitGradient2" x1="840" y1="0" x2="0" y2="840" gradientUnits="userSpaceOnUse">
              <stop stopColor="#0284c7" stopOpacity="0.2" />
              <stop offset="1" stopColor="#f59e0b" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </motion.div>

      {/* Atmospheric color halos behind the singularity */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[480px] blur-3xl opacity-50">
        <div className="absolute inset-0 bg-gradient-to-tr from-indigo-300/30 via-sky-300/25 to-amber-200/20 rounded-full" />
      </div>

      {/* The Ray-Traced Black Hole Canvas with feathered elliptical aperture */}
      <motion.div
        style={{
          x: reduceMotion ? 0 : parallaxX,
          y: reduceMotion ? 0 : parallaxY,
        }}
        className="absolute inset-0 flex items-center justify-center"
      >
        <div
          className="relative w-full max-w-[1200px] h-[580px] sm:h-[640px] overflow-hidden"
          style={{
            maskImage:
              "radial-gradient(ellipse 65% 55% at 50% 48%, black 20%, rgba(0, 0, 0, 0.8) 45%, rgba(0, 0, 0, 0.15) 70%, transparent 92%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 65% 55% at 50% 48%, black 20%, rgba(0, 0, 0, 0.8) 45%, rgba(0, 0, 0, 0.15) 70%, transparent 92%)",
          }}
        >
          <canvas
            ref={canvasRef}
            className={`block h-full w-full touch-none transition-opacity duration-1000 ${
              isReady ? "opacity-85 mix-blend-multiply" : "opacity-0"
            }`}
          />
        </div>
      </motion.div>

      {/* Soft gradient bottom wipe into page content */}
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent via-white/60 to-white" />
    </div>
  );
}
