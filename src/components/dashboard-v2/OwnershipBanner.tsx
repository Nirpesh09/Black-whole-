import { motion, useReducedMotion, type Variants } from "framer-motion";
import { ShieldCheck, CheckCircle2 } from "lucide-react";
import { STUDIO_EASE, BOUNCY_SPRING, SOFT_SPRING } from "./motion";

export function OwnershipBanner() {
  const prefersReducedMotion = useReducedMotion();

  const bannerVariants: Variants = {
    hidden: { 
      opacity: 0, 
      scale: prefersReducedMotion ? 1 : 0.97, 
      y: prefersReducedMotion ? 0 : 16, 
      filter: prefersReducedMotion ? "none" : "blur(4px)" 
    },
    show: {
      opacity: 1,
      scale: 1,
      y: 0,
      filter: prefersReducedMotion ? "none" : "blur(0px)",
      transition: { 
        duration: 0.8, 
        ease: STUDIO_EASE,
        when: "beforeChildren",
        staggerChildren: 0.1
      }
    },
    hover: prefersReducedMotion ? {} : {
      y: -3,
      transition: SOFT_SPRING
    }
  };

  const shieldVariants: Variants = {
    hidden: { scale: prefersReducedMotion ? 1 : 0.5, opacity: 0 },
    show: {
      scale: prefersReducedMotion ? 1 : [0.5, 1.1, 1.0],
      opacity: 1,
      transition: {
        type: "spring",
        stiffness: 400,
        damping: 15,
        mass: 0.8,
      }
    }
  };

  const shieldIconVariants: Variants = {
    hidden: { rotate: 0 },
    show: { rotate: 0 },
    hover: prefersReducedMotion ? {} : {
      rotate: [0, 3, -3, 0],
      transition: { duration: 2, repeat: Infinity, ease: "easeInOut" }
    }
  };

  const shieldGlowVariants: Variants = {
    hidden: { opacity: 0, scale: 0.8 },
    show: { opacity: 0, scale: 0.8 },
    hover: prefersReducedMotion ? {} : {
      opacity: [0, 0.6, 0],
      scale: [0.8, 1.2, 1.1],
      transition: { duration: 0.6, ease: "easeOut" }
    }
  };

  const checkItem: Variants = {
    hidden: { opacity: 0, scale: prefersReducedMotion ? 1 : 0 },
    show: {
      opacity: 1,
      scale: prefersReducedMotion ? 1 : [0, 1.2, 1.0],
      transition: BOUNCY_SPRING
    }
  };

  const checkIconColor: Variants = {
    hidden: { color: "#059669" },
    show: {
      color: prefersReducedMotion ? "#059669" : ["#059669", "#34d399", "#059669"],
      transition: { duration: 0.8, ease: "easeOut", delay: 0.2 }
    }
  };

  const borderVariants: Variants = {
    hidden: { opacity: 0.5 },
    show: { 
      opacity: 0.6,
      backgroundPosition: prefersReducedMotion ? "0% 50%" : ["0% 50%", "200% 50%"],
      transition: {
        opacity: { duration: 0.8 },
        backgroundPosition: { duration: 6, ease: "linear", repeat: Infinity }
      }
    },
    hover: {
      opacity: 1,
      transition: { opacity: { duration: 0.3 } }
    }
  };

  const bgIntensityVariants: Variants = {
    hidden: { opacity: 0 },
    show: { opacity: 0 },
    hover: { 
      opacity: 1,
      transition: { duration: 0.4 }
    }
  };

  return (
    <motion.div
      variants={bannerVariants}
      initial="hidden"
      whileInView="show"
      whileHover="hover"
      viewport={{ once: true, amount: 0.6 }}
      className="relative flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl border border-transparent bg-gradient-to-r from-amber-50/60 via-amber-50/30 to-indigo-50/40 px-6 py-4.5 shadow-sm"
    >
      {/* Container for overflow-hidden elements (backgrounds) */}
      <div className="absolute inset-0 -z-10 overflow-hidden rounded-2xl">
        {/* Background Ambient Blob */}
        <motion.div
          className="absolute -inset-y-1/2 w-full rounded-full bg-gradient-to-r from-amber-300/30 to-indigo-300/30 blur-3xl"
          animate={prefersReducedMotion ? {} : { x: ["-20%", "120%"] }}
          transition={{ duration: 15, ease: "linear", repeat: Infinity, repeatType: "reverse" }}
        />

        {/* Hover background intensity */}
        <motion.div
          variants={bgIntensityVariants}
          className="absolute inset-0 bg-gradient-to-r from-amber-100/40 via-amber-50/20 to-indigo-100/30"
        />
      </div>

      {/* Gradient Border Shimmer (Outside overflow-hidden) */}
      <motion.div
        variants={borderVariants}
        className="pointer-events-none absolute -inset-[1px] -z-10 rounded-2xl bg-gradient-to-r from-amber-200 via-indigo-200 to-amber-200 bg-[length:200%_auto]"
        style={{
          padding: '1px',
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
        }}
      />

      <div className="relative z-20 flex items-center gap-3">
        <div className="relative">
          {/* Golden Glow Pulse Behind Shield */}
          <motion.div
            variants={shieldGlowVariants}
            className="absolute -inset-2 rounded-full bg-amber-400/40 blur-md"
          />

          <motion.span 
            variants={shieldVariants}
            className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-amber-200 bg-amber-100 text-amber-700 shadow-sm"
          >
            <motion.div variants={shieldIconVariants}>
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </motion.div>
          </motion.span>
        </div>
        <div>
          <p className="font-display text-sm font-bold text-slate-900 sm:text-base">
            You own everything you build
          </p>
          <p className="text-xs text-slate-500">
            Full source code, intellectual property, and database rights remain 100% yours.
          </p>
        </div>
      </div>

      <div className="relative z-20 flex items-center gap-4 text-xs font-semibold text-slate-600">
        <motion.div variants={checkItem} className="flex items-center gap-1.5">
          <motion.div variants={checkIconColor}>
            <CheckCircle2 className="h-3.5 w-3.5" />
          </motion.div>
          Zero Lock-in
        </motion.div>
        <motion.div variants={checkItem} className="flex items-center gap-1.5">
          <motion.div variants={checkIconColor}>
            <CheckCircle2 className="h-3.5 w-3.5" />
          </motion.div>
          Export Anytime
        </motion.div>
      </div>
    </motion.div>
  );
}
