import { useEffect, useMemo, useState } from "react";

/**
 * The living sky over the hero photo.
 *
 * Read the visitor's wall clock and render a real day/night cycle:
 * at 18:00 local time the moon starts climbing from behind the mountain
 * ridge while night slowly falls; at 06:00 the night dissolves back to
 * day. In between, clouds drift, the campfire smokes and glows, stars
 * twinkle, and a breeze sweeps the meadow. Everything is pure DOM/CSS,
 * pointer-events pass through to the prompt.
 */

type Sky = {
  night: number; // 0 = full day … 1 = full night
  moonAlt: number; // 0 = hidden behind the ridge … 1 = high in the sky
  moonOp: number; // fade in around 18:00, out around 06:00
  horizon: number; // warm glow while the light is changing (dawn/dusk)
};

const DAY: Sky = { night: 0, moonAlt: 0, moonOp: 0, horizon: 0 };

function readSky(date: Date): Sky {
  const h = date.getHours() + date.getMinutes() / 60;

  // Night falls 18:00→20:00, holds to 06:00, lifts 06:00→08:00.
  let night: number;
  if (h >= 8 && h < 18) night = 0;
  else if (h >= 20 || h < 6) night = 1;
  else if (h >= 18) night = (h - 18) / 2;
  else night = 1 - (h - 6) / 2;

  // The moon's 12-hour arc: rises at 18:00 behind the ridge, peaks at
  // midnight, sets behind it again by 06:00.
  const hNight = h >= 18 ? h - 18 : h + 6;
  const inNight = hNight >= 0 && hNight <= 12;
  const moonAlt = inNight ? Math.sin((Math.PI * hNight) / 12) : 0;
  const moonOp = inNight ? Math.max(0, Math.min(hNight, 12 - hNight, 1)) : 0;

  // Warm light on the horizon only while the transition is happening.
  const horizon = Math.max(0, 1 - Math.abs(night - 0.5) * 2.2);

  return { night, moonAlt, moonOp, horizon };
}

const FIRE = { x: 36, y: 61 }; // campfire position in the photo, % of frame
const RIDGE = 33; // where the mountain ridge cuts the sky, % from top

// Deterministic star field — stable across renders and SSR-safe.
const STARS = Array.from({ length: 42 }, (_, i) => ({
  left: `${(i * 37.7 + 13) % 97}%`,
  top: `${(i * 23.3 + 4) % 26}%`,
  size: 1.4 + ((i * 7) % 3) * 0.9,
  delay: `${((i * 13) % 30) / 10}s`,
}));

const CLOUDS = [
  { top: "5%", w: "26vw", h: "7vh", dur: "75s", delay: "-20s", op: 0.5 },
  { top: "13%", w: "18vw", h: "5vh", dur: "110s", delay: "-70s", op: 0.4 },
  { top: "21%", w: "32vw", h: "8vh", dur: "150s", delay: "-40s", op: 0.34 },
];

function mix(a: number, b: number, t: number) {
  return Math.round(a + (b - a) * t);
}

export function HeroAtmosphere() {
  const [sky, setSky] = useState<Sky>(DAY);

  useEffect(() => {
    const tick = () => setSky(readSky(new Date()));
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const night = sky.night;
  const cloudColor = `rgba(${mix(255, 125, night)},${mix(255, 138, night)},${mix(255, 158, night)},${mix(0.42, 0.16, night)})`;
  const smokeColor = `rgba(${mix(235, 168, night)},${mix(240, 178, night)},${mix(245, 190, night)},${mix(0.5, 0.24, night)})`;

  const moon = useMemo(() => {
    const size = "clamp(46px, 6.5vw, 92px)";
    return (
      <div
        className="hero-motion absolute rounded-full"
        style={{
          left: `${74 - 30 * sky.moonAlt}%`,
          top: `${RIDGE - 25 * sky.moonAlt}%`,
          width: size,
          height: size,
          opacity: sky.moonOp,
          background:
            "radial-gradient(circle at 34% 32%, #f8fafc 0%, #dbe4ee 55%, #aab6c4 100%)",
          boxShadow:
            "0 0 34px 8px rgba(226,232,240,0.5), 0 0 110px 34px rgba(148,163,184,0.28)",
          transform: "translate(-50%, -50%)",
        }}
        aria-hidden="true"
      />
    );
  }, [sky.moonAlt, sky.moonOp]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Stars — only exist at night */}
      {night > 0.04 &&
        STARS.map((star, i) => (
          <span
            key={i}
            className="hero-motion absolute rounded-full bg-slate-100"
            style={{
              left: star.left,
              top: star.top,
              width: star.size,
              height: star.size,
              opacity: night,
              animation: `hero-star-twinkle 3.2s ease-in-out ${star.delay}s infinite alternate`,
            }}
          />
        ))}

      {/* The moon, climbing its arc */}
      {moon}

      {/* Drifting clouds, tinted by the hour */}
      {CLOUDS.map((cloud, i) => (
        <div
          key={i}
          className="hero-motion absolute left-0 rounded-full blur-xl"
          style={{
            top: cloud.top,
            width: cloud.w,
            height: cloud.h,
            background: cloudColor,
            opacity: cloud.op,
            animation: `hero-cloud-drift ${cloud.dur} linear ${cloud.delay}s infinite`,
          }}
        />
      ))}

      {/* Warm horizon light while dawn or dusk is underway */}
      <div
        className="absolute rounded-full blur-3xl"
        style={{
          left: "48%",
          top: "22%",
          width: "46vw",
          height: "26vh",
          opacity: sky.horizon,
          background:
            "radial-gradient(ellipse at center, rgba(251,146,60,0.4), rgba(251,146,60,0) 70%)",
        }}
      />

      {/* Night veil over the whole valley */}
      <div
        className="absolute inset-0"
        style={{
          opacity: night,
          background:
            "linear-gradient(180deg, rgba(3,7,18,0.88) 0%, rgba(4,9,22,0.5) 55%, rgba(2,6,14,0.66) 100%)",
        }}
      />

      {/* The campfire's glow, always alive */}
      <div
        className="hero-motion absolute rounded-full"
        style={{
          left: `${FIRE.x}%`,
          top: `${FIRE.y}%`,
          width: "clamp(60px, 9vw, 130px)",
          height: "clamp(60px, 9vw, 130px)",
          transform: "translate(-50%, -35%)",
          background:
            "radial-gradient(circle at center, rgba(255,176,84,0.75), rgba(251,146,60,0.28) 45%, rgba(251,146,60,0) 70%)",
          animation: "hero-fire-flicker 1.7s ease-in-out infinite alternate",
        }}
      />

      {/* Smoke curling up from the fire, leaning left with the wind */}
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="hero-motion absolute rounded-full blur-[7px]"
          style={{
            left: `${FIRE.x}%`,
            top: `${FIRE.y - 2}%`,
            width: "clamp(16px, 2.4vw, 34px)",
            height: "clamp(16px, 2.4vw, 34px)",
            background: smokeColor,
            animation: `hero-smoke-rise 6.5s ease-out ${i * 2.1}s infinite`,
          }}
        />
      ))}

      {/* A breeze sweeping through the meadow grass */}
      <div
        className="hero-motion absolute bottom-[6%] h-[34%] w-[42%] blur-md"
        style={{
          background:
            "linear-gradient(100deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.09) 50%, rgba(255,255,255,0) 100%)",
          animation: "hero-wind-sweep 13s linear infinite",
        }}
      />
    </div>
  );
}
