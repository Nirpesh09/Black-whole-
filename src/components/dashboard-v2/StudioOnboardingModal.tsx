import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import type { HTMLMotionProps } from "framer-motion";
import { ArrowRight, Bot, Check, Rocket, Sparkles, Wand2, X } from "lucide-react";
import { AnimatedButton } from "./AnimatedButton";
import { MODAL_SPRING, STUDIO_EASE } from "./motion";

const STEPS = [
  {
    icon: Wand2,
    badge: "Step 1 · Natural Language",
    title: "Describe what you want to exist",
    body: "Type your vision into the prompt composer — a SaaS landing page, a customer portal, or an internal dashboard. Plain English is all you need; Black Whole asks follow-up questions when needed.",
    color: "from-indigo-500 to-indigo-600",
    accent: "rgb(99 102 241)",
  },
  {
    icon: Sparkles,
    badge: "Step 2 · Execution Engine",
    title: "Choose Build or Plan mode",
    body: "Build goes straight to coding and deployment. Plan outlines an inspectable architecture blueprint with technical milestones before anything is written.",
    color: "from-sky-500 to-sky-600",
    accent: "rgb(14 165 233)",
  },
  {
    icon: Bot,
    badge: "Step 3 · Model Intelligence",
    title: "Select your AI models & reasoning",
    body: "Choose between standard, deep, and expert reasoning models. Connect your own provider keys anytime or use built-in models.",
    color: "from-purple-500 to-indigo-600",
    accent: "rgb(168 85 247)",
  },
  {
    icon: Rocket,
    badge: "Step 4 · Deployment",
    title: "Live preview and single-click publish",
    body: "Every workspace runs in an isolated sandbox with instant hot reload. When you're ready, publish to a live production URL with full custom domain support.",
    color: "from-emerald-500 to-teal-600",
    accent: "rgb(16 185 129)",
  },
] as const;

const GLOBAL_STORAGE_KEY = "warp.studio.tour.completed";

function storageKey(userId: string) {
  return `warp.studio.tour.${userId}`;
}

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 30 : -30,
    opacity: 0,
    filter: "blur(4px)",
  }),
  center: {
    x: 0,
    opacity: 1,
    filter: "blur(0px)",
  },
  exit: (direction: number) => ({
    x: direction < 0 ? 30 : -30,
    opacity: 0,
    filter: "blur(4px)",
  }),
};

function Confetti() {
  return (
    <div className="absolute inset-0 z-50 pointer-events-none overflow-hidden rounded-3xl">
      {Array.from({ length: 40 }).map((_, i) => (
        <motion.div
          key={i}
          className={`absolute w-2 h-2 rounded-sm ${["bg-indigo-500", "bg-sky-500", "bg-purple-500", "bg-emerald-500", "bg-yellow-400"][i % 5]}`}
          initial={{ 
            left: "50%", 
            top: "100%", 
            scale: 0 
          }}
          animate={{
            left: `${10 + Math.random() * 80}%`,
            top: `${10 + Math.random() * 80}%`,
            scale: [0, 1, 1, 0],
            rotateZ: Math.random() * 360,
          }}
          transition={{
            duration: 0.6 + Math.random() * 0.4,
            ease: "easeOut",
          }}
        />
      ))}
    </div>
  );
}

