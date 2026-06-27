import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState, useCallback } from "react";

function getIsDay() {
  const h = new Date().getHours();
  return h >= 6 && h < 18;
}

// ─── Canvas star field (300+ twinkling stars on pure black) ──────────────────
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

    const COUNT = 320;
    const stars = Array.from({ length: COUNT }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 1.8 + 0.15,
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
        const alpha = 0.2 + 0.8 * (Math.sin(t * s.speed + s.phase) * 0.5 + 0.5);
        const r = s.r * (0.75 + 0.5 * (Math.sin(t * s.speed * 0.6 + s.phase) * 0.5 + 0.5));
        const cx = s.x * canvas!.width;
        const cy = s.y * canvas!.height;

        if (s.r > 1.1) {
          const grd = ctx!.createRadialGradient(cx, cy, 0, cx, cy, r * 5);
          grd.addColorStop(0, `rgba(${s.color}, ${alpha * 0.45})`);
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

// ─── Sun ─────────────────────────────────────────────────────────────────────
function Sun() {
  return (
    <div style={{ position: "relative", width: 320, height: 320 }}>
      {/* Far corona pulse */}
      <motion.div
        style={{
          position: "absolute",
          inset: -110,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(255,170,0,0.18), rgba(255,90,0,0.07) 45%, transparent 70%)",
        }}
        animate={{ scale: [1, 1.22, 1], opacity: [0.6, 1, 0.6] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Near corona */}
      <motion.div
        style={{
          position: "absolute",
          inset: -55,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(255,220,50,0.38), rgba(255,140,0,0.16) 48%, transparent 70%)",
        }}
        animate={{ scale: [1, 1.14, 1], opacity: [0.75, 1, 0.75] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
      />

      {/* Outer slow-rotating rays */}
      <motion.div
        style={{ position: "absolute", inset: 0 }}
        animate={{ rotate: 360 }}
        transition={{ duration: 45, repeat: Infinity, ease: "linear" }}
      >
        {Array.from({ length: 18 }).map((_, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              width: 3,
              height: "72%",
              marginLeft: -1.5,
              transformOrigin: "center bottom",
              transform: `rotate(${i * 20}deg) translateY(-100%)`,
              background:
                "linear-gradient(to top, rgba(255,210,60,0.95) 0%, rgba(255,160,20,0.35) 55%, transparent 100%)",
              filter: "blur(2px)",
            }}
          />
        ))}
      </motion.div>

      {/* Inner counter-rotating rays */}
      <motion.div
        style={{ position: "absolute", inset: 30 }}
        animate={{ rotate: -360 }}
        transition={{ duration: 22, repeat: Infinity, ease: "linear" }}
      >
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              width: 6,
              height: "58%",
              marginLeft: -3,
              transformOrigin: "center bottom",
              transform: `rotate(${i * 45}deg) translateY(-100%)`,
              background:
                "linear-gradient(to top, rgba(255,245,120,0.9), rgba(255,200,50,0.4) 50%, transparent 100%)",
              filter: "blur(3px)",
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
            "radial-gradient(circle at 40% 36%, #FFFDE8, #FFE040 22%, #FFC000 48%, #FF8800 72%, #FF4800 100%)",
          boxShadow:
            "0 0 70px 25px rgba(255,200,40,0.85), 0 0 140px 50px rgba(255,130,0,0.55), 0 0 220px 70px rgba(255,60,0,0.28)",
        }}
      >
        {/* Surface shimmer */}
        <motion.div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background:
              "radial-gradient(ellipse at 38% 32%, rgba(255,255,230,0.55) 0%, transparent 55%)",
          }}
          animate={{ opacity: [0.35, 0.8, 0.35] }}
          transition={{ duration: 2.2, repeat: Infinity }}
        />
        {/* Solar flare */}
        <motion.div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background:
              "radial-gradient(ellipse at 72% 68%, rgba(255,80,0,0.32), transparent 52%)",
          }}
          animate={{ opacity: [0.15, 0.55, 0.15], scale: [1, 1.06, 1] }}
          transition={{ duration: 3.5, repeat: Infinity, delay: 1.2 }}
        />
      </div>
    </div>
  );
}

// ─── Moon ────────────────────────────────────────────────────────────────────
const CRATERS = [
  { top: "17%", left: "22%", w: "20%", lit: "32% 30%" },
  { top: "43%", left: "56%", w: "24%", lit: "28% 26%" },
  { top: "63%", left: "25%", w: "14%", lit: "30% 32%" },
  { top: "28%", left: "58%", w: "10%", lit: "26% 28%" },
  { top: "74%", left: "54%", w: "8%",  lit: "30% 26%" },
  { top: "52%", left: "14%", w: "9%",  lit: "34% 30%" },
  { top: "38%", left: "38%", w: "6%",  lit: "32% 32%" },
];

