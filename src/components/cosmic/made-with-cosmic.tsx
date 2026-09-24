import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, X } from "lucide-react";
import { CosmicLogo } from "./cosmic-logo";

/**
 * "Made with Black Hole" badge shown on generated/published sites.
 * - Pro plan: hidden entirely (removed).
 * - Owner on free plan: clicking explains it's a trust mark, removable on Pro.
 * - Visitors: clicking redirects to the Cosmic website.
 */
export function MadeWithCosmic({
  isOwner,
  plan = "free",
  onUpgrade,
}: {
  isOwner: boolean;
  plan?: string;
  onUpgrade?: () => void;
}) {
  const [open, setOpen] = useState(false);

  // Removed on Pro
  if (plan === "pro") return null;

  function handleClick() {
    if (isOwner) {
      setOpen((o) => !o);
    } else {
      // Visitors get redirected to the Cosmic website
      window.location.href = "/";
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <AnimatePresence>
        {open && isOwner && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="absolute bottom-12 right-0 w-64 rounded-xl border border-border/60 bg-popover p-4 shadow-elevated"
          >
            <button
              onClick={() => setOpen(false)}
              className="absolute right-2 top-2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
            <div className="flex items-center gap-2 font-display font-semibold">
              <Sparkles className="h-4 w-4 text-accent" /> Trust badge
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              This badge shows your site was crafted with Black Hole — a trust signal for visitors.
              Upgrade to Pro to remove it.
            </p>
            {onUpgrade && (
              <button
                onClick={() => {
                  onUpgrade();
                  setOpen(false);
                }}
                className="mt-3 w-full rounded-lg bg-gradient-cosmic py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              >
                Upgrade to Pro
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <button
        onClick={handleClick}
        className="flex items-center gap-2 rounded-full border border-border/60 bg-card/80 px-3 py-1.5 text-xs font-medium shadow-lg backdrop-blur transition-transform hover:scale-105"
      >
        <CosmicLogo size={16} animated={false} />
        Made with <span className="text-gradient-cosmic font-semibold">Black Hole</span>
      </button>
    </div>
  );
}
