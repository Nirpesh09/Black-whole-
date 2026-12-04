import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, Check, Zap, Sparkles, Flame, Rocket } from "lucide-react";
import type { ReasoningLevel } from "@/hooks/use-build-preferences";
import { REASONING_CREDIT_CAPS, REASONING_LEVELS } from "@/lib/reasoning-effort";
import { useSubscription } from "@/hooks/useSubscription";
import { useIdentity } from "@/components/identity/user-identity";

/**
 * Reasoning depth — Low / Medium / High / Max.
 *
 * Shown to Pro and Ultra (Premium) members only; free accounts never see it,
 * because the deep routes are paid routes.
 *
 * The four levels are real: the backend runs a genuine thinking pass before
 * the build (deeper the higher the level), passes native reasoning effort
 * where the provider supports it, and charges for the work done, clamped
 * to the caps below — a small prompt on Max costs at most 15 credits in
 * total, a big task at most 115. Blurbs and caps come from
 * src/lib/reasoning-effort.ts, the same module the backend uses, so the
 * menu can never promise a different price than the meter charges.
 */
export const REASONING_MODES: {
  id: ReasoningLevel;
  label: string;
  blurb: string;
  cost: string;
  icon: typeof Zap;
  recommended?: boolean;
}[] = (Object.keys(REASONING_LEVELS) as ReasoningLevel[]).map((id) => ({
  id,
  label: REASONING_LEVELS[id].label,
  blurb: REASONING_LEVELS[id].blurb,
  cost: `Up to ${REASONING_CREDIT_CAPS[id].small} credits a prompt · big tasks up to ${REASONING_CREDIT_CAPS[id].big}`,
  icon:
    id === "standard" ? Zap : id === "deep" ? Sparkles : id === "expert" ? Flame : Rocket,
  recommended: id === "deep",
}));

export function ReasoningSwitch({
  value,
  onChange,
  align = "left",
  dropUp = false,
  className = "",
}: {
  value: ReasoningLevel;
  onChange: (level: ReasoningLevel) => void;
  align?: "left" | "right";
  /**
   * Opens the menu upward instead of downward — for buttons that sit at
   * the bottom of the viewport (workspace prompt bar footer), where a
   * downward menu would render below the screen edge. Default false:
   * every other surface opens downward as before.
   */
  dropUp?: boolean;
  className?: string;
}) {
  const { isPro, isPremium, loading } = useSubscription();
  const identity = useIdentity();
  const staffOwner = identity.tier === "owner";
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = REASONING_MODES.find((m) => m.id === value) ?? REASONING_MODES[1];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Pro and Ultra only. Nothing renders for free accounts (and nothing
  // flashes while the plan is still loading).
  if (loading) return null;
  if (!isPro && !isPremium && !staffOwner) return null;

  const CurrentIcon = current.icon;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={`Reasoning: ${current.label}`}
        className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
          value === "expert"
            ? "border-amber-300/70 bg-amber-50 text-amber-700"
            : "border-border bg-transparent text-muted-foreground hover:border-foreground/25 hover:text-foreground"
        }`}
      >
        <Brain className="h-3.5 w-3.5" />
        <span>{current.label}</span>
        <CurrentIcon className="h-3 w-3 opacity-70" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            role="listbox"
            aria-label="Reasoning level"
            className={`absolute z-50 w-[300px] overflow-hidden border border-border bg-popover p-1.5 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.45)] ${
              dropUp ? "bottom-full mb-2" : "mt-2"
            } ${align === "right" ? "right-0" : "left-0"}`}
          >
            <p className="px-2.5 pb-1.5 pt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Reasoning depth
            </p>
            {REASONING_MODES.map((m) => {
              const Icon = m.icon;
              const active = value === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(m.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-start gap-2.5 px-2.5 py-2 text-left transition-colors ${
                    active ? "bg-muted" : "hover:bg-muted/60"
                  }`}
                >
                  <Icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      m.id === "expert" ? "text-amber-500" : "text-foreground/60"
                    }`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-foreground">{m.label}</span>
                      {m.recommended && (
                        <span className="bg-emerald-100 px-1.5 py-px text-[9.5px] font-bold uppercase tracking-wide text-emerald-700">
                          Recommended
                        </span>
                      )}
                      {active && <Check className="ml-auto h-3.5 w-3.5 text-foreground" />}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-4 text-muted-foreground">
                      {m.blurb}
                    </span>
                    <span
                      className={`mt-0.5 block text-[10.5px] font-medium ${
                        m.id === "expert" ? "text-amber-600" : "text-muted-foreground/80"
                      }`}
                    >
                      {m.cost}
                    </span>
                  </span>
                </button>
              );
            })}
            <p className="mt-1 bg-muted/50 px-2.5 py-2 text-[10.5px] leading-4 text-muted-foreground">
              The agent thinks before it builds — you can expand the thinking in the chat.
              Charges are for the work done, capped per level: a small prompt on Max costs at
              most 15 credits in total, a big task at most 115.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
