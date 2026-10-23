import { motion, useAnimationFrame } from "framer-motion";
import { useEffect, useRef, useState } from "react";

function getTimeInfo() {
  const now = new Date();
  const h = now.getHours();
  const m = now.getMinutes();
  const s = now.getSeconds();
  const totalMinutes = h * 60 + m + s / 60;

  const isDay = h >= 6 && h < 18;
  // Sun: rises 6am (t=0) sets 6pm (t=1)
  const sunProgress = Math.max(0, Math.min(1, (totalMinutes - 360) / 720));
  // Moon: rises 6pm (t=0) sets 6am (t=1), handles midnight wrap
  let moonMinutes = totalMinutes >= 1080 ? totalMinutes - 1080 : totalMinutes + 360;
  const moonProgress = Math.max(0, Math.min(1, moonMinutes / 720));

  return { isDay, sunProgress, moonProgress, h, m, s };
}

function arcPosition(progress: number, vw: number, vh: number) {
  // Semicircle arc: left horizon -> top -> right horizon
  const angle = Math.PI - progress * Math.PI; // 180deg -> 0deg
  const cx = vw / 2;
  const hy = vh * 0.88;
  const r = Math.min(vw * 0.46, vh * 0.72);
  return {
    x: cx + r * Math.cos(angle),
    y: hy - r * Math.sin(angle),
  };
}

// ─── Pixel art definitions ───────────────────────────────────────────────────
const T = "transparent";
const SY = "#FFE033"; // sun yellow
const SO = "#FFA500"; // sun orange
const SW = "#FFF4A0"; // sun white-hot
const SR = "#FF7B00"; // sun ray

// 14×14 sun
const SUN_ART: string[][] = [
  [T,   T,   T,   SR,  T,   T,   T,   T,   T,   SR,  T,   T,   T,   T  ],
  [T,   T,   SR,  SO,  SR,  T,   T,   T,   SR,  SO,  SR,  T,   T,   T  ],
  [T,   SR,  SO,  SY,  SO,  SR,  T,   SR,  SO,  SY,  SO,  SR,  T,   T  ],
  [SR,  SO,  SY,  SW,  SY,  SO,  SR,  SO,  SY,  SW,  SY,  SO,  SR,  T  ],
  [T,   SR,  SO,  SY,  SO,  SR,  T,   SR,  SO,  SY,  SO,  SR,  T,   T  ],
  [T,   T,   SR,  SO,  SR,  T,   SO,  T,   SR,  SO,  SR,  T,   T,   T  ],
  [T,   T,   T,   T,   T,   SO,  SY,  SO,  T,   T,   T,   T,   T,   T  ],
  [SR,  SO,  T,   T,   SO,  SY,  SW,  SY,  SO,  T,   T,   SO,  SR,  T  ],
  [T,   T,   T,   T,   T,   SO,  SY,  SO,  T,   T,   T,   T,   T,   T  ],
  [T,   T,   SR,  SO,  SR,  T,   SO,  T,   SR,  SO,  SR,  T,   T,   T  ],
  [SR,  SO,  SY,  SW,  SY,  SO,  SR,  SO,  SY,  SW,  SY,  SO,  SR,  T  ],
  [T,   SR,  SO,  SY,  SO,  SR,  T,   SR,  SO,  SY,  SO,  SR,  T,   T  ],
  [T,   T,   SR,  SO,  SR,  T,   T,   T,   SR,  SO,  SR,  T,   T,   T  ],
  [T,   T,   T,   SR,  T,   T,   T,   T,   T,   SR,  T,   T,   T,   T  ],
];

const ML = "#E8E8E8"; // moon light
const MM = "#C0C0C0"; // moon mid
const MD = "#909090"; // moon dark (crater)
const MC = "#707070"; // moon crater deep
const MB = "#B0B0B0"; // moon base

// 14×14 moon
const MOON_ART: string[][] = [
  [T,   T,   T,   ML,  ML,  ML,  ML,  ML,  ML,  T,   T,   T,   T,   T  ],
  [T,   T,   ML,  MM,  MM,  MM,  MM,  MM,  MM,  ML,  T,   T,   T,   T  ],
  [T,   ML,  MM,  MB,  MC,  MD,  MM,  MB,  MM,  MM,  ML,  T,   T,   T  ],
  [ML,  MM,  MB,  MD,  MC,  MD,  MB,  MM,  MM,  MM,  MM,  ML,  T,   T  ],
  [ML,  MM,  MM,  MD,  MD,  MM,  MM,  MM,  MM,  MD,  MM,  MM,  ML,  T  ],
  [ML,  MM,  MM,  MB,  MM,  MM,  MM,  MM,  MD,  MC,  MD,  MM,  MM,  ML ],
  [ML,  MM,  MM,  MM,  MM,  MM,  MB,  MM,  MD,  MD,  MM,  MM,  MM,  ML ],
  [ML,  MM,  MM,  MM,  MM,  MB,  MC,  MB,  MM,  MM,  MM,  MM,  MM,  ML ],
  [ML,  MM,  MM,  MM,  MM,  MM,  MB,  MM,  MM,  MM,  MD,  MM,  ML,  T  ],
  [ML,  MM,  MM,  MM,  MM,  MM,  MM,  MM,  MM,  MD,  MC,  MM,  ML,  T  ],
  [T,   ML,  MM,  MM,  MM,  MM,  MM,  MM,  MM,  MD,  MM,  ML,  T,   T  ],
  [T,   T,   ML,  MM,  MM,  MM,  MM,  MM,  MM,  ML,  T,   T,   T,   T  ],
  [T,   T,   T,   ML,  ML,  ML,  ML,  ML,  ML,  T,   T,   T,   T,   T  ],
  [T,   T,   T,   T,   T,   T,   T,   T,   T,   T,   T,   T,   T,   T  ],
];

