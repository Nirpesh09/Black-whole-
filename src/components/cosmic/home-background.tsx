import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState, useCallback } from "react";

function getIsDay() {
  const h = new Date().getHours();
  return h >= 6 && h < 18;
}

// ─── Canvas star field ────────────────────────────────────────────────────────
function StarCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    function resize() {
      canvas!.width = window.innerWidth;
      canvas!.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    const COUNT = 280;
    const stars = Array.from({ length: COUNT }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 1.6 + 0.2,
      phase: Math.random() * Math.PI * 2,
      speed: Math.random() * 0.4 + 0.15,
      color:
        Math.random() < 0.12
          ? "210, 225, 255"
          : Math.random() < 0.08
          ? "255, 235, 200"
          : "255, 255, 255",
    }));

    let raf: number;
    let t = 0;

    function draw() {
      t += 0.012;
      ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
      for (const s of stars) {
        const alpha = 0.25 + 0.75 * (Math.sin(t * s.speed + s.phase) * 0.5 + 0.5);
        const r = s.r * (0.7 + 0.5 * (Math.sin(t * s.speed * 0.6 + s.phase) * 0.5 + 0.5));
        const cx = s.x * canvas!.width;
        const cy = s.y * canvas!.height;
        if (s.r > 1.0) {
          const grd = ctx!.createRadialGradient(cx, cy, 0, cx, cy, r * 5);
          grd.addColorStop(0, `rgba(${s.color}, ${alpha * 0.4})`);
          grd.addColorStop(1, "rgba(0,0,0,0)");
          ctx!.beginPath();
          ctx!.arc(cx, cy, r * 5, 0, Math.PI * 2);
          ctx!.fillStyle = grd;
          ctx!.fill();
        }
        ctx!.beginPath();
        ctx!.arc(cx, cy, r, 0, Math.PI * 2);
        ctx!.fillStyle = `rgba(${s.color}, ${alpha})`;
        ctx!.fill();
      }
      raf = requestAnimationFrame(draw);
    }
    draw();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    />
  );
}

// ─── BIG Sun ─────────────────────────────────────────────────────────────────
function Sun() {
  const SIZE = 480;
  const BODY = SIZE - 64; // 416px body
  return (
    <div style={{ position: "relative", width: SIZE, height: SIZE }}>
      {/* Far corona */}
      <motion.div
        style={{
          position: "absolute",
          inset: -140,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(255,180,0,0.22), rgba(255,100,0,0.08) 50%, transparent 72%)",
        }}
        animate={{ scale: [1, 1.18, 1], opacity: [0.55, 1, 0.55] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Mid corona */}
      <motion.div
        style={{
          position: "absolute",
          inset: -70,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(255,230,60,0.42), rgba(255,150,0,0.18) 50%, transparent 72%)",
        }}
        animate={{ scale: [1, 1.12, 1], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 3, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
      />

      {/* Slow outer rays */}
      <motion.div
        style={{ position: "absolute", inset: 0 }}
        animate={{ rotate: 360 }}
        transition={{ duration: 50, repeat: Infinity, ease: "linear" }}
      >
        {Array.from({ length: 16 }).map((_, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              width: 4,
              height: "70%",
              marginLeft: -2,
              transformOrigin: "center bottom",
              transform: `rotate(${i * 22.5}deg) translateY(-100%)`,
              background:
                "linear-gradient(to top, rgba(255,215,60,0.9) 0%, rgba(255,170,20,0.3) 55%, transparent)",
              filter: "blur(2.5px)",
            }}
          />
        ))}
      </motion.div>

      {/* Fast inner rays */}
      <motion.div
        style={{ position: "absolute", inset: 36 }}
        animate={{ rotate: -360 }}
        transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
      >
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              width: 7,
              height: "55%",
              marginLeft: -3.5,
              transformOrigin: "center bottom",
              transform: `rotate(${i * 45}deg) translateY(-100%)`,
              background:
                "linear-gradient(to top, rgba(255,250,130,0.95), rgba(255,200,50,0.4) 50%, transparent)",
              filter: "blur(4px)",
            }}
          />
        ))}
      </motion.div>

      {/* Sun body */}
      <div
        style={{
          position: "absolute",
          inset: 32,
          borderRadius: "50%",
          background:
            "radial-gradient(circle at 38% 34%, #FFFDE8, #FFE030 18%, #FFC000 44%, #FF8800 70%, #FF4800 100%)",
          boxShadow:
            "0 0 90px 32px rgba(255,210,40,0.9), 0 0 180px 60px rgba(255,140,0,0.6), 0 0 280px 90px rgba(255,60,0,0.32)",
        }}
      >
        <motion.div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background:
              "radial-gradient(ellipse at 36% 30%, rgba(255,255,235,0.6) 0%, transparent 55%)",
          }}
          animate={{ opacity: [0.3, 0.85, 0.3] }}
          transition={{ duration: 2.4, repeat: Infinity }}
        />
        <motion.div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background:
              "radial-gradient(ellipse at 70% 68%, rgba(255,80,0,0.34), transparent 52%)",
          }}
          animate={{ opacity: [0.1, 0.5, 0.1], scale: [1, 1.07, 1] }}
          transition={{ duration: 3.8, repeat: Infinity, delay: 1.5 }}
        />
      </div>
    </div>
  );
}

