import { useEffect, useState, type CSSProperties } from "react";
import { useBadgeCollection } from "@/hooks/use-badge-collection";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { BadgeRow } from "@/lib/rewards.functions";
import { BadgeMedal, tierLabel } from "./BadgeMedal";

export function BadgeReveal({ badge }: { badge: BadgeRow }) {
  return (
    <div className="medal-burst" aria-hidden="true">
      {Array.from({ length: 32 }, (_, i) => (
        <i
          key={i}
          style={
            {
              "--angle": i * 11.25 + "deg",
              "--delay": 0.16 + (i % 4) * 0.07 + "s",
              "--reach": -(114 + (i % 5) * 15) + "px",
            } as CSSProperties
          }
        />
      ))}
      <BadgeMedal tier={badge.tier} badgeKey={badge.key} size={162} />
    </div>
  );
}

export function BadgeUnlockWatcher({ userId, enabled }: { userId: string; enabled: boolean }) {
  const client = useQueryClient();
  const { data } = useBadgeCollection(userId, enabled);
  const [queue, setQueue] = useState<BadgeRow[]>([]);
  useEffect(() => {
    if (!enabled || !data?.awarded.length) return;
    // Consume the notification once, even if the route remounts. Leave
    // the earned badges themselves available to the gallery.
    client.setQueryData(["badge-state", userId], { ...data, awarded: [] });
    setQueue((q) => [...q, ...data.awarded.filter((b) => !q.some((item) => item.id === b.id))]);
  }, [data, client, userId, enabled]);
  const current = queue[0];
  if (!current || !enabled) return null;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) setQueue([]);
      }}
    >
      <DialogContent className="max-h-[92dvh] w-[min(94vw,420px)] overflow-x-hidden overflow-y-auto rounded-3xl border-white/15 bg-[#081623] px-7 pb-8 text-center text-white sm:rounded-3xl">
        <div key={current.id} aria-live="polite">
          <BadgeReveal badge={current} />
          <p className="mt-3 text-xs font-semibold uppercase tracking-[.18em] text-teal-200">
            {tierLabel(current.tier)} badge unlocked
          </p>
          <DialogTitle className="mt-3 text-3xl">{current.name}</DialogTitle>
          <DialogDescription className="mt-3 text-zinc-300">
            {current.description}
          </DialogDescription>
        </div>
        <div className="mt-3 flex justify-center gap-3 text-sm">
          <button
            type="button"
            className="rounded-full bg-teal-200 px-5 py-3 font-semibold text-slate-950"
            onClick={() => setQueue((q) => q.slice(1))}
          >
            {queue.length > 1 ? "Next (" + (queue.length - 1) + ")" : "Continue"}
          </button>
          <Link
            to="/badges"
            className="rounded-full border border-white/30 px-5 py-3"
            onClick={() => setQueue([])}
          >
            View badges
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
