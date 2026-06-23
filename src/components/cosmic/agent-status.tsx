import { motion, AnimatePresence } from "framer-motion";
import { Check, FileCode2, Loader2 } from "lucide-react";

const STATUS_LABEL: Record<string, string> = {
  thinking: "Thinking",
  planning: "Planning the build",
  working: "Building your site",
};

export function AgentStatus({ phase }: { phase: "thinking" | "planning" | "working" }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/50 bg-card/60 px-4 py-3">
      <div className="relative grid h-8 w-8 place-items-center">
        <motion.span
          className="absolute inset-0 rounded-full bg-gradient-cosmic opacity-30 blur"
          animate={{ scale: [1, 1.3, 1], opacity: [0.2, 0.5, 0.2] }}
          transition={{ duration: 1.6, repeat: Infinity }}
        />
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
      </div>
      <div className="flex items-center gap-1">
        <span className="font-medium">{STATUS_LABEL[phase]}</span>
        <ThinkingDots />
      </div>
    </div>
  );
}

function ThinkingDots() {
  return (
    <span className="inline-flex gap-0.5">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="text-primary"
          animate={{ opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 1.2, delay: i * 0.2, repeat: Infinity }}
        >
          .
        </motion.span>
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
        <span className="h-2.5 w-2.5 rounded-full bg-destructive/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-[oklch(0.8_0.16_85)]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[oklch(0.7_0.17_150)]" />
        <span className="ml-2 text-muted-foreground">cosmic-agent — building</span>
      </div>
      <div className="max-h-56 space-y-1 overflow-y-auto p-3 cosmic-scroll">
        <AnimatePresence>
          {files.slice(0, activeIndex + 1).map((file, i) => {
            const done = i < activeIndex;
            return (
              <motion.div
                key={file + i}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex items-center gap-2"
              >
                {done ? (
                  <Check className="h-3.5 w-3.5 text-[oklch(0.7_0.17_150)]" />
                ) : (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                )}
                <span className={done ? "text-muted-foreground" : "text-foreground"}>
                  {done ? "Created" : "Creating"}
                </span>
                <span className="flex items-center gap-1 text-accent">
                  <FileCode2 className="h-3 w-3" />
                  {file}
                </span>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
