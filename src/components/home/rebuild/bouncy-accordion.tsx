import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

// Skiper-style "bouncy accordion": spring-expanded answer panel.
export function BouncyAccordion({
  items,
  className,
}: {
  items: { q: string; a: string }[];
  className?: string;
}) {
  const [open, setOpen] = useState<number | null>(0);
  const reduce = useReducedMotion();

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {items.map((f, i) => {
        const isOpen = open === i;
        return (
          <div
            key={f.q}
            className={cn(
              "overflow-hidden rounded-2xl border transition-colors duration-300",
              isOpen
                ? "border-primary/40 bg-card/80 shadow-[0_0_40px_-16px_color-mix(in_oklab,var(--primary)_40%,transparent)]"
                : "border-white/10 bg-card/40 hover:border-white/20",
            )}
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : i)}
              className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left"
            >
              <span className="font-display text-[15px] font-semibold tracking-tight text-foreground">
                {f.q}
              </span>
              <motion.span
                animate={{ rotate: isOpen ? 180 : 0 }}
                transition={
                  reduce ? { duration: 0 } : { type: "spring", stiffness: 300, damping: 20 }
                }
                className="shrink-0 text-primary"
              >
                <ChevronDown className="h-4 w-4" />
              </motion.span>
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  key="content"
                  initial={reduce ? { height: "auto", opacity: 1 } : { height: 0, opacity: 0 }}
                  animate={reduce ? { height: "auto", opacity: 1 } : { height: "auto", opacity: 1 }}
                  exit={reduce ? { height: 0, opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={
                    reduce ? { duration: 0.15 } : { type: "spring", stiffness: 260, damping: 28 }
                  }
                  className="overflow-hidden"
                >
                  <p className="px-6 pb-6 text-sm leading-6 text-muted-foreground">{f.a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
