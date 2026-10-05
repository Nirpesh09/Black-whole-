import { useEffect, useState } from "react";
import { ArrowRight, Bot, Check, Rocket, Sparkles, Wand2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Short first-run tour for the black-hole studio. Shown once per browser
 * profile (keyed by user id when we have one) and fully skippable.
 */

const STEPS = [
  {
    icon: Wand2,
    title: "Describe what you want",
    body: "Type your idea into the glowing prompt bar — a page, a dashboard, a full product. Plain language is enough; Black Whole asks follow-up questions when it needs them.",
  },
  {
    icon: Sparkles,
    title: "Pick Build or Plan",
    body: "Build ships code straight away. Plan thinks first and shows you an inspectable plan you can read before anything is written.",
  },
  {
    icon: Bot,
    title: "Superagent for bigger jobs",
    body: "Long research, multi-step work and connected tools live in Superagent. Open it any time from the top bar.",
  },
  {
    icon: Rocket,
    title: "Review, then publish",
    body: "Every project gets a live preview and checks. When it looks right, publish it to a real URL in one click.",
  },
] as const;

const GLOBAL_STORAGE_KEY = "warp.studio.tour.completed";

function storageKey(userId: string) {
  return `warp.studio.tour.${userId}`;
}

export function StudioOnboarding({ userId }: { userId?: string | null }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    // Wait for the signed-in account to resolve. Opening under an anonymous key
    // first caused the tour to mount again when the session refreshed.
    if (!userId) return;
    try {
      const completed =
        localStorage.getItem(GLOBAL_STORAGE_KEY) || localStorage.getItem(storageKey(userId));
      setOpen(!completed);
    } catch {
      /* storage blocked — skip the tour rather than break the studio */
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
  }

  if (!open) return null;

  const current = STEPS[step]!;
  const Icon = current.icon;
  const last = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-tour-title"
        className="studio-glass w-full max-w-lg rounded-3xl p-6 text-left shadow-[0_0_60px_rgba(56,217,245,.18)] sm:p-8"
      >
        <div className="flex items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-primary">
              Getting started · {step + 1} of {STEPS.length}
            </p>
            <h2 id="studio-tour-title" className="mt-1 font-display text-xl font-bold tracking-[-.02em] sm:text-2xl">
              {current.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Skip the tour"
            className="ml-auto grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-7 text-slate-300">{current.body}</p>

        <div className="mt-7 flex items-center gap-3">
          <div className="flex gap-1.5" aria-hidden>
            {STEPS.map((item, index) => (
              <span
                key={item.title}
                className={`h-1.5 rounded-full transition-all ${
                  index === step ? "w-6 bg-primary" : "w-1.5 bg-white/20"
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="ml-auto text-xs font-semibold text-slate-400 transition hover:text-white"
          >
            Skip
          </button>
          <Button size="sm" onClick={() => (last ? dismiss() : setStep((value) => value + 1))}>
            {last ? (
              <>
                Start building <Check className="h-4 w-4" />
              </>
            ) : (
              <>
                Next <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
