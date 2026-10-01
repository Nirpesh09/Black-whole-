import {
  useRef,
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { cn } from "@/lib/utils";

/** Shared easing — the "settle" curve the whole page speaks in. */
export const EASE = [0.22, 1, 0.36, 1] as const;

/** Scroll-triggered entrance. Text is in the SSR HTML either way. */
export function Reveal({
  children,
  delay = 0,
  y = 28,
  className = "",
  once = true,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  once?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once, margin: "-80px" }}
      transition={{ duration: 0.7, delay, ease: EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Per-character hero entrance. Characters rise from below with a blur that
 * clears as they land, and a tiny 3-D rotate so the line feels like it is
 * unfolding rather than fading. Words are kept unbreakable.
 */
export function CharStagger({
  text,
  className = "",
  delay = 0,
  stagger = 0.022,
}: {
  text: string;
  className?: string;
  delay?: number;
  stagger?: number;
}) {
  const reduce = useReducedMotion();
  const words = text.split(" ");
  let index = 0;
  return (
    <span className={cn("inline-block", className)} aria-label={text} role="text">
      {words.map((word, w) => (
        <span key={`${word}-${w}`} className="inline-block whitespace-nowrap" aria-hidden="true">
          {Array.from(word).map((ch, c) => {
            const i = index++;
            return (
              <motion.span
                key={`${ch}-${c}`}
                className="inline-block will-change-transform"
                initial={
                  reduce ? false : { opacity: 0, y: "0.6em", rotateX: -60, filter: "blur(10px)" }
                }
                animate={{ opacity: 1, y: 0, rotateX: 0, filter: "blur(0px)" }}
                transition={{ duration: 0.8, delay: delay + i * stagger, ease: EASE }}
                style={{ transformOrigin: "50% 100%" }}
              >
                {ch}
              </motion.span>
            );
          })}
          {w < words.length - 1 ? <span className="inline-block">&nbsp;</span> : null}
        </span>
      ))}
    </span>
  );
}

/**
 * A card that tilts toward the pointer in 3-D and carries a radial spotlight
 * under the cursor. Both effects are driven by motion values, so nothing
 * re-renders on move; on touch devices the tilt simply never engages.
 */
export function TiltCard({
  children,
  className = "",
  intensity = 7,
  spotlight = true,
  style,
}: {
  children: ReactNode;
  className?: string;
  intensity?: number;
  spotlight?: boolean;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rotX = useSpring(useTransform(my, [0, 1], [intensity, -intensity]), {
    stiffness: 180,
    damping: 18,
  });
  const rotY = useSpring(useTransform(mx, [0, 1], [-intensity, intensity]), {
    stiffness: 180,
    damping: 18,
  });
  const glowX = useTransform(mx, (v) => `${v * 100}%`);
  const glowY = useTransform(my, (v) => `${v * 100}%`);
  const background = useMotionTemplate`radial-gradient(420px circle at ${glowX} ${glowY}, color-mix(in oklab, var(--primary) 16%, transparent), transparent 60%)`;
  const border = useMotionTemplate`radial-gradient(300px circle at ${glowX} ${glowY}, color-mix(in oklab, var(--primary) 70%, transparent), transparent 70%)`;

  function onMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch") return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    mx.set((event.clientX - rect.left) / rect.width);
    my.set((event.clientY - rect.top) / rect.height);
  }
  function onLeave() {
    mx.set(0.5);
    my.set(0.5);
  }

  return (
    <div style={{ perspective: 1200 }} className="h-full">
      <motion.div
        ref={ref}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        style={{
          rotateX: reduce ? 0 : rotX,
          rotateY: reduce ? 0 : rotY,
          transformStyle: "preserve-3d",
          ...style,
        }}
        className={cn("group/tilt relative h-full rounded-2xl", className)}
      >
        {spotlight && (
          <>
            {/* Border glow: a masked gradient ring that follows the pointer. */}
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-500 group-hover/tilt:opacity-100"
              style={{
                background: border,
                padding: 1,
                WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
                WebkitMaskComposite: "xor",
                maskComposite: "exclude",
              }}
            />
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-500 group-hover/tilt:opacity-100"
              style={{ background }}
            />
          </>
        )}
        <div className="relative h-full" style={{ transform: "translateZ(20px)" }}>
          {children}
        </div>
      </motion.div>
    </div>
  );
}

/** Button wrapper that is gently pulled toward the pointer. */
export function Magnetic({
  children,
  strength = 0.28,
  className = "",
}: {
  children: ReactNode;
  strength?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const x = useSpring(useMotionValue(0), { stiffness: 220, damping: 16, mass: 0.4 });
  const y = useSpring(useMotionValue(0), { stiffness: 220, damping: 16, mass: 0.4 });

  function onMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (reduce || event.pointerType === "touch") return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    x.set((event.clientX - (rect.left + rect.width / 2)) * strength);
    y.set((event.clientY - (rect.top + rect.height / 2)) * strength);
  }
  function onLeave() {
    x.set(0);
    y.set(0);
  }

  return (
    <motion.div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      style={{ x, y }}
      className={cn("inline-block", className)}
    >
      {children}
    </motion.div>
  );
}

/** Thin page-progress bar under the fixed header. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 24, mass: 0.3 });
  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] origin-left bg-[linear-gradient(90deg,var(--primary),color-mix(in_oklab,var(--primary)_40%,white),var(--primary))]"
    />
  );
}

/** Parallax wrapper — moves children by `offset` px across their scroll range. */
export function Parallax({
  children,
  offset = 60,
  className = "",
}: {
  children: ReactNode;
  offset?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [offset, -offset]);
  return (
    <motion.div ref={ref} style={{ y: reduce ? 0 : y }} className={className}>
      {children}
    </motion.div>
  );
}
