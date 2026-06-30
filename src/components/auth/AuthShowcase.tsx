import { useEffect, useMemo, useRef, useState } from "react";
import { WarpWordmark } from "@/components/WarpLogo";

/**
 * Section 7B — animated visual showcase for the left side of the auth screen.
 * Deep-space gradient, drifting particle field, pulsing warp-tunnel rings,
 * cycling glassmorphic testimonials, and a counting-up "websites built" stat.
 */

const TESTIMONIALS = [
  { quote: "Built my agency site in 40 seconds.", author: "Sarah K." },
  { quote: "Finally an AI builder that doesn't break.", author: "Mike T." },
  { quote: "Warp Agent saved me 10 hours a week.", author: "Priya R." },
];

const WEBSITES_BUILT = 12847;

function ParticleField() {
  const particles = useMemo(
    () =>
      Array.from({ length: 80 }).map((_, i) => ({
        id: i,
        left: Math.random() * 100,
        size: 1 + Math.random() * 3,
        duration: 9 + Math.random() * 14,
        delay: -Math.random() * 20,
        opacity: 0.25 + Math.random() * 0.5,
      })),
    [],
  );

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {particles.map((p) => (
        <span
          key={p.id}
          className="animate-float-up absolute bottom-0 rounded-full bg-[#a5b4fc]"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size,
            opacity: p.opacity,
            boxShadow: "0 0 6px #818cf8",
            animationDuration: `${p.duration}s`,
            animationDelay: `${p.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

function WarpRings() {
  const colors = ["#6366f1", "#818cf8", "#7c3aed"];
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0 -translate-x-1/2 -translate-y-1/2">
      {colors.map((c, i) => (
        <span
          key={c}
          className="animate-pulse-ring absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border"
          style={{
            width: 260,
            height: 260,
            borderColor: c,
            animationDelay: `${i}s`,
          }}
        />
      ))}
    </div>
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
      style={{ background: "linear-gradient(160deg, #07070f 0%, #1a1a2e 100%)" }}
    >
      <ParticleField />
      <WarpRings />

      {/* Logo top-left with subtle glow */}
      <div className="relative z-10" style={{ filter: "drop-shadow(0 0 18px rgba(99,102,241,0.45))" }}>
        <WarpWordmark size={34} />
      </div>

      {/* Center testimonial */}
      <div className="relative z-10 flex flex-1 items-center">
        <div className="relative h-32 w-full max-w-md">
          {TESTIMONIALS.map((t, i) => (
            <figure
              key={t.author}
              className="absolute inset-0 flex flex-col justify-center rounded-2xl border p-6 transition-all duration-700"
              style={{
                background: "rgba(255,255,255,0.04)",
                backdropFilter: "blur(20px)",
                borderColor: "rgba(255,255,255,0.08)",
                opacity: i === index ? 1 : 0,
                transform: i === index ? "translateY(0)" : "translateY(16px)",
                pointerEvents: i === index ? "auto" : "none",
              }}
            >
              <blockquote className="text-lg font-medium text-[#e2e8f0]">
                &ldquo;{t.quote}&rdquo;
              </blockquote>
              <figcaption className="mt-2 text-sm text-[#818cf8]">— {t.author}</figcaption>
            </figure>
          ))}
        </div>
      </div>

      {/* Bottom counter */}
      <div className="relative z-10">
        <p className="text-3xl font-bold text-[#e2e8f0]">
          <CountUp target={WEBSITES_BUILT} />
        </p>
        <p className="text-sm text-[#94a3b8]">websites built this month</p>
      </div>
    </div>
  );
}

export default AuthShowcase;
