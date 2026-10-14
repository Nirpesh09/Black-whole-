import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationFrame, useReducedMotion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { EASE } from "./motion";

export type Stage = { icon: LucideIcon; title: string; text: string; detail: string };

const RX = 170;
const RY = 62;
const TILT = -0.22; // radians, so the orbit reads as a tilted ring
const OMEGA = 0.16; // rad/s — one lap ≈ 39 s

/** Ellipse point at parameter θ, rotated by TILT, centred at (200, 200). */
function orbitPoint(theta: number) {
  const x = RX * Math.cos(theta);
  const y = RY * Math.sin(theta);
  const c = Math.cos(TILT);
  const s = Math.sin(TILT);
  return { x: 200 + x * c - y * s, y: 200 + x * s + y * c, depth: Math.sin(theta) }; // depth: -1 back … +1 front
}

export function PipelineOrbit({ stages, interval = 2800 }: { stages: Stage[]; interval?: number }) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const [pinned, setPinned] = useState(false);
  const nodeRefs = useRef<(SVGGElement | null)[]>([]);
  const cometRef = useRef<SVGCircleElement>(null);
  const trailRef = useRef<SVGPathElement>(null);
  const angle = useRef(0);
  const lastT = useRef(0);

  useEffect(() => {
    if (pinned || reduce) return;
    const id = window.setInterval(() => setActive((a) => (a + 1) % stages.length), interval);
    return () => window.clearInterval(id);
  }, [pinned, reduce, interval, stages.length]);

  useAnimationFrame((t) => {
    const dt = lastT.current ? Math.min((t - lastT.current) / 1000, 0.05) : 0;
    lastT.current = t;
    if (!reduce) angle.current += OMEGA * dt;
    const n = stages.length;
    for (let i = 0; i < n; i++) {
      const el = nodeRefs.current[i];
      if (!el) continue;
      const theta = angle.current + (i * Math.PI * 2) / n;
      const p = orbitPoint(theta);
      const scale = 0.78 + 0.22 * (p.depth + 1) * 0.5 + (i === active ? 0.18 : 0);
      el.setAttribute("transform", `translate(${p.x} ${p.y}) scale(${scale})`);
      el.style.opacity = String(0.45 + 0.55 * (p.depth + 1) * 0.5);
    }
    // Comet runs ahead of the active node, trailing a dashed arc behind it.
    const headTheta = angle.current + (active * Math.PI * 2) / n - 0.55 + Math.sin(t / 900) * 0.06;
    const head = orbitPoint(headTheta);
    cometRef.current?.setAttribute("cx", String(head.x));
    cometRef.current?.setAttribute("cy", String(head.y));
    if (trailRef.current) {
      let d = "";
      const segs = 18;
      for (let k = 0; k <= segs; k++) {
        const th = headTheta - (k / segs) * 0.9;
        const q = orbitPoint(th);
        d += `${k === 0 ? "M" : "L"}${q.x.toFixed(1)} ${q.y.toFixed(1)} `;
      }
      trailRef.current.setAttribute("d", d);
    }
  });

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
      {/* ── Orbit ── */}
      <div
        className="relative mx-auto aspect-square w-full max-w-[460px]"
        onPointerEnter={() => setPinned(true)}
        onPointerLeave={() => setPinned(false)}
      >
        <div
          className="pointer-events-none absolute inset-[18%] rounded-full bg-primary/15 blur-3xl"
          aria-hidden="true"
        />
        <svg
          viewBox="0 0 400 400"
          className="relative h-full w-full overflow-visible"
          role="img"
          aria-label="The six build stages orbiting the Black Whole core"
        >
          <defs>
            <radialGradient id="po-core" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#000" />
              <stop offset="70%" stopColor="#000" />
              <stop offset="100%" stopColor="color-mix(in oklab, var(--primary) 70%, #000)" />
            </radialGradient>
            <filter id="po-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Orbit path (tilted ellipse). */}
          <g transform={`rotate(${(TILT * 180) / Math.PI} 200 200)`}>
            <ellipse
              cx="200"
              cy="200"
              rx={RX}
              ry={RY}
              fill="none"
              stroke="currentColor"
              className="text-border"
              strokeWidth="1"
            />
            <ellipse
              cx="200"
              cy="200"
              rx={RX * 0.72}
              ry={RY * 0.72}
              fill="none"
              stroke="currentColor"
              className="text-border/60"
              strokeWidth="1"
              strokeDasharray="2 6"
            />
          </g>

          {/* Core: the hole and its photon ring. */}
          <circle cx="200" cy="200" r="44" fill="url(#po-core)" />
          <circle
            cx="200"
            cy="200"
            r="46"
            fill="none"
            stroke="var(--primary)"
            strokeOpacity="0.8"
            strokeWidth="1.5"
            filter="url(#po-glow)"
          />
          <circle
            cx="200"
            cy="200"
            r="54"
            fill="none"
            stroke="var(--primary)"
            strokeOpacity="0.25"
            strokeWidth="6"
            className={cn(!reduce && "home-ring-breathe")}
          />

          {/* Comet + trail. */}
          <path
            ref={trailRef}
            fill="none"
            stroke="var(--primary)"
            strokeOpacity="0.7"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="3 5"
          />
          <circle ref={cometRef} r="4" fill="var(--primary)" filter="url(#po-glow)" />

          {/* Stage nodes. */}
          {stages.map((stage, i) => {
            const Icon = stage.icon;
            const isActive = i === active;
            return (
              <g
                key={stage.title}
                ref={(el) => {
                  nodeRefs.current[i] = el;
                }}
                className="cursor-pointer transition-opacity"
                onClick={() => setActive(i)}
                role="button"
                tabIndex={0}
                aria-label={`Show the ${stage.title} stage`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActive(i);
                  }
                }}
              >
                <circle
                  r="22"
                  fill="var(--card)"
                  stroke={isActive ? "var(--primary)" : "var(--border)"}
                  strokeWidth={isActive ? 2 : 1}
                  filter={isActive ? "url(#po-glow)" : undefined}
                />
                {isActive && <circle r="22" fill="var(--primary)" fillOpacity="0.14" />}
                <foreignObject x="-11" y="-11" width="22" height="22">
                  <div
                    className={cn(
                      "flex h-full w-full items-center justify-center",
                      isActive ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    <Icon className="h-[15px] w-[15px]" />
                  </div>
                </foreignObject>
                <text
                  y="40"
                  textAnchor="middle"
                  className={cn(
                    "fill-current font-sans text-[11px] font-semibold",
                    isActive ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {String(i + 1).padStart(2, "0")} {stage.title}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* ── Stage list ── */}
      <ol
        className="space-y-2"
        onPointerEnter={() => setPinned(true)}
        onPointerLeave={() => setPinned(false)}
      >
        {stages.map((stage, i) => {
          const isActive = i === active;
          const Icon = stage.icon;
          return (
            <li key={stage.title}>
              <button
                type="button"
                onClick={() => setActive(i)}
                onFocus={() => setActive(i)}
                aria-expanded={isActive}
                className={cn(
                  "group relative w-full overflow-hidden rounded-2xl border p-4 text-left transition-colors",
                  isActive
                    ? "studio-panel border-primary/40"
                    : "border-transparent hover:border-border/70 hover:bg-card/40",
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="po-active-bar"
                    className="absolute inset-y-3 left-0 w-[3px] rounded-r-full bg-primary"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all",
                      isActive
                        ? "border-primary/40 bg-primary/12 text-primary shadow-[0_0_20px_color-mix(in_oklab,var(--primary)_35%,transparent)]"
                        : "border-border/70 bg-background/40 text-muted-foreground",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground/60">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span
                    className={cn(
                      "font-display text-base font-semibold",
                      isActive ? "text-foreground" : "text-foreground/80",
                    )}
                  >
                    {stage.title}
                  </span>
                  <span className="ml-auto hidden text-xs text-muted-foreground sm:block">
                    {isActive ? "" : stage.detail}
                  </span>
                </div>
                <AnimatePresence initial={false}>
                  {isActive && (
                    <motion.div
                      key="body"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.45, ease: EASE }}
                      className="overflow-hidden"
                    >
                      <p className="pl-12 pt-3 text-sm leading-6 text-muted-foreground">
                        {stage.text}
                      </p>
                      <div className="mt-3 ml-12 rounded-xl border border-primary/20 bg-background/60 p-2.5 font-mono text-[11px] text-primary backdrop-blur-md">
                        <span className="text-muted-foreground">{"// real-time telemetry"}</span>
                        <div className="mt-0.5 flex items-center justify-between">
                          <span>[stage:{stage.title.toLowerCase()}] verification="valid"</span>
                          <span className="text-emerald-400">● live</span>
                        </div>
                      </div>
                      {/* Progress bar for the autoplay — purely a timer indicator. */}
                      {!pinned && !reduce && (
                        <motion.span
                          key={`${active}-bar`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: interval / 1000, ease: "linear" }}
                          className="mt-3 ml-12 block h-px origin-left bg-primary/50"
                        />
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
