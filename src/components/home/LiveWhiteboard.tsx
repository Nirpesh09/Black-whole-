import { useRef, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import {
  MousePointer2,
  Square,
  Circle,
  Type,
  Pen,
  Code2,
  Users,
  CheckCircle2,
  Sparkles,
  Maximize2,
  Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Collaborator = {
  name: string;
  role: string;
  color: string;
  path: { x: number[]; y: number[] };
  duration: number;
};

const COLLABORATORS: Collaborator[] = [
  { name: "Black Whole Agent", role: "AI Core", color: "#38d9f5", path: { x: [20, 48, 34, 20], y: [24, 44, 70, 24] }, duration: 9 },
  { name: "Aria (Founder)", role: "Reviewer", color: "#c4b5fd", path: { x: [68, 52, 78, 68], y: [32, 64, 48, 32] }, duration: 11 },
  { name: "Ken (Lead Dev)", role: "Editor", color: "#34d399", path: { x: [38, 62, 50, 38], y: [74, 52, 76, 74] }, duration: 13 },
];

const WIREFRAME_BLOCKS = [
  { id: "nav", label: "Navigation & Auth", x: "8%", y: "14%", w: "84%", h: "12%", type: "layout" },
  { id: "hero", label: "Hero: Gravitational Lens + CTA", x: "8%", y: "30%", w: "52%", h: "38%", type: "feature" },
  { id: "prompt", label: "Agent Activity Stream", x: "64%", y: "30%", w: "28%", h: "38%", type: "interactive" },
  { id: "bento", label: "Bento Feature Grid & Live Checks", x: "8%", y: "72%", w: "84%", h: "20%", type: "grid" },
];

const CODE_SNIPPET = `// blackwhole.online — Real Generated Output
export function LandingPage() {
  return (
    <div className="relative min-h-screen bg-[#050607] text-white">
      <GravityLens elevation={0.17} distance={27} />
      <HeroHeadline title="Describe it. Get a real website." />
      <PipelineOrbit stages={PIPELINE_STAGES} />
    </div>
  );
}`;

export function LiveWhiteboard() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [activeTab, setActiveTab] = useState<"canvas" | "code">("canvas");
  const [activeTool, setActiveTool] = useState(1);

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotX = useSpring(useTransform(my, [-0.5, 0.5], [6, -6]), { stiffness: 140, damping: 18 });
  const rotY = useSpring(useTransform(mx, [-0.5, 0.5], [-8, 8]), { stiffness: 140, damping: 18 });

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    if (reduce) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    mx.set((e.clientX - rect.left) / rect.width - 0.5);
    my.set((e.clientY - rect.top) / rect.height - 0.5);
  }

  function handleLeave() {
    mx.set(0);
    my.set(0);
  }

  return (
    <div
      ref={wrapRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{ perspective: 1400, width: "100%" }}
      className="mx-auto max-w-5xl"
    >
      <motion.div
        style={{
          rotateX: reduce ? 0 : rotX,
          rotateY: reduce ? 0 : rotY,
          transformStyle: "preserve-3d",
        }}
        className={cn(
          "relative overflow-hidden rounded-3xl border border-white/20 dark:border-white/10",
          "bg-card/90 backdrop-blur-2xl shadow-[0_32px_90px_-24px_rgba(0,0,0,0.65),0_0_40px_rgba(56,217,245,0.08)]",
          "transition-all duration-300",
        )}
      >
        {/* Top 1px specular highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-30 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"
        />

        {/* Window Chrome / Title Bar */}
        <div className="flex items-center justify-between border-b border-border/70 bg-muted/70 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2.5">
            {/* macOS traffic dots with specular sheen */}
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-[#ff5f57] shadow-[0_0_8px_rgba(255,95,87,0.5)] border border-black/10" />
              <span className="h-3 w-3 rounded-full bg-[#febc2e] shadow-[0_0_8px_rgba(254,188,46,0.5)] border border-black/10" />
              <span className="h-3 w-3 rounded-full bg-[#28c840] shadow-[0_0_8px_rgba(40,200,64,0.5)] border border-black/10" />
            </div>
            <span className="ml-3 hidden font-mono text-xs font-semibold text-muted-foreground sm:inline-block">
              blackwhole-workspace — real-time canvas
            </span>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="flex items-center gap-1 rounded-full border border-border/70 bg-background/50 p-1 backdrop-blur-lg">
            <button
              type="button"
              onClick={() => setActiveTab("canvas")}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all",
                activeTab === "canvas"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Layers size={13} />
              Visual Architecture
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("code")}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all",
                activeTab === "code"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Code2 size={13} />
              Generated Code
            </button>
          </div>

          {/* Live presence indicator */}
          <div className="flex items-center gap-2.5">
            <div className="flex -space-x-2">
              {COLLABORATORS.map((c) => (
                <div
                  key={c.name}
                  title={`${c.name} (${c.role})`}
                  style={{ backgroundColor: c.color }}
                  className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-background text-[10px] font-bold text-black shadow-sm"
                >
                  {c.name.charAt(0)}
                </div>
              ))}
            </div>
            <span className="hidden items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400 border border-emerald-500/25 sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live Sync
            </span>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex items-center justify-between border-b border-border/60 bg-muted/40 px-4 py-2 text-xs">
          <div className="flex items-center gap-1">
            {[MousePointer2, Pen, Square, Circle, Type].map((Icon, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveTool(idx)}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-lg transition-colors",
                  activeTool === idx
                    ? "bg-primary/20 text-primary border border-primary/30"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon size={14} />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1 text-emerald-400">
              <CheckCircle2 size={13} /> 0 compile errors
            </span>
            <span className="hidden sm:inline">FPS: 60 (Hardware accelerated)</span>
          </div>
        </div>

        {/* Main Canvas Area */}
        <div className="relative min-h-[360px] sm:min-h-[420px] overflow-hidden bg-background/60 p-4 sm:p-6">
          {/* Subtle grid pattern */}
          <div
            className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(color-mix(in_oklab,var(--primary)_20%,transparent)_1px,transparent_1px)] [background-size:24px_24px]"
            aria-hidden="true"
          />

          {activeTab === "canvas" ? (
            <div className="relative h-[340px] sm:h-[380px] w-full">
              {/* Connector SVG path that draws itself */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                <motion.path
                  d="M 34 35 C 50 20, 60 50, 75 35"
                  fill="none"
                  stroke="#38d9f5"
                  strokeWidth="0.8"
                  strokeLinecap="round"
                  strokeDasharray="2 2"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 0.8 }}
                  transition={{ duration: 2, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }}
                  vectorEffect="non-scaling-stroke"
                />
              </svg>

              {/* Wireframe components laid out by the AI agent */}
              {WIREFRAME_BLOCKS.map((b, i) => (
                <motion.div
                  key={b.id}
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ delay: i * 0.12, duration: 0.5 }}
                  style={{
                    position: "absolute",
                    left: b.x,
                    top: b.y,
                    width: b.w,
                    height: b.h,
                    transform: "translateZ(20px)",
                  }}
                  className={cn(
                    "flex items-center justify-between rounded-xl border p-3 backdrop-blur-sm transition-all hover:border-primary/60",
                    b.type === "feature"
                      ? "border-primary/40 bg-primary/10 shadow-[0_0_24px_rgba(56,217,245,0.12)]"
                      : "border-border/80 bg-card/70 hover:bg-card/90",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/15 text-[10px] font-bold text-primary">
                      {i + 1}
                    </span>
                    <span className="font-display text-xs font-semibold sm:text-sm">{b.label}</span>
                  </div>
                  <span className="rounded-full bg-foreground/10 px-2 py-0.5 font-mono text-[10px] text-muted-foreground uppercase">
                    {b.type}
                  </span>
                </motion.div>
              ))}

              {/* Live collaborator cursors drifting across the canvas */}
              {COLLABORATORS.map((c) => (
                <motion.div
                  key={c.name}
                  aria-hidden
                  animate={{
                    left: c.path.x.map((v) => `${v}%`),
                    top: c.path.y.map((v) => `${v}%`),
                  }}
                  transition={{
                    duration: c.duration,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  style={{
                    position: "absolute",
                    zIndex: 20,
                    transform: "translateZ(50px)",
                    pointerEvents: "none",
                  }}
                >
                  <MousePointer2
                    size={18}
                    style={{
                      color: c.color,
                      fill: c.color,
                      filter: "drop-shadow(0 2px 8px rgba(0,0,0,0.5))",
                    }}
                  />
                  <span
                    style={{ backgroundColor: c.color }}
                    className="ml-2.5 mt-0.5 inline-block rounded-md px-2 py-0.5 text-[10px] font-bold text-black shadow-lg whitespace-nowrap"
                  >
                    {c.name}
                  </span>
                </motion.div>
              ))}
            </div>
          ) : (
            <div className="relative rounded-2xl border border-border/80 bg-black/60 p-5 font-mono text-xs leading-relaxed text-emerald-300">
              <div className="mb-3 flex items-center justify-between text-muted-foreground border-b border-white/10 pb-2">
                <span>src/routes/index.tsx</span>
                <span className="text-[11px] text-primary">TypeScript 5.8 · Ready</span>
              </div>
              <pre className="overflow-x-auto text-emerald-400 font-mono text-[12px] leading-6">
                <code>{CODE_SNIPPET}</code>
              </pre>
              <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                Live compilation passes all Tailwind CSS 4 & React 19 safety checks
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export default LiveWhiteboard;
