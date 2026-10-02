import type { Transition, Variants } from "framer-motion";

/**
 * Motion vocabulary for the studio. Every duration/easing used by the
 * dashboard comes from here so the whole surface decelerates identically —
 * that shared curve is most of what makes a set of panels feel designed
 * rather than assembled.
 */

/** The house curve: fast out of the gate, long settle. */
export const EASE = [0.22, 1, 0.36, 1] as const;

export const SOFT_SPRING: Transition = {
  type: "spring",
  stiffness: 260,
  damping: 30,
  mass: 0.9,
};

export const SNAP_SPRING: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 34,
  mass: 0.7,
};

/** Container that releases its children one after another. */
export const stagger = (delayChildren = 0, staggerChildren = 0.07): Variants => ({
  hidden: {},
  show: {
    transition: { delayChildren, staggerChildren },
  },
});

/** A panel arriving from below with a touch of scale — used for every card. */
export const rise: Variants = {
  hidden: { opacity: 0, y: 22, filter: "blur(6px)" },
  show: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.72, ease: EASE },
  },
};

/** A line of text wiping up from its own baseline. */
export const riseText: Variants = {
  hidden: { opacity: 0, y: "0.42em" },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.78, ease: EASE },
  },
};

/** The singularity breathing behind the hero. */
export const breathe: Variants = {
  hidden: { opacity: 0, scale: 0.9 },
  show: {
    opacity: 1,
    scale: 1,
    transition: { duration: 1.6, ease: EASE },
  },
};

export const fade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.9, ease: EASE } },
};

/** Viewport config: fire slightly before the element is fully on screen. */
export const inView = { once: true, amount: 0.2, margin: "0px 0px -80px 0px" } as const;
