/**
 * AgentMotion — the motion primitives the execution timeline is built from.
 *
 * Every value here comes from the specification: 220 ms expansion, 180 ms
 * collapse, 150 ms selection, 250 ms permission entrance, 180 ms exit, a
 * 1.5 s breathing pulse, 400–650 ms particle dissolution, 200–300 ms explicit
 * scroll. All of it degrades to instant under prefers-reduced-motion.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export const reducedMotion = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const PURPLE = "#a78bfa";

/**
 * Height animation via grid 0fr/1fr — no hard-coded max-height, so long tool
 * output never clips and the row measures itself.
 */
export function AgentCollapse({
  open,
  children,
  expandMs = 220,
  collapseMs = 180,
}: {
  open: boolean;
  children: React.ReactNode;
  expandMs?: number;
  collapseMs?: number;
}) {
  const still = reducedMotion();
  return (
    <div
      style={{
        display: "grid",
        gridTemplateRows: open ? "1fr" : "0fr",
        opacity: open ? 1 : 0,
        transition: still
          ? "none"
          : `grid-template-rows ${open ? expandMs : collapseMs}ms cubic-bezier(0.4, 0, 0.2, 1), opacity ${
              open ? expandMs : collapseMs
            }ms ease-out`,
      }}
    >
      <div style={{ overflow: "hidden", minHeight: 0 }}>{children}</div>
    </div>
  );
}

/** Chevron that rotates rather than swapping glyphs. */
export function ChevronRotate({
  open,
  size = 14,
  color = "var(--muted-foreground)",
}: {
  open: boolean;
  size?: number;
  color?: string;
}) {
  return (
    <span
      className="inline-grid shrink-0 place-items-center"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        transform: `rotate(${open ? 0 : -90}deg)`,
        transition: reducedMotion() ? "none" : "transform 200ms cubic-bezier(0.4, 0, 0.2, 1)",
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={2.2}
      >
        <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

/**
 * Purple breathing dot: 1.5 s ease-in-out pulse while the stage is active,
 * removed entirely once the stage completes.
 */
export function BreathingDot({ active, size = 6 }: { active: boolean; size?: number }) {
  if (!active) return null;
  return (
    <span
      className="inline-block shrink-0 rounded-full"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        background: PURPLE,
        animation: reducedMotion() ? "none" : "bw-breathe 1500ms ease-in-out infinite",
        opacity: 0.9,
      }}
    />
  );
}

/**
 * Optional grain dissolution on a completed row. Bounded pool, one rAF loop per
 * burst, device pixel ratio capped at 2, silent under reduced motion.
 */
export function ParticleBurst({ fire }: { fire: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const last = useRef(0);

  useEffect(() => {
    if (!fire || fire === last.current) return;
    last.current = fire;
    if (reducedMotion()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const parts = Array.from({ length: 14 }, () => ({
      x: 6 + Math.random() * Math.min(28, rect.width - 8),
      y: rect.height * (0.35 + Math.random() * 0.3),
      vx: (Math.random() - 0.5) * 0.5,
      vy: -Math.random() * 0.35,
      r: 0.6 + Math.random() * 1.1,
      life: 1,
    }));

    const start = performance.now();
    let raf = 0;
    const draw = (t: number) => {
      const elapsed = t - start;
      const progress = Math.min(1, elapsed / 560);
      ctx.clearRect(0, 0, rect.width, rect.height);
      for (const p of parts) {
        p.x += p.vx;
        p.y += p.vy;
        p.life = 1 - progress;
        ctx.globalAlpha = Math.max(0, p.life * 0.45);
        ctx.fillStyle = "rgba(167,139,250,1)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (progress < 1) raf = requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, rect.width, rect.height);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [fire]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ opacity: 0.9 }}
    />
  );
}

/**
 * Intelligent scrolling: follow only while the reader is at the live edge,
 * otherwise hold position and offer an explicit jump back.
 */
export function useLiveScroll(ref: React.RefObject<HTMLElement | null>, deps: unknown[]) {
  const [following, setFollowing] = useState(true);
  const animating = useRef(false);
  const userIntent = useRef<"follow" | "review">("follow");

  const atLiveEdge = useCallback((el: HTMLElement, threshold = 64) => {
    return el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      if (animating.current) return;
      const near = atLiveEdge(el);
      userIntent.current = near ? "follow" : "review";
      setFollowing(near);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [ref, atLiveEdge]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (userIntent.current !== "follow") return;
    const distance = el.scrollHeight - el.clientHeight - el.scrollTop;
    if (
      !el.classList.contains("ink-scroll") ||
      reducedMotion() ||
      el.closest('[data-quiet="true"]') ||
      distance <= 1 ||
      distance > el.clientHeight
    ) {
      el.scrollTop = el.scrollHeight;
      return;
    }
    // Track the changing bottom in one cancellable frame loop. User input
    // immediately hands control back, including during a paragraph reveal.
    const start = el.scrollTop;
    const since = performance.now();
    let frame = 0;
    animating.current = true;
    const cancel = () => {
      animating.current = false;
      cancelAnimationFrame(frame);
    };
    const advance = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - since) / 260));
      const bottom = el.scrollHeight - el.clientHeight;
      el.scrollTop = start + (bottom - start) * (1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(advance);
      else animating.current = false;
    };
    frame = requestAnimationFrame(advance);
    const interrupts = ["wheel", "touchstart", "pointerdown", "keydown"];
    for (const event of interrupts) el.addEventListener(event, cancel, { passive: true });
    return () => {
      cancel();
      for (const event of interrupts) el.removeEventListener(event, cancel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const jumpToLive = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    userIntent.current = "follow";
    setFollowing(true);
    el.scrollTo({
      top: el.scrollHeight,
      behavior: reducedMotion() ? "auto" : "smooth",
    });
  }, [ref]);

  return { following, jumpToLive };
}
