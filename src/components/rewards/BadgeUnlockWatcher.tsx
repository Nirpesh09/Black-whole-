import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { syncBadges, type BadgeRow } from "@/lib/rewards.functions";
import { BadgeMedal, tierLabel } from "./BadgeMedal";

/**
 * Checks the caller's real milestones once per mount and plays the unlock
 * animation for anything newly awarded. Nothing is faked: the server only
 * returns badges it actually inserted.
 */
export function BadgeUnlockWatcher({ enabled }: { enabled: boolean }) {
  const sync = useServerFn(syncBadges);
  const [queue, setQueue] = useState<BadgeRow[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    sync()
      .then((res) => {
        if (!cancelled && res.awarded.length) setQueue(res.awarded as BadgeRow[]);
      })
      .catch(() => {
        /* silent — badges must never block the app */
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, sync]);

  const current = queue[0];

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          key={current.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setQueue((q) => q.slice(1))}
          className="fixed inset-0 z-[90] grid place-items-center bg-foreground/40 p-6 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.7, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            className="w-full max-w-sm rounded-3xl border border-border bg-background p-8 text-center shadow-2xl"
          >
            <motion.div
              animate={{ rotate: [0, -6, 6, 0], scale: [1, 1.08, 1] }}
              transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 0.6 }}
              className="mx-auto mb-4 w-fit"
            >
              <BadgeMedal tier={current.tier} size={112} />
            </motion.div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              {tierLabel(current.tier)} badge unlocked
            </p>
            <h3 className="mt-1 text-2xl font-bold text-foreground">{current.name}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{current.description}</p>
            <div className="mt-6 flex items-center justify-center gap-2">
              <button
                onClick={() => setQueue((q) => q.slice(1))}
                className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
              >
                Nice
              </button>
              <Link
                to="/badges"
                onClick={() => setQueue([])}
                className="rounded-xl border border-border px-5 py-2 text-sm font-semibold text-foreground"
              >
                View badges
              </Link>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
