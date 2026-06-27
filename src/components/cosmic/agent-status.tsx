import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import { Check, FileCode2, Loader2, Brain, Cpu, Hammer } from "lucide-react";

const PHASE_CONFIG = {
  thinking: {
    label: "Thinking",
    sublabel: "Analyzing your request",
    icon: Brain,
    color: "oklch(0.72 0.18 280)",
    glow: "oklch(0.65 0.2 295 / 0.6)",
    gradient: "linear-gradient(135deg, oklch(0.55 0.22 280), oklch(0.65 0.2 295))",
    stream: [
      "Parsing your prompt…",
      "Identifying key features…",
      "Considering layout & sections…",
      "Choosing a colour palette…",
      "Mapping the user journey…",
    ],
  },
  planning: {
    label: "Planning the build",
    sublabel: "Designing architecture",
    icon: Cpu,
    color: "oklch(0.72 0.18 200)",
    glow: "oklch(0.72 0.18 200 / 0.6)",
    gradient: "linear-gradient(135deg, oklch(0.60 0.2 220), oklch(0.72 0.18 200))",
    stream: [
      "Outlining the file structure…",
      "Defining components & styles…",
      "Planning responsive breakpoints…",
      "Wiring up interactions…",
      "Finalising the build plan…",
    ],
  },
  working: {
    label: "Building your site",
    sublabel: "Writing code & assets",
    icon: Hammer,
    color: "oklch(0.78 0.16 140)",
    glow: "oklch(0.78 0.16 140 / 0.5)",
    gradient: "linear-gradient(135deg, oklch(0.65 0.18 160), oklch(0.78 0.16 140))",
    stream: [
      "Generating markup…",
      "Crafting Tailwind styles…",
      "Adding animations…",
      "Optimising for mobile…",
      "Polishing the details…",
    ],
  },
};

function ThoughtStream({ phrases, color }: { phrases: string[]; color: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((p) => (p + 1) % phrases.length), 1800);
    return () => clearInterval(id);
  }, [phrases.length]);
  return (
    <div className="mt-1.5 h-4 overflow-hidden">
      <AnimatePresence mode="wait">
        <motion.p
          key={i}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.3 }}
          className="truncate font-mono text-[11px]"
          style={{ color }}
        >
          <span className="opacity-50">›</span> {phrases[i]}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}


export function AgentStatus({ phase }: { phase: "thinking" | "planning" | "working" }) {
  const cfg = PHASE_CONFIG[phase];
  const Icon = cfg.icon;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={phase}
        initial={{ opacity: 0, y: 6, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6, scale: 0.97 }}
        transition={{ duration: 0.3 }}
        className="flex items-center gap-3 rounded-xl border border-border/50 bg-card/70 px-4 py-3 backdrop-blur"
        style={{ boxShadow: `0 0 24px -4px ${cfg.glow}` }}
      >
        {/* Animated icon orb */}
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
          {/* Outer pulsing ring */}
          <motion.span
            className="absolute inset-0 rounded-full"
            style={{ background: cfg.gradient, opacity: 0.25 }}
            animate={{ scale: [1, 1.55, 1], opacity: [0.25, 0.05, 0.25] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          />
          {/* Middle ring */}
          <motion.span
            className="absolute inset-[3px] rounded-full"
            style={{ background: cfg.gradient, opacity: 0.35 }}
            animate={{ scale: [1, 1.3, 1], opacity: [0.35, 0.1, 0.35] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
          />
          {/* Icon */}
          <motion.div
            className="relative z-10 flex h-7 w-7 items-center justify-center rounded-full"
            style={{ background: cfg.gradient }}
            animate={{ rotate: phase === "thinking" ? [0, 8, -8, 0] : 0 }}
            transition={phase === "thinking" ? { duration: 2.5, repeat: Infinity } : undefined}
          >
            <Icon className="h-3.5 w-3.5 text-white" />
          </motion.div>
        </div>

        {/* Text */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-sm">{cfg.label}</span>
            <ThinkingDots color={cfg.color} />
          </div>
          <motion.p
            key={phase + "-sub"}
            initial={{ opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: 0 }}
            className="text-xs text-muted-foreground mt-0.5"
          >
            {cfg.sublabel}
          </motion.p>
          <ThoughtStream phrases={cfg.stream} color={cfg.color} />
        </div>


        {/* Wave bars */}
        <div className="flex items-end gap-[3px] h-6 shrink-0">
          {[0, 1, 2, 3, 4].map((i) => (
            <motion.span
              key={i}
              className="w-1 rounded-full"
              style={{ background: cfg.color }}
              animate={{ height: ["4px", `${8 + Math.sin(i * 1.2) * 8 + 8}px`, "4px"] }}
              transition={{
                duration: 0.9,
                delay: i * 0.12,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            />
          ))}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

function ThinkingDots({ color }: { color: string }) {
  return (
    <span className="inline-flex gap-[2px] items-end mb-[2px]">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="block w-1 h-1 rounded-full"
          style={{ backgroundColor: color }}
          animate={{ scale: [0.5, 1.3, 0.5], opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1, delay: i * 0.18, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </span>
  );
}

/** Animated terminal/file-tree that reveals files as the agent "creates" them. */
export function WorkingFiles({
  files,
  activeIndex,
}: {
  files: string[];
  activeIndex: number;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/50 bg-[oklch(0.1_0.006_286)] font-mono text-xs">
      <div className="flex items-center gap-1.5 border-b border-border/50 px-3 py-2">
        <motion.span
          className="h-2.5 w-2.5 rounded-full bg-destructive/70"
          animate={{ opacity: [1, 0.5, 1] }}
          transition={{ duration: 2, repeat: Infinity }}
        />
        <motion.span
          className="h-2.5 w-2.5 rounded-full bg-[oklch(0.8_0.16_85)]"
          animate={{ opacity: [1, 0.5, 1] }}
          transition={{ duration: 2, delay: 0.3, repeat: Infinity }}
        />
        <motion.span
          className="h-2.5 w-2.5 rounded-full bg-[oklch(0.7_0.17_150)]"
          animate={{ opacity: [1, 0.5, 1] }}
          transition={{ duration: 2, delay: 0.6, repeat: Infinity }}
        />
        <span className="ml-2 text-muted-foreground">cosmic-agent</span>
        <motion.span
          className="text-[oklch(0.7_0.17_150)]"
          animate={{ opacity: [0, 1, 0] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        >
          ▋
        </motion.span>
      </div>
      <div className="max-h-56 space-y-1 overflow-y-auto p-3 cosmic-scroll">
        <AnimatePresence>
          {files.slice(0, activeIndex + 1).map((file, i) => {
            const done = i < activeIndex;
            return (
              <motion.div
                key={file + i}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="flex items-center gap-2"
              >
                {done ? (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 400, damping: 20 }}
                  >
                    <Check className="h-3.5 w-3.5 text-[oklch(0.7_0.17_150)]" />
                  </motion.div>
                ) : (
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  >
                    <Loader2 className="h-3.5 w-3.5 text-primary" />
                  </motion.div>
                )}
                <span className={done ? "text-muted-foreground line-through opacity-60" : "text-foreground"}>
                  {done ? "created" : "creating"}
                </span>
                <motion.span
                  className="flex items-center gap-1"
                  style={{ color: done ? "oklch(0.7 0.17 150)" : "oklch(0.72 0.18 280)" }}
                  animate={!done ? { opacity: [0.7, 1, 0.7] } : {}}
                  transition={{ duration: 0.8, repeat: Infinity }}
                >
                  <FileCode2 className="h-3 w-3" />
                  {file}
                </motion.span>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