function Moon({ size = 320 }: { size?: number }) {
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      {/* Far blue glow */}
      <motion.div
        style={{
          position: "absolute",
          inset: -size * 0.28,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(130,160,255,0.16), rgba(70,90,220,0.06) 45%, transparent 70%)",
        }}
        animate={{ scale: [1, 1.14, 1], opacity: [0.65, 1, 0.65] }}
        transition={{ duration: 5.5, repeat: Infinity }}
      />
      {/* Inner soft glow */}
      <motion.div
        style={{
          position: "absolute",
          inset: -size * 0.09,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(160,180,255,0.18), rgba(80,100,220,0.06) 55%, transparent 75%)",
        }}
        animate={{ scale: [1, 1.08, 1], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 3.5, repeat: Infinity, delay: 0.8 }}
      />

      {/* Moon body */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "50%",
          background:
            "radial-gradient(circle at 36% 33%, #F2F2F2, #D4D4D4 28%, #ABABAB 58%, #808080 100%)",
          boxShadow:
            "0 0 45px 12px rgba(150,175,255,0.38), 0 0 90px 25px rgba(90,110,220,0.2), inset -45px -28px 65px rgba(0,0,0,0.48)",
        }}
      >
        {/* Craters */}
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
              background: `radial-gradient(circle at ${c.lit}, #B8B8B8, #909090 48%, #6A6A6A 100%)`,
              boxShadow:
                "inset 4px 4px 9px rgba(0,0,0,0.58), inset -1px -1px 3px rgba(255,255,255,0.07)",
            }}
          />
        ))}

        {/* Rim highlight */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background:
              "radial-gradient(circle at 30% 26%, rgba(255,255,255,0.34) 0%, transparent 48%)",
          }}
        />
        {/* Shadow terminator */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background:
              "radial-gradient(circle at 76% 72%, rgba(0,0,0,0.25) 0%, transparent 54%)",
          }}
        />
      </div>
    </div>
  );
}

// ─── Asteroid ─────────────────────────────────────────────────────────────────
const ASTEROID_CLIPS = [
  "polygon(28% 0%, 72% 4%, 96% 22%, 100% 52%, 88% 80%, 68% 100%, 38% 96%, 8% 78%, 0% 48%, 10% 18%)",
  "polygon(48% 0%, 82% 12%, 100% 38%, 92% 72%, 70% 100%, 40% 94%, 12% 80%, 0% 52%, 6% 22%, 26% 4%)",
  "polygon(40% 0%, 78% 8%, 100% 32%, 96% 66%, 74% 95%, 44% 100%, 14% 85%, 0% 56%, 4% 26%, 20% 5%)",
  "polygon(55% 0%, 85% 15%, 100% 45%, 90% 78%, 65% 100%, 35% 98%, 10% 82%, 0% 48%, 8% 18%, 32% 2%)",
  "polygon(44% 2%, 80% 0%, 98% 30%, 100% 60%, 82% 92%, 55% 100%, 22% 90%, 2% 68%, 0% 36%, 18% 8%)",
];

type AsteroidData = {
  id: number;
  x: number;
  size: number;
  duration: number;
  shape: string;
  rotDelta: number;
};

