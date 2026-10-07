import { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useReducedMotion } from "framer-motion";
import { createRenderer } from "@/components/dashboard/optimized-black-hole-utils/renderer";

const PARTICLES = [
  { color: '#818cf8', x: [-150, 200, -150], y: [-100, 150, -100], dur: 22, delay: 0 },
  { color: '#38bdf8', x: [200, -180, 200], y: [120, -140, 120], dur: 25, delay: -5 },
  { color: '#c084fc', x: [-250, 100, -250], y: [180, -200, 180], dur: 18, delay: -10 },
  { color: '#818cf8', x: [100, -220, 100], y: [-250, 150, -250], dur: 28, delay: -2 },
  { color: '#38bdf8', x: [-50, 250, -50], y: [220, -100, 220], dur: 20, delay: -15 },
  { color: '#c084fc', x: [180, -120, 180], y: [50, -280, 50], dur: 24, delay: -8 },
  { color: '#818cf8', x: [-200, 80, -200], y: [-180, 250, -180], dur: 30, delay: -12 },
  { color: '#38bdf8', x: [250, -250, 250], y: [-80, 100, -80], dur: 26, delay: -7 },
];

/**
 * Living Black Hole backdrop calibrated specifically for the Light Theme Studio OS.
 * Features:
 * - Seamless radial aperture mask (zero hard rectangular edges)
 * - Kinetic damped mouse parallax depth
 * - Ethereal cosmic halo blooms tuned for daylight contrast
 * - Reduced-motion compliance
 */
/** Cheap 2D twinkling starfield — ~70 sin-alpha dots on its own canvas layer */
function StarfieldLayer({ reduceMotion }: { reduceMotion: boolean | null }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (reduceMotion) return;
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    const stars = Array.from({ length: 70 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.5 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      speed: 0.4 + Math.random() * 0.9,
      hue: Math.random() < 0.7 ? "99, 102, 241" : "14, 165, 233",
    }));

    const draw = (t: number) => {
      const w = (canvas.width = canvas.clientWidth * DPR);
      const h = (canvas.height = canvas.clientHeight * DPR);
      ctx.clearRect(0, 0, w, h);
      for (const st of stars) {
        const a = 0.12 + 0.5 * (0.5 + 0.5 * Math.sin(t / 1000 * st.speed + st.phase));
        ctx.beginPath();
        ctx.fillStyle = `rgba(${st.hue}, ${a})`;
        ctx.arc(st.x * w, st.y * h, st.r * DPR, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [reduceMotion]);

  return (
    <canvas
      ref={ref}
      className="absolute inset-0 h-full w-full z-[15] pointer-events-none"
      aria-hidden="true"
    />
  );
}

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
    <motion.div 
      initial={reduceMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 1.05 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 1.5, ease: "easeOut" }}
      className="absolute inset-0 pointer-events-none overflow-hidden select-none" 
      aria-hidden="true"
    >
      <style>{`
        @keyframes aurora_shift {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes lens_sweep {
          0% { background-position: 200% 50%; }
          100% { background-position: -200% 50%; }
        }
        @keyframes ring_breathe {
          0%, 100% { stroke-opacity: 0.1; }
          50% { stroke-opacity: 0.5; }
        }
      `}</style>

      {/* Daylight ambient background glow layers */}
      <div className="absolute inset-0 bg-radial from-transparent via-slate-50/40 to-slate-100/80" />

      {/* Aurora Borealis Gradient Shift */}
      <div 
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[1200px] h-[800px] rounded-full blur-3xl opacity-25"
        style={{
          background: "linear-gradient(270deg, #c7d2fe, #bae6fd, #ddd6fe)",
          backgroundSize: "400% 400%",
          animation: reduceMotion ? "none" : "aurora_shift 15s ease infinite",
        }}
      />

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
          {/* Enhanced 3rd Ring */}
          <circle
            cx="420"
            cy="420"
            r="140"
            stroke="#a855f7"
            strokeWidth="1"
            strokeDasharray="2 6 8 4"
            style={{
              transformOrigin: '420px 420px',
              animation: reduceMotion ? "none" : "spin 60s linear infinite, ring_breathe 8s ease-in-out infinite"
            }}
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
        <motion.div 
          animate={reduceMotion ? undefined : { scale: [1, 1.08, 1], opacity: [0.4, 0.6, 0.4] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
          className="absolute inset-0 bg-gradient-to-tr from-indigo-300/30 via-sky-300/25 to-amber-200/20 rounded-full" 
        />
      </div>

      {/* Floating Particle Field */}
      <div className="absolute inset-0 z-10 pointer-events-none">
        {!reduceMotion && PARTICLES.map((p, i) => (
          <motion.div
            key={i}
            className="absolute left-1/2 top-1/2 w-[3px] h-[3px] rounded-full blur-[1px]"
            style={{ backgroundColor: p.color }}
            animate={{
              x: p.x,
              y: p.y,
              opacity: [0, 0.8, 0],
              scale: [0.8, 1.5, 0.8]
            }}
            transition={{
              duration: p.dur,
              repeat: Infinity,
              ease: "linear",
              delay: p.delay
            }}
          />
        ))}
      </div>

      {/* Twinkling starfield */}
      <StarfieldLayer reduceMotion={reduceMotion} />

      {/* The Ray-Traced Black Hole Canvas with feathered elliptical aperture */}
      <motion.div
        style={{
          x: reduceMotion ? 0 : parallaxX,
          y: reduceMotion ? 0 : parallaxY,
        }}
        className="absolute inset-0 flex items-center justify-center z-20"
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

      {/* Gravitational Lens Distortion Line */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[1px] opacity-[0.06] z-30 mix-blend-overlay">
        <div 
          className="w-full h-full"
          style={{
            background: "linear-gradient(90deg, transparent 0%, #ffffff 50%, transparent 100%)",
            backgroundSize: "200% 100%",
            animation: reduceMotion ? "none" : "lens_sweep 8s linear infinite",
          }}
        />
      </div>

      {/* Soft gradient bottom wipe into page content */}
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent via-white/60 to-white z-40" />
    </motion.div>
  );
}
