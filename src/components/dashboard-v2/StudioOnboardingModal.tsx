import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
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
  },
  {
    icon: Sparkles,
    badge: "Step 2 · Execution Engine",
    title: "Choose Build or Plan mode",
    body: "Build goes straight to coding and deployment. Plan outlines an inspectable architecture blueprint with technical milestones before anything is written.",
    color: "from-sky-500 to-sky-600",
  },
  {
    icon: Bot,
    badge: "Step 3 · Model Intelligence",
    title: "Select your AI models & reasoning",
    body: "Choose between standard, deep, and expert reasoning models. Connect your own provider keys anytime or use built-in models.",
    color: "from-purple-500 to-indigo-600",
  },
  {
    icon: Rocket,
    badge: "Step 4 · Deployment",
    title: "Live preview and single-click publish",
    body: "Every workspace runs in an isolated sandbox with instant hot reload. When you're ready, publish to a live production URL with full custom domain support.",
    color: "from-emerald-500 to-teal-600",
  },
] as const;

const GLOBAL_STORAGE_KEY = "warp.studio.tour.completed";

function storageKey(userId: string) {
  return `warp.studio.tour.${userId}`;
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

  if (!open) return null;

  const current = STEPS[step]!;
  const Icon = current.icon;
  const isLast = step === STEPS.length - 1;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          onClick={dismiss}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-md"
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
          className="relative z-10 w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.25)]"
        >
          {/* Close button */}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close tour"
            className="absolute top-5 right-5 grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Step Icon and Header */}
          <div className="flex items-start gap-4">
            <span
              className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-tr ${current.color} text-white shadow-md`}
            >
              <Icon className="h-6 w-6" />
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
          <p className="mt-4 text-sm leading-relaxed text-slate-600">{current.body}</p>

          {/* Controls */}
          <div className="mt-8 flex items-center justify-between gap-3 pt-4 border-t border-slate-100">
            {/* Step Indicators */}
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {STEPS.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    i === step ? "w-6 bg-indigo-600" : "w-2 bg-slate-200"
                  }`}
                />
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

              <AnimatedButton
                type="button"
                variant="accent"
                size="sm"
                onClick={() => (isLast ? dismiss() : setStep((s) => s + 1))}
                icon={isLast ? <Check className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
              >
                {isLast ? "Start Building" : "Next"}
              </AnimatedButton>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
