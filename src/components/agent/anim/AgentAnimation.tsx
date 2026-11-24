/**
 * AgentAnimation — the execution presentation layer for the Normal Agent.
 *
 * Implements the reference recording: a morphing emerald glyph (not a border
 * spinner), ambient working words that are overwritten character by character
 * behind a block cursor, and a live session counter. Every element is driven by
 * real run state; nothing here invents progress, and the ambient clock never
 * restarts when an individual row changes.
 */
import { useEffect, useRef, useState } from "react";

const EMERALD = "#10b981";

/** Geometric phases from the spec: dot, four-petal, asterisk, six-point star. */
const PHASES = [
  // 0 — dot
  "M12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3",
  // 1 — four-petal (✢)
  "M12 3.2c1.4 3 2.6 4.2 5.6 5.6-3 1.4-4.2 2.6-5.6 5.6-1.4-3-2.6-4.2-5.6-5.6 3-1.4 4.2-2.6 5.6-5.6M12 15.6c1.4 3 2.6 4.2 5.6 5.6-3 1.4-4.2 2.6-5.6 5.6-1.4-3-2.6-4.2-5.6-5.6 3-1.4 4.2-2.6 5.6-5.6",
  // 2 — asterisk (✳)
  "M12 2.6l1.5 6.1 4.4-4.4-3 5.6 6.1 1.5-6.1 1.5 3 5.6-4.4-4.4-1.5 6.1-1.5-6.1-4.4 4.4 3-5.6L2.9 11.4l6.1-1.5-3-5.6 4.4 4.4z",
  // 3 — six-point star (✶)
  "M12 1.8l1.9 6.1 6.2-.9-4.6 4.2 4.6 4.2-6.2-.9L12 22.2l-1.9-6.7-6.2.9 4.6-4.2-4.6-4.2 6.2.9z",
] as const;

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Morphing emerald glyph. 125 ms per phase, breathing scale 0.3–1.05 over an
 * ~1 s cycle, 22 px fixed slot so the text beside it never shifts.
 */
