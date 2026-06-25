import { motion } from "framer-motion";
import { useEffect, useState } from "react";

/**
 * Premium animated cosmic background: drifting gradient mesh + faint star dust.
 * Subtle, slow, GPU-friendly. Sits behind all content.
 */
export function CosmicBackground({ intense = false }: { intense?: boolean }) {
  return (
    <div className="cosmic-animated pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background">
      {/* base vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,oklch(0.18_0.03_290_/_0.6),transparent_60%)]" />

      {/* aurora sweep */}
      <div
        className="absolute left-1/2 top-[-10%] h-[40vmax] w-[120vmax] -translate-x-1/2 opacity-50 blur-[90px]"
        style={{
          background:
            "linear-gradient(90deg, transparent, oklch(0.65 0.2 295 / 0.5), oklch(0.78 0.13 200 / 0.45), transparent)",
          animation: "aurora-sweep 18s ease-in-out infinite",
        }}
      />

      {/* drifting cosmic blobs */}
      <div
        className="absolute -left-[10%] top-[-15%] h-[55vmax] w-[55vmax] rounded-full opacity-[0.35] blur-[100px]"
        style={{
          background:
            "radial-gradient(circle, oklch(0.65 0.2 295 / 0.9), transparent 65%)",
          animation: "cosmic-drift 26s ease-in-out infinite",
        }}
      />
      <div
        className="absolute right-[-12%] top-[20%] h-[50vmax] w-[50vmax] rounded-full opacity-[0.3] blur-[110px]"
        style={{
          background:
            "radial-gradient(circle, oklch(0.78 0.13 200 / 0.85), transparent 65%)",
          animation: "cosmic-drift-2 32s ease-in-out infinite",
        }}
      />
      <div
        className="absolute bottom-[-20%] left-[25%] h-[45vmax] w-[45vmax] rounded-full opacity-[0.22] blur-[120px]"
        style={{
          background:
            "radial-gradient(circle, oklch(0.7 0.18 330 / 0.8), transparent 65%)",
          animation: "cosmic-drift 38s ease-in-out infinite",
        }}
      />

      {/* star dust */}
      <StarField intense={intense} />

      {/* shooting stars */}
      <ShootingStars />


      {/* subtle grid for depth */}
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "linear-gradient(oklch(1 0 0 / 0.5) 1px, transparent 1px), linear-gradient(90deg, oklch(1 0 0 / 0.5) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
          maskImage: "radial-gradient(ellipse at center, black, transparent 75%)",
        }}
      />
    </div>
  );
}

function ShootingStars() {
  const [shots, setShots] = useState<
    { id: number; top: number; left: number; delay: number; duration: number }[]
  >([]);
  useEffect(() => {
    setShots(
      Array.from({ length: 4 }).map((_, i) => ({
        id: i,
        top: Math.random() * 50,
        left: 60 + Math.random() * 40,
        delay: Math.random() * 12,
        duration: Math.random() * 2 + 2.5,
      })),
    );
  }, []);
  return (
    <div className="absolute inset-0">
      {shots.map((s) => (
        <span
          key={s.id}
          className="absolute h-[2px] w-24 rounded-full"
          style={{
            top: `${s.top}%`,
            left: `${s.left}%`,
            background: "linear-gradient(90deg, oklch(1 0 0 / 0.9), transparent)",
            animation: `shoot ${s.duration}s ease-in ${s.delay}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

function StarField({ intense }: { intense: boolean }) {
  const count = intense ? 60 : 36;
  // Generate randomized star positions only on the client to avoid SSR/client
  // hydration mismatches (Math.random differs between server and client).
  const [stars, setStars] = useState<
    { id: number; top: number; left: number; size: number; delay: number; duration: number }[]
  >([]);
  useEffect(() => {
    setStars(
      Array.from({ length: count }).map((_, i) => ({
        id: i,
        top: Math.random() * 100,
        left: Math.random() * 100,
        size: Math.random() * 2 + 0.5,
        delay: Math.random() * 4,
        duration: Math.random() * 3 + 2,
      })),
    );
  }, [count]);
  return (
    <div className="absolute inset-0">
      {stars.map((s) => (
        <motion.span
          key={s.id}
          className="absolute rounded-full bg-white"
          style={{ top: `${s.top}%`, left: `${s.left}%`, width: s.size, height: s.size }}
          animate={{ opacity: [0.1, 0.8, 0.1] }}
          transition={{ duration: s.duration, delay: s.delay, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}