function PixelArt({ art, pixelSize = 8 }: { art: string[][]; pixelSize?: number }) {
  const rows = art.length;
  const cols = art[0]?.length ?? 0;
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${cols}, ${pixelSize}px)`,
        gridTemplateRows: `repeat(${rows}, ${pixelSize}px)`,
        imageRendering: "pixelated",
      }}
    >
      {art.flatMap((row, ri) =>
        row.map((color, ci) => (
          <div
            key={`${ri}-${ci}`}
            style={{
              width: pixelSize,
              height: pixelSize,
              backgroundColor: color,
            }}
          />
        ))
      )}
    </div>
  );
}

function CelestialBody({ isDay }: { isDay: boolean }) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    function update() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const { sunProgress, moonProgress } = getTimeInfo();
      const progress = isDay ? sunProgress : moonProgress;
      const p = arcPosition(progress, vw, vh);
      setPos(p);
    }
    update();
    setReady(true);
    const id = setInterval(update, 60_000); // update every minute
    return () => clearInterval(id);
  }, [isDay]);

  if (!ready) return null;

  const size = 14 * 10; // 14 pixels × 10px each

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 1.2, ease: "easeOut" }}
      style={{
        position: "absolute",
        left: pos.x - size / 2,
        top: pos.y - size / 2,
        zIndex: 2,
        pointerEvents: "none",
        filter: isDay
          ? "drop-shadow(0 0 40px #FFD70088) drop-shadow(0 0 80px #FFA50055)"
          : "drop-shadow(0 0 25px #C0C0C088) drop-shadow(0 0 60px #8080FF44)",
      }}
    >
      {isDay ? (
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 120, repeat: Infinity, ease: "linear" }}
        >
          <PixelArt art={SUN_ART} pixelSize={10} />
        </motion.div>
      ) : (
        <PixelArt art={MOON_ART} pixelSize={10} />
      )}
    </motion.div>
  );
}

// ─── Asteroid ────────────────────────────────────────────────────────────────
const AR = "#8B7355"; // asteroid rock
const AD = "#6B5A3E"; // asteroid dark
const AH = "#A08B6B"; // asteroid highlight
const AL = "#5A4A30"; // asteroid shadow

const ASTEROID_ART: string[][] = [
  [T,   T,   T,   AL,  AD,  AR,  T,   T,   T,   T  ],
  [T,   T,   AL,  AD,  AR,  AH,  AR,  T,   T,   T  ],
  [T,   AL,  AD,  AR,  AH,  AR,  AR,  AD,  T,   T  ],
  [AL,  AD,  AR,  AH,  AR,  AR,  AD,  AR,  AL,  T  ],
  [AD,  AR,  AH,  AR,  AL,  AR,  AD,  AL,  AD,  AL ],
  [AR,  AH,  AR,  AR,  AD,  AL,  AR,  AD,  AR,  AD ],
  [T,   AR,  AR,  AD,  AR,  AR,  AL,  AR,  AD,  T  ],
  [T,   T,   AD,  AR,  AH,  AR,  AR,  AD,  T,   T  ],
  [T,   T,   T,   AL,  AR,  AR,  AD,  T,   T,   T  ],
  [T,   T,   T,   T,   AD,  AL,  T,   T,   T,   T  ],
];

function Asteroid() {
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    // Random delay before first appearance
    const delay = 8000 + Math.random() * 12000;
    const t = setTimeout(() => setCycle(1), delay);
    return () => clearTimeout(t);
  }, []);

  const [dims, setDims] = useState({ vw: 1200, vh: 800 });
  useEffect(() => {
    setDims({ vw: window.innerWidth, vh: window.innerHeight });
  }, []);

  if (!cycle) return null;

  const size = 10 * 7; // 10px per pixel

  return (
    <motion.div
      key={cycle}
      style={{ position: "absolute", zIndex: 3, pointerEvents: "none" }}
      initial={{ x: dims.vw + 100, y: -80, rotate: -35, opacity: 0 }}
      animate={{ x: -200, y: dims.vh * 0.7, rotate: -35, opacity: [0, 1, 1, 0] }}
      transition={{ duration: 4.5, ease: "easeIn", opacity: { times: [0, 0.05, 0.9, 1] } }}
      onAnimationComplete={() => {
        setTimeout(() => setCycle((c) => c + 1), 15000 + Math.random() * 20000);
      }}
    >
      <div style={{ filter: "drop-shadow(0 0 12px #A08B6B99) drop-shadow(-8px 8px 20px #FF660055)" }}>
        {/* Tail */}
        <div
          style={{
            position: "absolute",
            right: size - 4,
            top: size / 2 - 3,
            width: 200,
            height: 6,
            background: "linear-gradient(90deg, rgba(255,200,100,0.6), transparent)",
            borderRadius: 4,
            filter: "blur(2px)",
          }}
        />
        <div
          style={{
            position: "absolute",
            right: size - 4,
            top: size / 2 + 2,
            width: 140,
            height: 3,
            background: "linear-gradient(90deg, rgba(255,140,60,0.4), transparent)",
            borderRadius: 4,
            filter: "blur(3px)",
          }}
        />
        <PixelArt art={ASTEROID_ART} pixelSize={7} />
      </div>
    </motion.div>
  );
}

// ─── Live Clock (exported so pages render it OUTSIDE the -z-10 stacking ctx) ─
export function LiveClock() {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    function format() {
      const now = new Date();
      return now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    }
    setTime(format());
    const id = setInterval(() => setTime(format()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!time) return null;

  return (
    <div
      // Hidden on phones/tablets: the fixed clock used to sit on top of the
      // workspace header's right-side buttons and clip them off-screen.
      className="max-md:hidden"
      style={{
        position: "fixed",
        top: 14,
        right: 18,
        zIndex: 100,
        fontFamily: "monospace",
        fontSize: 11,
        color: "oklch(0.75 0.05 290 / 0.65)",
        letterSpacing: "0.08em",
        pointerEvents: "none",
        userSelect: "none",
        backdropFilter: "blur(4px)",
        padding: "2px 6px",
        borderRadius: 4,
        background: "oklch(0.1 0.01 290 / 0.3)",
        border: "1px solid oklch(0.5 0.05 290 / 0.15)",
      }}
    >
      {time}
    </div>
  );
}

// ─── Sky gradient (day/night) ────────────────────────────────────────────────
function SkyGradient({ isDay }: { isDay: boolean }) {
  return (
    <motion.div
      className="absolute inset-0"
      initial={false}
      animate={{
        background: isDay
          ? "radial-gradient(ellipse at top, oklch(0.28 0.08 240 / 0.6), transparent 55%)"
          : "radial-gradient(ellipse at top, oklch(0.14 0.04 270 / 0.8), transparent 60%)",
      }}
      transition={{ duration: 3 }}
    />
  );
}

// ─── Main export ─────────────────────────────────────────────────────────────
export function WarpBackground({ intense = false }: { intense?: boolean }) {
  const [timeInfo, setTimeInfo] = useState(() => getTimeInfo());

  useEffect(() => {
    const id = setInterval(() => setTimeInfo(getTimeInfo()), 60_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="cosmic-animated pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background">
      {/* Sky gradient */}
      <SkyGradient isDay={timeInfo.isDay} />

      {/* Sun or Moon */}
      <CelestialBody isDay={timeInfo.isDay} />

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
          background: "radial-gradient(circle, oklch(0.65 0.2 295 / 0.9), transparent 65%)",
          animation: "cosmic-drift 26s ease-in-out infinite",
        }}
      />
      <div
        className="absolute right-[-12%] top-[20%] h-[50vmax] w-[50vmax] rounded-full opacity-[0.3] blur-[110px]"
        style={{
          background: "radial-gradient(circle, oklch(0.78 0.13 200 / 0.85), transparent 65%)",
          animation: "cosmic-drift-2 32s ease-in-out infinite",
        }}
      />
      <div
        className="absolute bottom-[-20%] left-[25%] h-[45vmax] w-[45vmax] rounded-full opacity-[0.22] blur-[120px]"
        style={{
          background: "radial-gradient(circle, oklch(0.7 0.18 330 / 0.8), transparent 65%)",
          animation: "cosmic-drift 38s ease-in-out infinite",
        }}
      />

      {/* Asteroid */}
      <Asteroid />

      {/* star dust */}
      <StarField intense={intense} isDay={timeInfo.isDay} />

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

function StarField({ intense, isDay }: { intense: boolean; isDay: boolean }) {
  const count = intense ? 60 : 36;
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
    <motion.div
      className="absolute inset-0"
      animate={{ opacity: isDay ? 0.25 : 1 }}
      transition={{ duration: 3 }}
    >
      {stars.map((s) => (
        <motion.span
          key={s.id}
          className="absolute rounded-full bg-white"
          style={{ top: `${s.top}%`, left: `${s.left}%`, width: s.size, height: s.size }}
          animate={{ opacity: [0.1, 0.8, 0.1] }}
          transition={{ duration: s.duration, delay: s.delay, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </motion.div>
  );
}

export { WarpBackground as CosmicBackground };
