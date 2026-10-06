import type { Transition, Variants } from "framer-motion";

/**
 * Studio OS Kinetic Design System
 * 
 * Central animation physics and easing tokens for the Studio OS dashboard.
 * Uses high-order spring mechanics and Apple/Linear-grade deceleration curves.
 */

/** Flagship deceleration curve: immediate burst, buttery long settle */
export const STUDIO_EASE = [0.16, 1, 0.3, 1] as const;

// ----------------------------------------------------------------------
// SPRING PHYSICS TOKENS
// ----------------------------------------------------------------------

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

// --- Micro-interaction Springs ---
export const PRESS_SPRING: Transition = {
  type: "spring",
  stiffness: 600,
  damping: 20,
  mass: 0.2,
};

export const HOVER_SPRING: Transition = {
  type: "spring",
  stiffness: 300,
  damping: 20,
  mass: 0.8,
};

export const ELASTIC_SPRING: Transition = {
  type: "spring",
  stiffness: 400,
  damping: 15,
  mass: 1.2,
};


// ----------------------------------------------------------------------
// CHOREOGRAPHY & STAGGERING
// ----------------------------------------------------------------------

/** 
 * Container variant to choreograph children in staggered sequence.
 * Upgraded to support 'cascade' and 'wave' distribution when used as dynamic variants.
 */
export const stagger = (
  delayChildren = 0,
  baseStagger = 0.08,
  mode: "standard" | "cascade" | "wave" = "standard"
): Variants => {
  return {
    hidden: { opacity: 0 },
    show: (custom: number = 0) => {
      let delay = delayChildren;
      
      if (mode === "cascade") {
        delay += Math.pow(custom, 0.8) * baseStagger;
      } else if (mode === "wave") {
        delay += (Math.sin(custom * 0.5) + 1) * baseStagger;
      } else {
        delay += custom * baseStagger;
      }

      return {
        opacity: 1,
        transition: {
          delayChildren,
          staggerChildren: baseStagger,
          // Support for dynamic variant delay calculation
          ...(custom !== undefined && mode !== "standard" && { delay }),
        },
      };
    },
  };
};

/**
 * Creates parent container transitions with precise child timing offsets.
 */
export const orchestrate = (
  delayChildren = 0,
  staggerChildren = 0.1,
  delayOffsets?: Record<string, number>
): Variants => ({
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      delayChildren,
      staggerChildren,
    },
  },
});


// ----------------------------------------------------------------------
// CINEMATIC VARIANTS
// ----------------------------------------------------------------------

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

export const scaleReveal: Variants = {
  hidden: { opacity: 0, scale: 0.92, filter: "blur(12px)" },
  show: {
    opacity: 1,
    scale: 1,
    filter: "blur(0px)",
    transition: { duration: 0.85, ease: STUDIO_EASE },
  },
};

export const slideFromLeft: Variants = {
  hidden: { opacity: 0, x: -40, filter: "blur(10px)" },
  show: {
    opacity: 1,
    x: 0,
    filter: "blur(0px)",
    transition: { duration: 0.8, ease: STUDIO_EASE },
  },
};

export const slideFromRight: Variants = {
  hidden: { opacity: 0, x: 40, filter: "blur(10px)" },
  show: {
    opacity: 1,
    x: 0,
    filter: "blur(0px)",
    transition: { duration: 0.8, ease: STUDIO_EASE },
  },
};

export const morphIn: Variants = {
  hidden: { opacity: 0, scale: 0.9, y: 40, filter: "blur(16px)" },
  show: {
    opacity: 1,
    scale: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 1.2, ease: [0.16, 1, 0.2, 1] }, // Longer settle
  },
};

export const floatIn: Variants = {
  hidden: { opacity: 0, y: 20, rotate: -2, filter: "blur(4px)" },
  show: {
    opacity: 1,
    y: 0,
    rotate: 0,
    filter: "blur(0px)",
    transition: { duration: 1.5, ease: [0.22, 1, 0.36, 1] }, // Dreamy entrance
  },
};

export const tiltIn: Variants = {
  hidden: { opacity: 0, rotateX: 45, rotateY: -15, y: 40, z: -100 },
  show: {
    opacity: 1,
    rotateX: 0,
    rotateY: 0,
    y: 0,
    z: 0,
    transition: { duration: 1.1, ease: STUDIO_EASE },
  },
};

// ----------------------------------------------------------------------
// TEXT & AMBIENT EFFECTS
// ----------------------------------------------------------------------

export const letterReveal: Variants = {
  hidden: { opacity: 0, y: 12, filter: "blur(4px)" },
  show: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.45, ease: STUDIO_EASE },
  },
};

export const wordReveal: Variants = {
  hidden: { opacity: 0, y: 16, filter: "blur(6px)" },
  show: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.65, ease: STUDIO_EASE },
  },
};

export const glowPulse: Variants = {
  hidden: { opacity: 0.8, boxShadow: "0px 0px 0px rgba(255,255,255,0)" },
  show: {
    opacity: 1,
    boxShadow: "0px 0px 30px rgba(255,255,255,0.15)",
    transition: { 
      duration: 3, 
      repeat: Infinity, 
      repeatType: "mirror", 
      ease: "easeInOut" 
    },
  },
};


// ----------------------------------------------------------------------
// SCROLL & VIEWPORT CONFIGS
// ----------------------------------------------------------------------

/** Viewport intersection triggering slightly before full entry */
export const inViewConfig = {
  once: true,
  amount: 0.15,
  margin: "0px 0px -60px 0px",
} as const;

export const parallaxConfig = {
  offset: ["start end", "end start"] as const,
};

export const revealOnScroll: Variants = {
  hidden: { opacity: 0, y: 40, scale: 0.95, filter: "blur(10px)" },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: "blur(0px)",
    transition: { duration: 0.85, ease: STUDIO_EASE },
  },
};
