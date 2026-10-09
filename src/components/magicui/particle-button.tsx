// ParticleButton — on click, bursts canvas particles from the click point over
// the button, then fires onClick. Lightweight: a single canvas overlay per
// button, animated with rAF and fully cleaned up afterwards.

import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useReducedMotion } from "framer-motion";

import { cn } from "@/lib/utils";

interface ParticleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  particleCount?: number;
  particleColors?: string[];
  /** Delay before onClick fires, so the burst reads before navigation. */
  burstDelayMs?: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

const DEFAULT_COLORS = ["#c4b5fd", "#f0abfc", "#ffffff", "#9e7aff"];

export function ParticleButton({
  particleCount = 24,
  particleColors = DEFAULT_COLORS,
  burstDelayMs = 140,
  className,
  children,
  onClick,
  type = "button",
  ...props
}: ParticleButtonProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const raf = rafRef.current;
    return () => cancelAnimationFrame(raf);
  }, []);

  function burst(clientX: number, clientY: number) {
    const btn = btnRef.current;
    const canvas = canvasRef.current;
    if (!btn || !canvas || typeof window === "undefined") return;
    const rect = btn.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const ox = clientX - rect.left;
    const oy = clientY - rect.top;
    const parts: BurstParticle[] = Array.from({ length: particleCount }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 5;
      return {
        x: ox,
        y: oy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        life: 0,
        maxLife: 40 + Math.random() * 30,
        size: 1.5 + Math.random() * 2.5,
        color: particleColors[Math.floor(Math.random() * particleColors.length)] ?? "#ffffff",
      };
    });

    cancelAnimationFrame(rafRef.current);
    const tick = () => {
      ctx.clearRect(0, 0, rect.width, rect.height);
      let alive = false;
      for (const p of parts) {
        p.life += 1;
        p.vy += 0.18;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.98;
        p.vy *= 0.98;
        const t = 1 - p.life / p.maxLife;
        if (t > 0) {
          alive = true;
          ctx.globalAlpha = Math.max(t, 0);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(p.size * t + 0.4, 0.1), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (alive) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, rect.width, rect.height);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }

  function handleClick(e: ReactMouseEvent<HTMLButtonElement>) {
    if (reduceMotion) {
      onClick?.(e);
      return;
    }
    burst(e.clientX, e.clientY);
    window.setTimeout(() => onClick?.(e), burstDelayMs);
  }

  return (
    <button
      ref={btnRef}
      type={type}
      {...props}
      onClick={handleClick}
      className={cn(
        "relative inline-flex cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-full",
        "bg-primary px-8 py-4 text-base font-semibold text-primary-foreground",
        "transition hover:brightness-110 active:brightness-95",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
    >
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 h-full w-full"
      />
    </button>
  );
}
