import { useEffect, useState } from "react";
import { Blocks, Globe, Rocket, Sparkles } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { CountUp } from "@/components/dashboard/count-up";

/**
 * The left half of the sign-in screen: a black hole rendered entirely in CSS
 * (lensing, an infalling accretion disk, Doppler beaming and the event
 * horizon itself), sitting under the product's actual claim.
 *
 * No WebGL here on purpose — this screen is server-rendered and has to paint
 * before anything else loads, so the hero is a handful of composited layers
 * instead of a canvas. Every animation is disabled under reduced-motion.
 */

const PILLARS = [
  {
    id: "plans",
    title: "It plans before it builds",
    body: "A real engineering loop, not a one-shot guess.",
    icon: Blocks,
  },
  {
    id: "runs",
    title: "It runs what it writes",
    body: "Code executes in a live sandbox and gets fixed.",
    icon: Sparkles,
  },
  {
    id: "publishes",
    title: "It publishes for you",
    body: "A live URL you own, on the first attempt.",
    icon: Globe,
  },
];

const TESTIMONIALS = [
  { quote: "Built my agency site in 40 seconds.", author: "Sarah K." },
  { quote: "Finally an AI builder that doesn't break.", author: "Mike T." },
  { quote: "Black Whole Agent saved me 10 hours a week.", author: "Priya R." },
];

const WEBSITES_BUILT = 12847;

function BlackHole() {
  return (
    <div className="auth-bh" aria-hidden="true">
      <div className="auth-bh__lens" />
      <div className="auth-bh__disk" />
      <div className="auth-bh__beaming" />
      <div className="auth-bh__streaks" />
      <div className="auth-bh__ring" />
      <div className="auth-bh__horizon" />
    </div>
  );
}

export function AuthShowcase() {
  const [index, setIndex] = useState(0);
  // The screen is server-rendered, so the carousel only starts after mount —
  // rendering a different testimonial on the server would be a mismatch.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const id = window.setInterval(() => setIndex((i) => (i + 1) % TESTIMONIALS.length), 5200);
    return () => window.clearInterval(id);
  }, []);

  const testimonial = TESTIMONIALS[index];

  return (
    <div className="auth-root relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12 xl:px-16">
      {/* Backdrop */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 60% at 50% 42%, rgba(56,217,245,0.13), transparent 62%), radial-gradient(ellipse 45% 40% at 18% 78%, rgba(167,139,250,0.12), transparent 66%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(rgba(56,217,245,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(56,217,245,0.05) 1px, transparent 1px)",
            backgroundSize: "58px 58px",
            WebkitMaskImage:
              "radial-gradient(ellipse 78% 62% at 50% 40%, #000 0%, transparent 76%)",
            maskImage: "radial-gradient(ellipse 78% 62% at 50% 40%, #000 0%, transparent 76%)",
          }}
        />
        <div className="auth-grain" />
      </div>

      {/* Wordmark */}
      <div className="relative z-10">
        <WarpWordmark size={34} />
      </div>

      {/* Hero */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-5 py-6 text-center xl:gap-6">
        <BlackHole />

        {/* Explicit width: left to shrink-to-fit, the `<br/>` line would wrap
            "Every idea has an" onto three lines in Syne at this size. */}
        <div className="w-[430px] max-w-full">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#38d9f5]">
            Black Whole Studio
          </p>
          <h2 className="mt-3 font-display text-[34px] font-bold leading-[1.1] tracking-[-0.03em] text-[#f2f7fa] xl:text-[40px]">
            Every idea has an
            <br />
            <span className="bg-clip-text text-transparent [background-image:linear-gradient(100deg,#38d9f5,#a78bfa_50%,#38d9f5)] [background-size:200%_100%]">
              event horizon.
            </span>
          </h2>
          <p className="mx-auto mt-3 max-w-sm text-[14.5px] leading-relaxed text-[#9db0bb]">
            Cross it. Describe what you want, and watch a real agent plan, build and publish it.
          </p>
        </div>

        {/* What it actually does — the three concrete claims. */}
        <ul className="auth-showcase__pillars grid w-full max-w-md gap-2 text-left">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <li
                key={pillar.id}
                className="flex items-center gap-3 rounded-xl border border-[rgba(145,213,225,0.1)] bg-white/[0.025] px-3.5 py-2.5"
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-[rgba(56,217,245,0.25)] bg-[rgba(56,217,245,0.08)]">
                  <Icon className="h-3.5 w-3.5 text-[#38d9f5]" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold leading-tight text-[#e2eef3]">
                    {pillar.title}
                  </span>
                  <span className="mt-0.5 block text-[12px] leading-tight text-[#7f939d]">
                    {pillar.body}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>

        {/* Rotating social proof */}
        <div className="auth-showcase__proof w-full max-w-md">
          <div className="relative h-[66px]">
            {TESTIMONIALS.map((item, i) => (
              <figure
                key={item.author}
                aria-hidden={i !== index}
                className="absolute inset-0 flex flex-col items-center justify-center transition-all duration-700"
                style={{
                  opacity: i === index ? 1 : 0,
                  transform: i === index ? "translateY(0)" : "translateY(10px)",
                  transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)",
                }}
              >
                <blockquote className="text-[15px] font-medium text-[#dbe9ef]">
                  &ldquo;{mounted ? item.quote : TESTIMONIALS[0].quote}&rdquo;
                </blockquote>
                <figcaption className="mt-1.5 text-[12.5px] text-[#38d9f5]">
                  — {item.author}
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="mt-3 flex justify-center gap-2">
            {TESTIMONIALS.map((item, i) => (
              <button
                key={item.author}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Read the review from ${item.author}`}
                aria-current={i === index}
                className="h-1.5 rounded-full transition-all duration-500"
                style={{
                  width: i === index ? 22 : 6,
                  background: i === index ? "#38d9f5" : "rgba(145,213,225,0.28)",
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Footer stat */}
      <div className="relative z-10 flex items-end justify-between gap-6">
        <div>
          <p className="font-display text-[32px] font-bold leading-none tracking-[-0.03em] text-[#f2f7fa]">
            <CountUp value={WEBSITES_BUILT} format={(n) => Math.round(n).toLocaleString()} />
            <span className="text-[#38d9f5]">+</span>
          </p>
          <p className="mt-1.5 text-[13px] text-[#5d707a]">websites built this month</p>
        </div>
        <p className="inline-flex items-center gap-2 text-[13px] text-[#5d707a]">
          <Rocket className="h-3.5 w-3.5 text-[#7f939d]" aria-hidden="true" />
          Free to start
        </p>
      </div>
    </div>
  );
}

export default AuthShowcase;
