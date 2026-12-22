/**
 * 21st.dev-style animation kit for Black Whole.
 * Pure framer-motion + CSS — no external deps.
 */
import {
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type Transition,
} from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useRouterState } from "@tanstack/react-router";

const EASE_OUT: Transition = { duration: 0.7, ease: [0.21, 0.47, 0.32, 0.98] };

/** Scroll/mount reveal with optional stagger index. */
export function FadeIn({
  children,
  delay = 0,
  y = 24,
  className,
  once = true,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  once?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  // Reduced motion keeps the content and drops the travel entirely, rather
  // than animating a shorter distance — a 40px slide still triggers nausea.
  if (reduceMotion) return <div className={className}>{children}</div>;
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, margin: "-40px" }}
      transition={{ ...EASE_OUT, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** 21st.dev AnimatedGradientText — pill with a flowing gradient border + shimmer. */
export function AnimatedGradientText({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "group relative inline-flex items-center gap-2 rounded-full border border-black/10 bg-white/80 px-4 py-1.5 text-xs font-medium shadow-sm backdrop-blur",
        className,
      )}
    >
      <span className="bw-gradient-text absolute inset-0 rounded-full" aria-hidden />
      <span className="relative z-10 flex items-center gap-2">{children}</span>
    </span>
  );
}

/** 21st.dev AnimatedShinyText — light sweep across dark text. */
export function ShinyText({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("bw-shiny-text inline-block", className)}>
      <span className="bw-shiny-sweep" aria-hidden />
      {children}
    </span>
  );
}

/** 21st.dev NumberTicker — spring count-up for stats. */
export function NumberTicker({
  value,
  className,
  delay = 0,
}: {
  value: number;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-20px" });
  const mv = useMotionValue(0);
  const spring = useSpring(mv, { damping: 40, stiffness: 180 });

  useEffect(() => {
    if (inView) {
      const t = setTimeout(() => mv.set(value), delay);
      return () => clearTimeout(t);
    }
  }, [inView, mv, value, delay]);

  useEffect(
    () =>
      spring.on("change", (latest: number) => {
        if (ref.current) {
          ref.current.textContent = Intl.NumberFormat("en-US").format(Math.round(latest));
        }
      }),
    [spring],
  );

  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      0
    </span>
  );
}

/** 21st.dev BorderBeam — a light beam travelling around the card edge. */
export function BorderBeam({
  size = 80,
  duration = 6,
  delay = 0,
  colorFrom = "#3b82f6",
  colorTo = "#8b5cf6",
}: {
  size?: number;
  duration?: number;
  delay?: number;
  colorFrom?: string;
  colorTo?: string;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 rounded-[inherit] [border:1px_solid_transparent] bw-beam-mask">
      <motion.div
        className="absolute aspect-square bw-beam-src"
        style={{
          width: size,
          background: `linear-gradient(to left, ${colorFrom}, ${colorTo}, transparent)`,
          maskImage: "linear-gradient(to top, transparent 70%, black)",
        }}
        initial={{ offsetDistance: "0%" }}
        animate={{ offsetDistance: ["0%", "100%"] }}
        transition={{ repeat: Infinity, ease: "linear", duration, delay: -delay }}
      />
    </div>
  );
}

/** Card wrapper with an entrance reveal + traveling border beam. */
export function BeamCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative rounded-[inherit]", className)}>
      <BorderBeam />
      {children}
    </div>
  );
}

/** Page-level transition — wraps the root Outlet; keyed by pathname so every
 *  route change glides in (fade + rise), 21st.dev style. */
export function PageTransition({ children }: { children: ReactNode }) {
  // Key the reveal to the committed screen. A pending redirect changes
  // location first, while the previous Outlet (and its effects) is still live.
  const pathname = useRouterState({ select: (s) => s.matches.at(-1)?.pathname });

  // CSS-only reveal on purpose. This wrapper carries EVERY route, so it must
  // never be able to leave the app invisible: the element's own style has no
  // opacity:0, the fade is a class animation, and if animations are disabled
  // (or client JS never boots) the content simply shows. A framer-motion
  // `initial={{opacity:0}}` here once served opacity:0 in the HTML and a phone
  // that never hydrated sat on a blank white page.
  return (
    <div key={pathname} className="bw-page-in">
      {children}
    </div>
  );
}

/** Stagger helper: wrap a list once, then use <StaggerItem> for each child so
 *  cards reveal in sequence instead of all at the same instant. */
export function StaggerGroup({
  children,
  className,
  delay = 0,
  gap = 0.06,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  gap?: number;
}) {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "-40px" }}
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: gap, delayChildren: delay } },
      }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, y: 14 },
        show: { opacity: 1, y: 0, transition: EASE_OUT },
      }}
    >
      {children}
    </motion.div>
  );
}