export function StudioOnboardingModal({
  userId,
  onComplete,
}: {
  userId?: string | null;
  onComplete?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [showConfetti, setShowConfetti] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!userId) return;
    try {
      const completed =
        localStorage.getItem(GLOBAL_STORAGE_KEY) || localStorage.getItem(storageKey(userId));
      setOpen(!completed);
    } catch {
      setOpen(false);
    }
  }, [userId]);

  function dismiss() {
    try {
      const completedAt = new Date().toISOString();
      localStorage.setItem(GLOBAL_STORAGE_KEY, completedAt);
      if (userId) localStorage.setItem(storageKey(userId), completedAt);
    } catch {
      /* ignore */
    }
    setOpen(false);
    onComplete?.();
  }

  const handleNext = () => {
    if (step === STEPS.length - 1) {
      setShowConfetti(true);
      setTimeout(() => {
        dismiss();
      }, 800);
    } else {
      setDirection(1);
      setStep((s) => s + 1);
    }
  };

  const handlePrev = () => {
    if (step > 0) {
      setDirection(-1);
      setStep((s) => s - 1);
    }
  };
  void handlePrev;

  const current = STEPS[step]!;
  const isLast = step === STEPS.length - 1;

  const getIconAnimation = (stepIdx: number): Partial<HTMLMotionProps<"div">> => {
    if (reduceMotion) return {};
    switch (stepIdx) {
      case 0:
        return {
          initial: { rotateZ: -30 },
          animate: { rotateZ: 0 },
          transition: { type: "spring", stiffness: 200, damping: 10 }
        };
      case 1:
        return {
          initial: { scale: 0.5 },
          animate: { scale: 1 },
          transition: { type: "spring", stiffness: 400, damping: 10 }
        };
      case 2:
        return {
          initial: { opacity: 0 },
          animate: { opacity: [0, 1, 0, 1, 0, 1] },
          transition: { duration: 0.6, times: [0, 0.2, 0.4, 0.6, 0.8, 1] }
        };
      case 3:
        return {
          initial: { y: 20, rotateZ: -10 },
          animate: { y: 0, rotateZ: 0 },
          transition: { type: "spring", stiffness: 150, damping: 12 }
        };
      default:
        return {};
    }
  };

  return (
    <AnimatePresence>
      {open && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
          onClick={dismiss}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
          style={{
            backgroundImage: "radial-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px)",
            backgroundSize: "24px 24px"
          }}
        />

        {/* Modal Window */}
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-modal-title"
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 16 }}
          transition={MODAL_SPRING}
          className="relative z-10 w-full max-w-lg overflow-hidden rounded-3xl border bg-white p-6 sm:p-8 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.25)]"
          style={{
            borderColor: current.accent,
            boxShadow: `0 0 40px -10px ${current.accent}40`,
            transition: "border-color 0.5s ease, box-shadow 0.5s ease"
          }}
        >
          {showConfetti && <Confetti />}

          {/* Radial Gradient Glow inside modal */}
          <motion.div
            className="absolute inset-0 opacity-20 pointer-events-none"
            animate={{
              background: `radial-gradient(circle at 100% 0%, ${current.accent}, transparent 50%)`
            }}
            transition={{ duration: 0.5 }}
          />

          {/* Close button */}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close tour"
            className="absolute top-5 right-5 z-20 grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="relative z-10 min-h-[160px]">
            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={step}
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.3, ease: STUDIO_EASE }}
                className="flex flex-col h-full"
              >
                {/* Step Icon and Header */}
                <div className="flex items-start gap-4">
                  <span
                    className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-tr ${current.color} text-white shadow-md relative`}
                  >
                    <motion.div {...getIconAnimation(step)}>
                      <current.icon className="h-6 w-6 relative z-10" />
                    </motion.div>
                    {step === 0 && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0 }}
                        animate={{ opacity: [0, 1, 0], scale: [0.5, 1.2, 1.5] }}
                        transition={{ duration: 1.5, repeat: Infinity, repeatDelay: 1 }}
                        className="absolute -top-1 -right-1 text-white"
                      >
                        <Sparkles className="h-3 w-3" />
                      </motion.div>
                    )}
                  </span>
                  <div className="min-w-0 pr-6">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                      {current.badge}
                    </span>
                    <h3
                      id="onboarding-modal-title"
                      className="mt-1 font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900"
                    >
                      {current.title}
                    </h3>
                  </div>
                </div>

                {/* Description */}
                <motion.p 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.2, duration: 0.4 }}
                  className="mt-4 text-sm leading-relaxed text-slate-600 flex-grow"
                >
                  {current.body}
                </motion.p>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Controls */}
          <div className="mt-8 flex items-center justify-between gap-3 pt-4 border-t border-slate-100 relative z-10">
            {/* Step Indicators */}
            <div className="flex items-center gap-2" aria-hidden="true">
              {STEPS.map((_, i) => (
                <div key={i} className="relative flex items-center justify-center">
                  <div
                    className={`h-1.5 rounded-full transition-colors duration-300 ${
                      i < step ? "bg-indigo-600/30 w-4" : i === step ? "bg-transparent w-6" : "bg-slate-200 w-2"
                    }`}
                  />
                  {i === step && (
                    <motion.div
                      layoutId="activeStep"
                      className="absolute inset-0 bg-indigo-600 rounded-full shadow-[0_0_8px_rgba(79,70,229,0.5)]"
                      transition={{ type: "spring", stiffness: 300, damping: 25 }}
                    />
                  )}
                  {i < step && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="absolute text-indigo-600"
                    >
                      <Check className="h-3 w-3" />
                    </motion.div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <AnimatedButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={dismiss}
                className="text-slate-500 hover:text-slate-800"
              >
                Skip Tour
              </AnimatedButton>

              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleNext}
                className="relative overflow-hidden rounded-full px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
              >
                <motion.div
                  className="absolute inset-0 z-0"
                  animate={{
                    background: isLast
                      ? "linear-gradient(to right, #10b981, #059669)"
                      : "linear-gradient(to right, #4f46e5, #4338ca)"
                  }}
                  transition={{ duration: 0.3 }}
                />
                <AnimatePresence mode="wait">
                  <motion.div
                    key={isLast ? "start" : "next"}
                    initial={{ y: 10, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -10, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="relative z-10 flex items-center gap-2"
                  >
                    <span>{isLast ? "Start Building" : "Next"}</span>
                    {isLast ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <motion.div
                        animate={{ x: [0, 3, 0] }}
                        transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </motion.div>
                    )}
                  </motion.div>
                </AnimatePresence>
              </motion.button>
            </div>
          </div>
        </motion.div>
      </div>
      )}
    </AnimatePresence>
  );
}