function Asteroid({ data, vh }: { data: AsteroidData; vh: number }) {
  return (
    <motion.div
      style={{
        position: "absolute",
        left: data.x,
        top: -data.size - 40,
        zIndex: 5,
        pointerEvents: "none",
      }}
      initial={{ y: 0, rotate: 0, opacity: 0 }}
      animate={{
        y: vh + data.size + 120,
        rotate: data.rotDelta,
        opacity: [0, 1, 1, 1, 0],
      }}
      transition={{
        y: { duration: data.duration, ease: [0.25, 0.0, 0.65, 1.0] },
        rotate: { duration: data.duration, ease: "linear" },
        opacity: { duration: data.duration, times: [0, 0.04, 0.5, 0.92, 1] },
      }}
    >
      {/* Wide diffuse halo */}
      <div
        style={{
          position: "absolute",
          inset: -30,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(200,145,65,0.3), transparent 70%)",
          filter: "blur(18px)",
        }}
      />
      {/* Wide trail */}
      <div
        style={{
          position: "absolute",
          bottom: "88%",
          left: "50%",
          transform: "translateX(-50%)",
          width: data.size * 0.45,
          height: data.size * 3.5,
          background:
            "linear-gradient(to top, rgba(255,210,90,0.75) 0%, rgba(255,150,40,0.4) 30%, rgba(200,90,20,0.18) 65%, transparent 100%)",
          filter: "blur(14px)",
          borderRadius: "50% 50% 10% 10%",
        }}
      />
      {/* Bright core trail */}
      <div
        style={{
          position: "absolute",
          bottom: "88%",
          left: "50%",
          transform: "translateX(-50%)",
          width: data.size * 0.12,
          height: data.size * 2.8,
          background:
            "linear-gradient(to top, rgba(255,255,200,1) 0%, rgba(255,220,100,0.6) 40%, transparent 100%)",
          filter: "blur(5px)",
          borderRadius: "50% 50% 0 0",
        }}
      />

      {/* Rock body */}
      <div
        style={{
          width: data.size,
          height: data.size,
          clipPath: data.shape,
          background:
            "radial-gradient(circle at 30% 28%, #C8AA78, #9E8050 32%, #725A35 62%, #4E3C20 100%)",
          position: "relative",
          filter: `drop-shadow(0 0 18px rgba(190,140,55,0.65))`,
        }}
      >
        {/* Surface highlight */}
        <div
          style={{
            position: "absolute",
            top: "8%",
            left: "8%",
            width: "38%",
            height: "38%",
            borderRadius: "50%",
            background:
              "radial-gradient(circle, rgba(255,245,210,0.28), transparent 72%)",
          }}
        />
        {/* Crater 1 */}
        <div
          style={{
            position: "absolute",
            top: "24%",
            left: "18%",
            width: "24%",
            height: "24%",
            borderRadius: "50%",
            background:
              "radial-gradient(circle, #3C2A10 0%, #5C4022 55%, #7A5832 100%)",
            boxShadow:
              "inset 4px 4px 8px rgba(0,0,0,0.72), inset -1px -1px 3px rgba(255,255,255,0.06)",
          }}
        />
        {/* Crater 2 */}
        <div
          style={{
            position: "absolute",
            top: "56%",
            left: "56%",
            width: "18%",
            height: "18%",
            borderRadius: "50%",
            background:
              "radial-gradient(circle, #3C2A10, #5C4022 70%)",
            boxShadow: "inset 3px 3px 6px rgba(0,0,0,0.68)",
          }}
        />
        {/* Crater 3 (small) */}
        <div
          style={{
            position: "absolute",
            top: "40%",
            left: "38%",
            width: "10%",
            height: "10%",
            borderRadius: "50%",
            background:
              "radial-gradient(circle, #3C2A10, #5A3E20 75%)",
            boxShadow: "inset 2px 2px 4px rgba(0,0,0,0.6)",
          }}
        />
        {/* Shadow side */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 80% 80%, rgba(0,0,0,0.52) 0%, transparent 56%)",
          }}
        />
      </div>
    </motion.div>
  );
}

function AsteroidSystem() {
  const [asteroids, setAsteroids] = useState<AsteroidData[]>([]);
  const [scr, setScr] = useState({ vw: 1200, vh: 800 });
  const nextId = useRef(0);
  const scrRef = useRef(scr);

  useEffect(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const s = { vw, vh };
    setScr(s);
    scrRef.current = s;
    const onResize = () => {
      const ns = { vw: window.innerWidth, vh: window.innerHeight };
      setScr(ns);
      scrRef.current = ns;
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const spawn = useCallback(() => {
    const { vw } = scrRef.current;
    const id = nextId.current++;
    const size = 90 + Math.random() * 90;
    const margin = Math.max(40, vw * 0.05);
    const data: AsteroidData = {
      id,
      x: margin + Math.random() * Math.max(10, vw - margin * 2 - size),
      size,
      duration: 5 + Math.random() * 6,
      shape: ASTEROID_CLIPS[id % ASTEROID_CLIPS.length],
      rotDelta: (Math.random() > 0.5 ? 1 : -1) * (80 + Math.random() * 100),
    };
    setAsteroids((prev) => [...prev.slice(-8), data]);
    setTimeout(() => {
      setAsteroids((prev) => prev.filter((a) => a.id !== id));
    }, (data.duration + 2.5) * 1000);
  }, []);

  useEffect(() => {
    const t1 = setTimeout(spawn, 700);
    const t2 = setTimeout(spawn, 4200);
    const t3 = setTimeout(spawn, 8500);
    const t4 = setTimeout(spawn, 13500);
    const iv = setInterval(spawn, 5500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      clearInterval(iv);
    };
  }, [spawn]);

  return (
    <div
      style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}
    >
      {asteroids.map((data) => (
        <Asteroid key={data.id} data={data} vh={scr.vh} />
      ))}
    </div>
  );
}

// ─── Shooting stars — with moon-rise effect on each star ───────────────────
type Shot = { id: number; top: number; left: number; len: number; angle: number; dur: number };
type MoonRise = { id: number; triggeredAt: number; duration: number };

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
        len: 120 + Math.random() * 160,
        angle: 18 + Math.random() * 14,
        dur: 0.9 + Math.random() * 0.8,
      };
      setShots((prev) => [...prev.slice(-5), shot]);
      onShot?.();
      setTimeout(() => setShots((prev) => prev.filter((s) => s.id !== id)), shot.dur * 1000 + 200);
      const next = 2200 + Math.random() * 4200;
      setTimeout(spawn, next);
    }
    const t = setTimeout(spawn, 1500);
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
          {/* tail */}
          <div
            style={{
              position: "absolute",
              right: 0,
              top: -1,
              width: s.len,
              height: 2,
              background:
                "linear-gradient(90deg, rgba(255,255,255,0), rgba(180,210,255,0.5) 55%, rgba(255,255,255,1))",
              borderRadius: 2,
              filter: "blur(0.4px)",
            }}
          />
          {/* head */}
          <div
            style={{
              position: "absolute",
              right: -2,
              top: -2.5,
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: "#fff",
              boxShadow:
                "0 0 8px 2px rgba(255,255,255,0.9), 0 0 18px 6px rgba(150,190,255,0.55)",
            }}
          />
        </motion.div>
      ))}
    </div>
  );
}