// ─── BIG Moon ────────────────────────────────────────────────────────────────
const CRATERS = [
  { top: "16%", left: "20%", w: "22%", lit: "32% 30%" },
  { top: "42%", left: "55%", w: "26%", lit: "28% 26%" },
  { top: "62%", left: "23%", w: "15%", lit: "30% 32%" },
  { top: "26%", left: "57%", w: "11%", lit: "26% 28%" },
  { top: "73%", left: "53%", w: "9%",  lit: "30% 26%" },
  { top: "51%", left: "12%", w: "10%", lit: "34% 30%" },
  { top: "37%", left: "37%", w: "7%",  lit: "32% 32%" },
];

function Moon({ size = 440 }: { size?: number }) {
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      {/* Far blue glow */}
      <motion.div
        style={{
          position: "absolute",
          inset: -size * 0.3,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(120,150,255,0.2), rgba(60,80,220,0.07) 50%, transparent 72%)",
        }}
        animate={{ scale: [1, 1.15, 1], opacity: [0.6, 1, 0.6] }}
        transition={{ duration: 5.5, repeat: Infinity }}
      />
      {/* Near glow */}
      <motion.div
        style={{
          position: "absolute",
          inset: -size * 0.1,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(150,170,255,0.22), rgba(80,100,220,0.07) 55%, transparent 76%)",
        }}
        animate={{ scale: [1, 1.09, 1], opacity: [0.65, 1, 0.65] }}
        transition={{ duration: 3.8, repeat: Infinity, delay: 0.9 }}
      />
      {/* Moon body */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "50%",
          background:
            "radial-gradient(circle at 34% 31%, #F4F4F4, #D2D2D2 26%, #ACACAC 55%, #808080 100%)",
          boxShadow:
            "0 0 55px 16px rgba(140,165,255,0.45), 0 0 110px 30px rgba(80,100,220,0.22), inset -55px -34px 75px rgba(0,0,0,0.5)",
        }}
      >
        {CRATERS.map((c, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              top: c.top,
              left: c.left,
              width: c.w,
              aspectRatio: "1",
              borderRadius: "50%",
              background: `radial-gradient(circle at ${c.lit}, #B6B6B6, #909090 48%, #696969 100%)`,
              boxShadow: "inset 4px 4px 10px rgba(0,0,0,0.6), inset -1px -1px 3px rgba(255,255,255,0.06)",
            }}
          />
        ))}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background:
              "radial-gradient(circle at 28% 24%, rgba(255,255,255,0.36) 0%, transparent 50%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background:
              "radial-gradient(circle at 74% 70%, rgba(0,0,0,0.28) 0%, transparent 55%)",
          }}
        />
      </div>
    </div>
  );
}

// ─── Shooting stars — triggers moon-rise at night ─────────────────────────────
type Shot = { id: number; top: number; left: number; len: number; angle: number; dur: number };
type MoonRise = { id: number };

