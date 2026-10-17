import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Terminal } from "lucide-react";

// Skiper/Animmaster-style floating cards that fill out the hero: a live build
// log that types itself and a mini published-site preview. They drift on a
// slow float loop and parallax away as the page scrolls.
const LOG_LINES = [
  '$ blackwhole build --brief "artisan café"',
  "→ analysing brief · audience: local",
  "→ plan approved · 4 pages",
  "→ writing index.html  ✓",
  "→ writing menu.html  ✓",
  "→ verifying links · 0 broken",
  "→ published → blackwhole.live",
];

export function BuildLogFloater() {
  const reduce = useReducedMotion();
  const [n, setN] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const id = window.setInterval(() => setN((v) => (v + 1) % (LOG_LINES.length + 3)), 850);
    return () => window.clearInterval(id);
  }, [reduce]);

  return (
    <motion.div
      animate={reduce ? undefined : { y: [0, -12, 0] }}
      transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
      className="w-72 rounded-2xl border border-white/15 bg-card/80 p-4 shadow-2xl backdrop-blur-xl sm:w-80"
    >
      <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
        <Terminal className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          build log
        </span>
        <span className="ml-auto flex items-center gap-1.5 text-[10px] font-semibold text-primary">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute h-full w-full animate-ping rounded-full bg-primary opacity-60" />
            <span className="relative h-1.5 w-1.5 rounded-full bg-primary" />
          </span>
          live
        </span>
      </div>
      <div className="mt-3 flex min-h-[132px] flex-col gap-1.5 font-mono text-[10.5px] leading-4">
        {LOG_LINES.slice(0, Math.min(n, LOG_LINES.length)).map((l, idx) => (
          <motion.p
            key={l + idx}
            initial={reduce ? false : { opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            className={idx === 0 ? "text-primary" : "text-muted-foreground"}
          >
            {l}
          </motion.p>
        ))}
        {n < LOG_LINES.length && (
          <span className="inline-block h-3 w-1.5 animate-pulse bg-primary align-middle" />
        )}
      </div>
    </motion.div>
  );
}

export function SitePreviewFloater() {
  const reduce = useReducedMotion();
  return (
    <motion.div
      animate={reduce ? undefined : { y: [0, 10, 0] }}
      transition={{ duration: 8.5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
      className="w-64 overflow-hidden rounded-2xl border border-white/15 bg-card/80 shadow-2xl backdrop-blur-xl sm:w-80"
    >
      <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2">
        <span className="h-2 w-2 rounded-full bg-red-400/70" />
        <span className="h-2 w-2 rounded-full bg-yellow-400/70" />
        <span className="h-2 w-2 rounded-full bg-green-400/70" />
        <span className="ml-2 truncate rounded-full bg-white/10 px-2.5 py-0.5 text-[9px] text-muted-foreground">
          blackwhole.live/p/ember-cafe
        </span>
      </div>
      <div className="p-3">
        <div className="h-16 rounded-xl bg-gradient-to-br from-[color-mix(in_oklab,var(--primary)_60%,#1a1a2e)] via-[color-mix(in_oklab,var(--primary)_30%,#16213e)] to-[#0f3460]" />
        <div className="mt-3 space-y-2">
          <div className="h-2 w-3/4 rounded-full bg-foreground/25" />
          <div className="h-2 w-1/2 rounded-full bg-foreground/15" />
          <div className="flex gap-2 pt-1">
            <div className="h-6 flex-1 rounded-lg bg-primary/30" />
            <div className="h-6 w-12 rounded-lg bg-foreground/10" />
          </div>
        </div>
        <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1.5">
          <Check className="h-3 w-3 text-primary" aria-hidden="true" />
          <span className="text-[10px] font-semibold text-primary">Published · SSL live</span>
        </div>
      </div>
    </motion.div>
  );
}