// ─── Moon rise triggered by shooting stars ────────────────────────────────────
function ShootingStarMoonRise({ isDay }: { isDay: boolean }) {
  const [rises, setRises] = useState<MoonRise[]>([]);
  const nextId = useRef(0);

  const handleShot = useCallback(() => {
    if (isDay) return; // only show moon at night
    const id = nextId.current++;
    const duration = 5000;
    setRises((prev) => [...prev.slice(-2), { id, triggeredAt: Date.now(), duration }]);
    setTimeout(() => setRises((prev) => prev.filter((r) => r.id !== id)), duration + 1000);
  }, [isDay]);

  return (
    <>
      {/* Shooting stars — fires onShot callback */}
      <ShootingStars onShot={handleShot} />

      {/* Moon rises from mountains center on each shooting star (night only) */}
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
            initial={{ y: 180, opacity: 0 }}
            animate={{ y: -80, opacity: 1 }}
            exit={{ y: 180, opacity: 0 }}
            transition={{
              y: { type: "spring", stiffness: 28, damping: 14 },
              opacity: { duration: 1.2 },
            }}
          >
            <Moon size={160} />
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
      style={{ background: "#000000" }}
    >
      {/* Deep-space nebula texture */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(60% 50% at 22% 18%, rgba(80,40,140,0.22), transparent 60%)," +
            "radial-gradient(55% 45% at 82% 26%, rgba(20,80,150,0.2), transparent 60%)," +
            "radial-gradient(70% 60% at 50% 95%, rgba(120,40,90,0.18), transparent 65%)",
        }}
      />

      {/* Stars */}
      <StarCanvas />

      {/* Shooting stars — with moon-rise on each shot (night only), no moon on asteroids */}
      <ShootingStarMoonRise isDay={isDay} />

      {/* Asteroids — rock only, no moon effect */}
      <AsteroidSystem />

      {/* PRIMARY CELESTIAL BODY — rises fully from mountains center.
          No scale shrink: starts below screen, rises to show the full disc. */}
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
          initial={{ y: 380, opacity: 0 }}
          animate={entered ? { y: -110, opacity: 1 } : {}}
          transition={{
            y: { type: "spring", stiffness: 20, damping: 15, delay: 0.3 },
            opacity: { duration: 1.6, delay: 0.3 },
          }}
        >
          {isDay ? <Sun /> : <Moon />}
        </motion.div>
      </div>

      {/* Horizon glow */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "48%",
          background: isDay
            ? "linear-gradient(to top, rgba(255,150,30,0.16), rgba(255,90,0,0.06) 40%, transparent)"
            : "linear-gradient(to top, rgba(80,100,210,0.16), rgba(60,80,180,0.06) 40%, transparent)",
          pointerEvents: "none",
        }}
      />
      {/* Ground haze / mountain silhouette */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "14%",
          background: "linear-gradient(to top, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.7) 40%, transparent 100%)",
        }}
      />
    </div>
  );
}
