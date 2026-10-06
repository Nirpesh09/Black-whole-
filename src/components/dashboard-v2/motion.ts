import type { Transition, Variants } from "framer-motion";

/**
 * Studio OS Kinetic Design System
 * 
 * Central animation physics and easing tokens for the Studio OS dashboard.
 * Uses high-order spring mechanics and Apple/Linear-grade deceleration curves.
 */

/** Flagship deceleration curve: immediate burst, buttery long settle */
export const STUDIO_EASE = [0.16, 1, 0.3, 1] as const;

export const SOFT_SPRING: Transition = {
  type: "spring",
  stiffness: 280,
  damping: 28,
  mass: 0.8,
};

export const SNAP_SPRING: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 32,
  mass: 0.6,
};

export const BOUNCY_SPRING: Transition = {
  type: "spring",
  stiffness: 500,
  damping: 24,
  mass: 0.5,
};

export const MAGNETIC_SPRING: Transition = {
  type: "spring",
  stiffness: 350,
  damping: 26,
  mass: 0.4,
};

export const MODAL_SPRING: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 30,
  mass: 0.8,
};

/** Container variant to choreograph children in staggered sequence */
export const stagger = (delayChildren = 0, staggerChildren = 0.08): Variants => ({
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      delayChildren,
      staggerChildren,
    },
  },
});

/** Element arriving from below with blur dissipation */
export const rise: Variants = {
  hidden: { opacity: 0, y: 24, filter: "blur(8px)" },
  show: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.75, ease: STUDIO_EASE },
  },
};

/** Fast rise for compact elements and chips */
export const riseFast: Variants = {
  hidden: { opacity: 0, y: 14, filter: "blur(4px)" },
  show: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.5, ease: STUDIO_EASE },
  },
};

/** Hero scaling reveal */
export const heroReveal: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: 18 },
  show: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.85, ease: STUDIO_EASE },
  },
};

/** Gentle fade */
export const fade: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { duration: 0.6, ease: STUDIO_EASE },
  },
};

/** Viewport intersection triggering slightly before full entry */
export const inViewConfig = {
  once: true,
  amount: 0.15,
  margin: "0px 0px -60px 0px",
} as const;
