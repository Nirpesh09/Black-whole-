import { useEffect, useMemo, useRef, useState } from "react";
import { WarpWordmark } from "@/components/WarpLogo";

/**
 * Left split panel — pure black with animated orange particle field,
 * pulsing rings, cycling testimonials, and a counting stat.
 */

const TESTIMONIALS = [
  { quote: "Built my agency site in 40 seconds.", author: "Sarah K." },
  { quote: "Finally an AI builder that doesn't break.", author: "Mike T." },
  { quote: "Black Hole Agent saved me 10 hours a week.", author: "Priya R." },
];

const WEBSITES_BUILT = 12847;

function ParticleField() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Stable seed so SSR renders nothing; client renders after mount
  const particles = useMemo(
    () =>
      Array.from({ length: 90 }).map((_, i) => ({
        id: i,
        left: Math.random() * 100,
        size: 1 + Math.random() * 3,
        duration: 9 + Math.random() * 14,
        delay: -Math.random() * 22,
        opacity: 0.20 + Math.random() * 0.55,
        orange: Math.random() > 0.55,
      })),
    [],
  );

  if (!mounted) return null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {particles.map((p) => (
        <span
          key={p.id}
          className="animate-float-up absolute bottom-0 rounded-full"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size,
            opacity: p.opacity,
            background: p.orange ? "#F2532A" : "#fff",
            boxShadow: p.orange ? "0 0 7px #F2532A" : "0 0 5px rgba(255,255,255,0.6)",
            animationDuration: `${p.duration}s`,
            animationDelay: `${p.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

function WarpRings() {
  const rings = [
    { color: "#F2532A", size: 240, delay: 0 },
    { color: "rgba(255,255,255,0.25)", size: 340, delay: 0.8 },
    { color: "#F2532A", size: 440, delay: 1.6 },
  ];
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0 -translate-x-1/2 -translate-y-1/2">
      {rings.map((r, i) => (
        <span
          key={i}
          className="animate-pulse-ring absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border"
          style={{
            width: r.size,
            height: r.size,
            borderColor: r.color,
            borderWidth: 1,
            animationDelay: `${r.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

/** Subtle scanline overlay for depth. */
function Scanlines() {
  return (
    <div
      className="pointer-events-none absolute inset-0"
      style={{
        backgroundImage:
          "repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(255,255,255,0.012) 3px, rgba(255,255,255,0.012) 4px)",
      }}
    />
  );
}

function CountUp({ target, duration = 1500 }: { target: number; duration?: number }) {
  const [value, setValue] = useState(0);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return <>{value.toLocaleString()}</>;
}

export function AuthShowcase() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setIndex((i) => (i + 1) % TESTIMONIALS.length), 4000);
    return () => clearInterval(t);
  }, []);

  return (
    <div
      className="relative hidden flex-col justify-between overflow-hidden p-10 lg:flex"
      style={{ background: "#080808" }}
    >
      <ParticleField />
      <WarpRings />
      <Scanlines />

      {/* Logo */}
      <div className="relative z-10" style={{ filter: "drop-shadow(0 0 18px rgba(242,83,42,0.55))" }}>
        <WarpWordmark size={34} />
      </div>

      {/* Headline */}
      <div className="relative z-10 flex flex-1 flex-col justify-center gap-8">
        {/* Testimonial carousel */}
        <div className="relative h-36 w-full max-w-md">
          {TESTIMONIALS.map((t, i) => (
            <figure
              key={t.author}
              className="absolute inset-0 flex flex-col justify-center rounded-2xl border p-6 transition-all duration-700"
              style={{
                background: "rgba(255,255,255,0.04)",
                backdropFilter: "blur(20px)",
                borderColor: i === index ? "rgba(242,83,42,0.30)" : "rgba(255,255,255,0.07)",
                boxShadow: i === index ? "0 0 24px rgba(242,83,42,0.12)" : "none",
                opacity: i === index ? 1 : 0,
                transform: i === index ? "translateY(0)" : "translateY(16px)",
                pointerEvents: i === index ? "auto" : "none",
              }}
            >
              <blockquote className="text-lg font-medium text-white">
                &ldquo;{t.quote}&rdquo;
              </blockquote>
              <figcaption className="mt-2 text-sm" style={{ color: "#F2532A" }}>— {t.author}</figcaption>
            </figure>
          ))}
        </div>

        {/* Dot indicators */}
        <div className="flex gap-2">
          {TESTIMONIALS.map((_, i) => (
            <button
              key={i}
              onClick={() => setIndex(i)}
              className="rounded-full transition-all duration-300"
              style={{
                width: i === index ? 20 : 6,
                height: 6,
                background: i === index ? "#F2532A" : "rgba(255,255,255,0.25)",
              }}
              aria-label={`Testimonial ${i + 1}`}
            />
          ))}
        </div>
      </div>

      {/* Bottom stat */}
      <div className="relative z-10">
        <p className="text-3xl font-bold text-white" style={{ letterSpacing: "-0.04em" }}>
          <CountUp target={WEBSITES_BUILT} />
          <span style={{ color: "#F2532A" }}>+</span>
        </p>
        <p className="mt-1 text-sm" style={{ color: "rgba(255,255,255,0.50)" }}>websites built this month</p>
      </div>
    </div>
  );
}

export default AuthShowcase;
