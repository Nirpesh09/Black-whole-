import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getActiveBroadcast, dismissBroadcast } from "@/lib/rewards.functions";

type Broadcast = { id: string; description: string; image_url: string | null; sent_at: string };

/**
 * Shows the newest active admin broadcast that this user has not dismissed.
 * Subscribes to realtime inserts so a new announcement appears without a reload.
 */
export function BroadcastPopup({ enabled }: { enabled: boolean }) {
  const fetchActive = useServerFn(getActiveBroadcast);
  const dismiss = useServerFn(dismissBroadcast);
  const [broadcast, setBroadcast] = useState<Broadcast | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    const load = () =>
      fetchActive()
        .then((res) => {
          if (!cancelled) setBroadcast((res.broadcast as Broadcast | null) ?? null);
        })
        .catch(() => {});

    load();

    const channel = supabase
      .channel("broadcast-notifications")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "broadcast_notifications" },
        () => load(),
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [enabled, fetchActive]);

  async function close() {
    if (!broadcast) return;
    const id = broadcast.id;
    setBroadcast(null);
    await dismiss({ data: { id } }).catch(() => {});
  }

  return (
    <AnimatePresence>
      {broadcast && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] grid place-items-center bg-foreground/40 p-6 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.94, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: "spring", stiffness: 250, damping: 22 }}
            className="relative w-full max-w-md overflow-hidden rounded-3xl border border-border bg-background shadow-2xl"
          >
            <button
              onClick={close}
              aria-label="Dismiss announcement"
              className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-background/85 text-muted-foreground transition hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
            {broadcast.image_url && (
              <img
                src={broadcast.image_url}
                alt="Announcement"
                loading="lazy"
                className="max-h-64 w-full object-cover"
              />
            )}
            <div className="p-6">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                Announcement
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {broadcast.description}
              </p>
              <button
                onClick={close}
                className="mt-5 w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground"
              >
                Got it
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