export function MorphSpinner({
  active = true,
  size = 18,
  className = "",
}: {
  active?: boolean;
  size?: number;
  className?: string;
}) {
  const [phase, setPhase] = useState(0);
  const [breath, setBreath] = useState(1);

  useEffect(() => {
    if (!active || prefersReducedMotion()) return;
    const phaseTimer = window.setInterval(() => setPhase((p) => (p + 1) % PHASES.length), 125);
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      // One breathing cycle ≈ 1000 ms: 0.3 → 1.05 → 0.3, never fully gone.
      const p = ((t - start) % 1000) / 1000;
      setBreath(0.3 + (1.05 - 0.3) * (0.5 - 0.5 * Math.cos(p * Math.PI * 2)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      window.clearInterval(phaseTimer);
      cancelAnimationFrame(raf);
    };
  }, [active]);

  const scale = active && !prefersReducedMotion() ? breath : 0.85;
  const opacity = active ? 0.7 + 0.3 * Math.min(1, scale) : 0.5;

  return (
    <span
      className={`inline-grid shrink-0 place-items-center ${className}`}
      style={{ width: 22, height: 22 }}
      aria-hidden="true"
      data-testid="morph-spinner"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        style={{
          transform: `scale(${scale})`,
          opacity,
          transition: "transform 90ms linear, opacity 90ms linear",
        }}
      >
        <path d={PHASES[phase]} fill={EMERALD} fillRule="evenodd" />
      </svg>
    </span>
  );
}

/** Ambient status words from the recording. They describe no specific tool. */
export const WORKING_WORDS = [
  "Elucidating",
  "Philosophizing",
  "Finagling",
  "Germinating",
  "Ideating",
  "Enchanting",
  "Herding",
  "Effecting",
  "Forming",
  "Combobulating",
  "Crafting",
  "Actioning",
  "Churning",
  "Cerebrating",
] as const;

/**
 * Character-overwriting transition: the next word's prefix replaces the old
 * word in place, a block cursor marks the seam, and the untouched suffix stays
 * visible. 760 ms per swap, 2.4–3.6 s hold. No fade, no delete-all, no
 * typewriter erase.
 */
/**
 * One frame of the character-overwrite transition: the next word's prefix
 * replaces the previous word in place, and the untouched remainder of the old
 * word stays visible until the walk finishes. Pure, so it can be asserted.
 */
export function overwriteFrame(next: string, prev: string, progress: number) {
  const clamped = Math.max(0, Math.min(1, progress));
  const n = Math.round(clamped * next.length);
  return { head: next.slice(0, n), tail: prev.slice(n) };
}

export function WorkingWord({
  words = WORKING_WORDS,
  active = true,
  className = "",
}: {
  words?: readonly string[];
  active?: boolean;
  className?: string;
}) {
  const [from, setFrom] = useState<string>(words[0]);
  const [to, setTo] = useState<string>(words[0]);
  const [progress, setProgress] = useState(1);
  const indexRef = useRef(0);

  useEffect(() => {
    if (!active || prefersReducedMotion()) return;
    let holdTimer = 0;
    let raf = 0;
    let swapStart = 0;

    const scheduleNext = () => {
      const hold = 2400 + Math.random() * 1200;
      holdTimer = window.setTimeout(() => {
        indexRef.current = (indexRef.current + 1) % words.length;
        const next = words[indexRef.current];
        setTo(next);
        setProgress(0);
        swapStart = performance.now();
        const step = (t: number) => {
          const p = Math.min(1, (t - swapStart) / 760);
          setProgress(p);
          if (p < 1) raf = requestAnimationFrame(step);
          else {
            setFrom(next);
            scheduleNext();
          }
        };
        raf = requestAnimationFrame(step);
      }, hold);
    };

    scheduleNext();
    return () => {
      window.clearTimeout(holdTimer);
      cancelAnimationFrame(raf);
    };
  }, [active, words]);

  const overwrite = prefersReducedMotion() ? 1 : progress;
  const { head, tail } = overwriteFrame(to ?? from, from ?? to ?? from, overwrite);

  return (
    <span
      className={`inline-flex items-baseline gap-0.5 font-medium ${className}`}
      aria-hidden="true"
      data-testid="working-word"
    >
      <span>{head}</span>
      {overwrite < 1 && (
        <span
          className="inline-block align-baseline"
          style={{
            width: "0.5em",
            height: "1em",
            background: "currentColor",
            transform: "translateY(0.12em)",
            animation: "bw-cursor-blink 1s steps(1, end) infinite",
          }}
        />
      )}
      <span>{tail}</span>
    </span>
  );
}

/** mm:ss for the run timer — whole seconds only, so it never re-renders fast. */
function elapsedLabel(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

/**
 * "● Working 2m 02s · 6 tool calls · 6 progress stages…" with the morph glyph
 * and the ambient word underneath. Counts come from real normalized state.
 */
export function WorkingSessionLine({
  startedAt,
  toolCalls = 0,
  progressStages = 0,
  active = true,
  className = "",
}: {
  startedAt?: number;
  toolCalls?: number;
  progressStages?: number;
  active?: boolean;
  className?: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  const seconds = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
  const parts = [`Working ${elapsedLabel(seconds)}`];
  if (toolCalls > 0) parts.push(`${toolCalls} tool call${toolCalls === 1 ? "" : "s"}`);
  if (progressStages > 0)
    parts.push(`${progressStages} progress stage${progressStages === 1 ? "" : "s"}`);

  return (
    <div
      data-testid="working-session"
      className={`flex flex-col gap-0.5 ${className}`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-foreground">
        <MorphSpinner active={active} />
        <span className="truncate">{parts.join(" · ")}…</span>
      </div>
      <div className="pl-[27px] text-[12px] text-muted-foreground">
        <WorkingWord active={active} />
      </div>
    </div>
  );
}