function ShootingStars({ onShot }: { onShot?: () => void }) {
  const [shots, setShots] = useState<Shot[]>([]);
  const [vw, setVw] = useState(1200);
  const nextId = useRef(0);

  useEffect(() => {
    setVw(window.innerWidth);
    const onResize = () => setVw(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    let alive = true;
    function spawn() {
      if (!alive) return;
      const id = nextId.current++;
      const shot: Shot = {
        id,
        top: Math.random() * 45,
        left: 40 + Math.random() * 55,
        len: 120 + Math.random() * 180,
        angle: 18 + Math.random() * 14,
        dur: 0.9 + Math.random() * 0.8,
      };
      setShots((prev) => [...prev.slice(-5), shot]);
      onShot?.();
      setTimeout(() => setShots((prev) => prev.filter((s) => s.id !== id)), shot.dur * 1000 + 200);
      setTimeout(spawn, 2500 + Math.random() * 4500);
    }
    const t = setTimeout(spawn, 1800);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [onShot]);

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      {shots.map((s) => (
        <motion.div
          key={s.id}
          style={{
            position: "absolute",
            top: `${s.top}%`,
            left: `${s.left}%`,
            transform: `rotate(${s.angle}deg)`,
          }}
          initial={{ opacity: 0 }}
          animate={{
            x: [0, -vw * 0.55],
            y: [0, vw * 0.55 * Math.tan((s.angle * Math.PI) / 180)],
            opacity: [0, 1, 1, 0],
          }}
          transition={{ duration: s.dur, ease: "easeIn", opacity: { times: [0, 0.1, 0.7, 1] } }}
        >
          <div
            style={{
              position: "absolute",
              right: 0,
              top: -1,
              width: s.len,
              height: 2,
              background:
                "linear-gradient(90deg, rgba(255,255,255,0), rgba(180,215,255,0.55) 55%, rgba(255,255,255,1))",
              borderRadius: 2,
              filter: "blur(0.4px)",
            }}
          />
          <div
            style={{
              position: "absolute",
              right: -2,
              top: -2.5,
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: "#fff",
              boxShadow: "0 0 8px 2px rgba(255,255,255,0.9), 0 0 18px 6px rgba(150,195,255,0.55)",
            }}
          />
        </motion.div>
      ))}
    </div>
  );
}

// Moon rises briefly from center-bottom when a shooting star fires (night only)
function ShootingStarMoonRise({ isDay }: { isDay: boolean }) {
  const [rises, setRises] = useState<MoonRise[]>([]);
  const nextId = useRef(0);

  const handleShot = useCallback(() => {
    if (isDay) return;
    const id = nextId.current++;
    setRises((prev) => [...prev.slice(-1), { id }]);
    setTimeout(() => setRises((prev) => prev.filter((r) => r.id !== id)), 5500);
  }, [isDay]);

  return (
    <>
      <ShootingStars onShot={handleShot} />
      <AnimatePresence>
        {rises.map((r) => (
          <motion.div
            key={r.id}
            style={{
              position: "absolute",
              bottom: 0,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 3,
              pointerEvents: "none",
            }}
            initial={{ y: 240, opacity: 0 }}
            animate={{ y: -60, opacity: 1 }}
            exit={{ y: 240, opacity: 0 }}
            transition={{
              y: { type: "spring", stiffness: 22, damping: 13 },
              opacity: { duration: 1.2 },
            }}
          >
            <Moon size={200} />
          </motion.div>
        ))}
      </AnimatePresence>
    </>
  );
}

// ─── Main export ─────────────────────────────────────────────────────────────
export function HomeBackground({ entered }: { entered: boolean }) {
  const [isDay] = useState(() => getIsDay());

  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{ background: "#000005" }}
    >
      {/* Stars */}
      <StarCanvas />

      {/* Shooting stars + moon-rise on shot (night only). No asteroids. */}
      <ShootingStarMoonRise isDay={isDay} />

      {/* PRIMARY celestial body — rises fully from the mountain horizon center.
          Big, full-size, no scale shrink. Pure y-translation rise. */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 2,
          pointerEvents: "none",
        }}
      >
        <motion.div
          initial={{ y: 520, opacity: 0 }}
          animate={entered ? { y: -100, opacity: 1 } : {}}
          transition={{
            y: { type: "spring", stiffness: 18, damping: 14, delay: 0.3 },
            opacity: { duration: 1.8, delay: 0.3 },
          }}
        >
          {isDay ? <Sun /> : <Moon />}
        </motion.div>
      </div>

      {/* Warm/cool horizon glow matching the celestial body */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "40%",
          background: isDay
            ? "linear-gradient(to top, rgba(255,140,20,0.18), rgba(255,80,0,0.06) 40%, transparent)"
            : "linear-gradient(to top, rgba(70,90,210,0.18), rgba(50,70,170,0.06) 40%, transparent)",
          pointerEvents: "none",
        }}
      />

      {/* Ground / horizon dark line */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "12%",
          background:
            "linear-gradient(to top, rgba(0,0,8,0.98) 0%, rgba(0,0,5,0.72) 45%, transparent 100%)",
        }}
      />
    </div>
  );
}
