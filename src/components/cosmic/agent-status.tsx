import { motion, AnimatePresence, useMotionValue, useSpring } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import {
  Brain, Cpu, Hammer, Check, FileCode2, Loader2,
  Globe, Terminal, Search, Camera, Rocket, Zap,
  ChevronRight, Wifi, Eye, Code2, Sparkles,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type AgentPhase = "thinking" | "planning" | "working";

// ─── Shared micro-components ─────────────────────────────────────────────────

function ThinkingDots({ color = "#a78bfa" }: { color?: string }) {
  return (
    <span className="inline-flex items-end gap-[2px] mb-[1px]">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="block w-[3px] h-[3px] rounded-full"
          style={{ backgroundColor: color }}
          animate={{ scale: [0.4, 1.4, 0.4], opacity: [0.3, 1, 0.3] }}
          transition={{ duration: 0.9, delay: i * 0.16, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </span>
  );
}

function PulsingOrb({ color, size = 8, delay = 0 }: { color: string; size?: number; delay?: number }) {
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{ backgroundColor: color, opacity: 0.3 }}
        animate={{ scale: [1, 2.4, 1], opacity: [0.3, 0, 0.3] }}
        transition={{ duration: 2, delay, repeat: Infinity, ease: "easeOut" }}
      />
      <div className="absolute inset-0 rounded-full" style={{ backgroundColor: color }} />
    </div>
  );
}

function WaveBars({ color, bars = 5 }: { color: string; bars?: number }) {
  return (
    <div className="flex items-end gap-[2.5px]" style={{ height: 20 }}>
      {Array.from({ length: bars }).map((_, i) => (
        <motion.div
          key={i}
          className="w-[3px] rounded-full"
          style={{ background: color }}
          animate={{
            height: ["3px", `${10 + Math.sin(i * 1.1) * 8 + 4}px`, "3px"],
          }}
          transition={{
            duration: 0.85,
            delay: i * 0.1,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

// ─── Streaming thought line ────────────────────────────────────────────────────

const THOUGHTS: Record<AgentPhase, string[]> = {
  thinking: [
    "Parsing semantic intent of your prompt…",
    "Identifying target audience and use case…",
    "Selecting optimal colour palette & typography…",
    "Mapping user journey and navigation flow…",
    "Determining required sections and components…",
    "Evaluating design patterns for this domain…",
    "Considering mobile-first layout strategy…",
    "Assessing accessibility requirements…",
  ],
  planning: [
    "Outlining file structure and component tree…",
    "Designing responsive grid breakpoints…",
    "Planning interactive states and animations…",
    "Specifying data models and props…",
    "Wiring up event handlers and side effects…",
    "Finalising the complete build manifest…",
    "Selecting libraries and utilities…",
    "Defining colour tokens and design system…",
  ],
  working: [
    "Synthesising markup from design blueprint…",
    "Crafting Tailwind utility classes…",
    "Injecting micro-animations and transitions…",
    "Optimising images and asset loading…",
    "Polishing hover states and focus rings…",
    "Validating responsive behaviour…",
    "Compressing final output…",
    "Running quality pass…",
  ],
};

function ThoughtStream({ phase }: { phase: AgentPhase }) {
  const [i, setI] = useState(0);
  const list = THOUGHTS[phase];
  useEffect(() => {
    setI(0);
    const id = setInterval(() => setI((p) => (p + 1) % list.length), 1600);
    return () => clearInterval(id);
  }, [phase, list.length]);
  return (
    <div className="h-[14px] overflow-hidden">
      <AnimatePresence mode="wait">
        <motion.p
          key={phase + i}
          initial={{ opacity: 0, y: 7 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -7 }}
          transition={{ duration: 0.25 }}
          className="font-mono text-[10px] text-white/40 truncate"
        >
          <span className="text-violet-400/70">›</span> {list[i]}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

// ─── Live activity feed ────────────────────────────────────────────────────────

type ActivityItem = {
  id: string;
  icon: React.ElementType;
  color: string;
  label: string;
  detail?: string;
  done?: boolean;
};

const ACTIVITY_SEQUENCES: Record<AgentPhase, ActivityItem[]> = {
  thinking: [
    { id: "a1", icon: Brain, color: "#a78bfa", label: "Parsing prompt", detail: "Semantic analysis running…" },
    { id: "a2", icon: Search, color: "#60a5fa", label: "Searching patterns", detail: "Scanning design database…" },
    { id: "a3", icon: Globe, color: "#34d399", label: "Fetching references", detail: "Loading domain context…" },
    { id: "a4", icon: Sparkles, color: "#f472b6", label: "Synthesising", detail: "Merging insights…" },
  ],
  planning: [
    { id: "b1", icon: Cpu, color: "#34d399", label: "Architecture design", detail: "Component hierarchy", done: true },
    { id: "b2", icon: FileCode2, color: "#60a5fa", label: "File manifest", detail: "Generating build plan…" },
    { id: "b3", icon: Code2, color: "#a78bfa", label: "Style tokens", detail: "Colour & typography system…" },
    { id: "b4", icon: Zap, color: "#fb923c", label: "Interaction map", detail: "Events & transitions…" },
  ],
  working: [
    { id: "c1", icon: Terminal, color: "#34d399", label: "Writing markup", detail: "index.html", done: true },
    { id: "c2", icon: Code2, color: "#60a5fa", label: "Styling", detail: "tailwind classes…" },
    { id: "c3", icon: Sparkles, color: "#a78bfa", label: "Animations", detail: "framer-motion…" },
    { id: "c4", icon: Camera, color: "#f472b6", label: "Rendering preview", detail: "Capturing screenshot…" },
    { id: "c5", icon: Rocket, color: "#fb923c", label: "Finalising", detail: "Packaging output…" },
  ],
};

function ActivityFeed({ phase }: { phase: AgentPhase }) {
  const items = ACTIVITY_SEQUENCES[phase];
  const [revealed, setRevealed] = useState(1);
  useEffect(() => {
    setRevealed(1);
    const id = setInterval(() => setRevealed((p) => Math.min(p + 1, items.length)), 1200);
    return () => clearInterval(id);
  }, [phase, items.length]);

  return (
    <div className="space-y-1.5">
      <AnimatePresence>
        {items.slice(0, revealed).map((item, idx) => {
          const Icon = item.icon;
          const isActive = idx === revealed - 1;
          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, x: -16, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 380, damping: 28 }}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2"
              style={{
                background: isActive
                  ? `${item.color}12`
                  : "rgba(255,255,255,0.03)",
                border: isActive
                  ? `1px solid ${item.color}30`
                  : "1px solid rgba(255,255,255,0.06)",
              }}
            >
              <div
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                style={{ background: `${item.color}22` }}
              >
                {isActive ? (
                  <motion.div
                    animate={{ rotate: item.icon === Terminal ? [0, 0] : [0, 10, -10, 0] }}
                    transition={{ duration: 2, repeat: Infinity }}
                  >
                    <Icon className="h-3.5 w-3.5" style={{ color: item.color }} />
                  </motion.div>
                ) : (
                  <Check className="h-3.5 w-3.5" style={{ color: item.color }} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-white/80">{item.label}</span>
                  {isActive && <ThinkingDots color={item.color} />}
                </div>
                {item.detail && (
                  <p className="font-mono text-[10px] text-white/30 truncate">{item.detail}</p>
                )}
              </div>
              {!isActive && (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 500, damping: 25 }}
                >
                  <Check className="h-3.5 w-3.5" style={{ color: item.color }} />
                </motion.div>
              )}
              {isActive && (
                <WaveBars color={item.color} bars={4} />
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

// ─── Neural pulse background ───────────────────────────────────────────────────

function NeuralPulse({ color }: { color: string }) {
  return (
    <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="absolute inset-0 rounded-2xl"
          style={{ border: `1px solid ${color}`, opacity: 0 }}
          animate={{ scale: [1, 1.04 + i * 0.02], opacity: [0.3, 0] }}
          transition={{
            duration: 2,
            delay: i * 0.6,
            repeat: Infinity,
            ease: "easeOut",
          }}
        />
      ))}
    </div>
  );
}

// ─── Phase config ─────────────────────────────────────────────────────────────

const PHASE_CONFIG = {
  thinking: {
    label: "Thinking",
    sublabel: "Neural analysis",
    icon: Brain,
    color: "#a78bfa",
    glow: "rgba(167,139,250,0.15)",
    gradient: "linear-gradient(135deg, #7c3aed, #a78bfa)",
    statusColor: "#a78bfa",
  },
  planning: {
    label: "Planning",
    sublabel: "Architecture design",
    icon: Cpu,
    color: "#34d399",
    glow: "rgba(52,211,153,0.12)",
    gradient: "linear-gradient(135deg, #059669, #34d399)",
    statusColor: "#34d399",
  },
  working: {
    label: "Building",
    sublabel: "Writing code & assets",
    icon: Hammer,
    color: "#60a5fa",
    glow: "rgba(96,165,250,0.12)",
    gradient: "linear-gradient(135deg, #2563eb, #60a5fa)",
    statusColor: "#60a5fa",
  },
};

// ─── AgentStatus ──────────────────────────────────────────────────────────────

export function AgentStatus({ phase }: { phase: "thinking" | "planning" | "working" }) {
  const cfg = PHASE_CONFIG[phase];
  const Icon = cfg.icon;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={phase}
        initial={{ opacity: 0, y: 12, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -12, scale: 0.96 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full overflow-hidden rounded-2xl"
        style={{
          background: "rgba(10,10,20,0.85)",
          border: `1px solid ${cfg.color}28`,
          boxShadow: `0 0 40px -8px ${cfg.glow}, 0 4px 24px rgba(0,0,0,0.4)`,
          backdropFilter: "blur(20px)",
        }}
      >
        <NeuralPulse color={cfg.color} />

        {/* Header bar */}
        <div
          className="flex items-center justify-between px-4 py-3 border-b"
          style={{ borderColor: `${cfg.color}18` }}
        >
          <div className="flex items-center gap-3">
            {/* Animated icon */}
            <div className="relative">
              <motion.div
                className="absolute inset-0 rounded-xl"
                style={{ background: cfg.gradient, opacity: 0.2 }}
                animate={{ scale: [1, 1.6, 1], opacity: [0.2, 0, 0.2] }}
                transition={{ duration: 2, repeat: Infinity }}
              />
              <motion.div
                className="relative flex h-8 w-8 items-center justify-center rounded-xl"
                style={{ background: cfg.gradient }}
                animate={phase === "thinking" ? { rotate: [0, 6, -6, 0] } : phase === "working" ? { scale: [1, 1.05, 1] } : {}}
                transition={{ duration: 2.5, repeat: Infinity }}
              >
                <Icon className="h-4 w-4 text-white" />
              </motion.div>
            </div>

            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-white">{cfg.label}</span>
                <ThinkingDots color={cfg.color} />
              </div>
              <p className="text-[10px] font-mono" style={{ color: `${cfg.color}99` }}>{cfg.sublabel}</p>
            </div>
          </div>

          {/* Right: status indicators */}
          <div className="flex items-center gap-3">
            <WaveBars color={cfg.color} bars={6} />
            <div className="flex items-center gap-1.5 rounded-full px-2.5 py-1" style={{ background: `${cfg.color}18` }}>
              <PulsingOrb color={cfg.color} size={6} />
              <span className="font-mono text-[10px]" style={{ color: cfg.color }}>LIVE</span>
            </div>
          </div>
        </div>

        {/* Thought stream */}
        <div
          className="px-4 py-2 border-b"
          style={{ borderColor: `${cfg.color}10` }}
        >
          <ThoughtStream phase={phase} />
        </div>

        {/* Activity feed */}
        <div className="p-3">
          <ActivityFeed phase={phase} />
        </div>

        {/* Bottom status bar */}
        <div
          className="flex items-center gap-2 px-4 py-2 border-t"
          style={{ borderColor: `${cfg.color}10`, background: `${cfg.color}08` }}
        >
          <Wifi className="h-3 w-3" style={{ color: `${cfg.color}80` }} />
          <span className="font-mono text-[10px] text-white/25">warp-agent</span>
          <ChevronRight className="h-3 w-3 text-white/15" />
          <span className="font-mono text-[10px]" style={{ color: `${cfg.color}70` }}>{cfg.sublabel.toLowerCase()}</span>
          <motion.span
            className="ml-auto font-mono text-[10px]"
            style={{ color: `${cfg.color}60` }}
            animate={{ opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.2, repeat: Infinity }}
          >
            ▋
          </motion.span>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

// ─── WorkingFiles (terminal-style) ────────────────────────────────────────────

export function WorkingFiles({ files, activeIndex }: { files: string[]; activeIndex: number }) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 999999, behavior: "smooth" });
  }, [activeIndex]);

  const progress = files.length > 0 ? Math.min(((activeIndex) / files.length) * 100, 97) : 0;

  return (
    <div
      className="w-full overflow-hidden rounded-2xl"
      style={{
        background: "rgba(8,8,18,0.95)",
        border: "1px solid rgba(96,165,250,0.2)",
        boxShadow: "0 0 40px -8px rgba(96,165,250,0.12), 0 4px 24px rgba(0,0,0,0.5)",
      }}
    >
      {/* Terminal header */}
      <div className="flex items-center gap-2 border-b border-white/8 px-4 py-2.5">
        <div className="flex gap-1.5">
          {[["#FF5F57", 2], ["#FEBC2E", 0.6], ["#28C840", 1.4]].map(([c, delay], i) => (
            <motion.div
              key={i}
              className="h-3 w-3 rounded-full"
              style={{ background: c as string }}
              animate={{ opacity: [1, 0.5, 1] }}
              transition={{ duration: 2, delay: delay as number, repeat: Infinity }}
            />
          ))}
        </div>
        <div className="flex-1 flex items-center justify-center gap-1.5">
          <Terminal className="h-3 w-3 text-white/30" />
          <span className="font-mono text-[11px] text-white/30">warp-builder</span>
          <motion.span
            className="font-mono text-[11px] text-blue-400"
            animate={{ opacity: [0, 1, 0] }}
            transition={{ duration: 1, repeat: Infinity }}
          >▋</motion.span>
        </div>
        <div className="flex items-center gap-1.5">
          <PulsingOrb color="#60a5fa" size={5} />
          <span className="font-mono text-[10px] text-blue-400/60">building</span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="relative h-[2px] bg-white/5">
        <motion.div
          className="h-full rounded-full"
          style={{
            background: "linear-gradient(90deg, #2563eb, #60a5fa, #a78bfa)",
            boxShadow: "0 0 8px rgba(96,165,250,0.6)",
          }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      </div>

      {/* File list */}
      <div ref={scrollRef} className="max-h-52 overflow-y-auto p-3 space-y-1 cosmic-scroll">
        <AnimatePresence>
          {files.slice(0, activeIndex + 1).map((file, i) => {
            const done = i < activeIndex;
            const ext = file.split(".").pop() ?? "";
            const fileColor = ext === "html" ? "#fb923c" : ext === "css" ? "#60a5fa" : ext === "js" || ext === "ts" ? "#facc15" : "#34d399";
            return (
              <motion.div
                key={file + i}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5"
                style={{
                  background: !done ? "rgba(96,165,250,0.08)" : "transparent",
                  border: !done ? "1px solid rgba(96,165,250,0.15)" : "1px solid transparent",
                }}
              >
                {done ? (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 500, damping: 22 }}
                  >
                    <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  </motion.div>
                ) : (
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 0.9, repeat: Infinity, ease: "linear" }}
                    className="shrink-0"
                  >
                    <Loader2 className="h-3.5 w-3.5 text-blue-400" />
                  </motion.div>
                )}
                <span className="font-mono text-[10px] text-white/30 shrink-0">
                  {done ? "✓" : "›"} {done ? "created" : "writing "}
                </span>
                <motion.span
                  className="flex items-center gap-1 font-mono text-[11px] truncate"
                  style={{ color: done ? `${fileColor}80` : fileColor }}
                  animate={!done ? { opacity: [0.7, 1, 0.7] } : {}}
                  transition={{ duration: 0.8, repeat: Infinity }}
                >
                  <FileCode2 className="h-3 w-3 shrink-0" />
                  {file}
                </motion.span>
                {!done && (
                  <WaveBars color="#60a5fa" bars={3} />
                )}
                {done && (
                  <span className="ml-auto shrink-0 font-mono text-[9px] text-emerald-400/50">done</span>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Stats bar */}
      <div
        className="flex items-center justify-between border-t border-white/6 px-4 py-2"
        style={{ background: "rgba(96,165,250,0.04)" }}
      >
        <div className="flex items-center gap-3">
          <span className="font-mono text-[10px] text-white/25">
            <Eye className="inline h-3 w-3 mr-1" />{Math.min(activeIndex, files.length)} / {files.length} files
          </span>
          <span className="font-mono text-[10px] text-blue-400/50">{Math.round(progress)}%</span>
        </div>
        <motion.span
          className="font-mono text-[10px] text-blue-400/40"
          animate={{ opacity: [0.3, 0.8, 0.3] }}
          transition={{ duration: 1.4, repeat: Infinity }}
        >
          rendering…
        </motion.span>
      </div>
    </div>
  );
}
