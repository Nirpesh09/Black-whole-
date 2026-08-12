import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import { Bell, X } from "lucide-react";
import { getChangelog, markChangelogSeen } from "@/lib/rewards.functions";

/** What's New bell — unread dot until the panel is opened. */
export function WhatsNewBell({ enabled = true, className = "" }: { enabled?: boolean; className?: string }) {
  const fetchLog = useServerFn(getChangelog);
  const markSeen = useServerFn(markChangelogSeen);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data } = useQuery({
    queryKey: ["changelog"],
    queryFn: () => fetchLog(),
    enabled,
    staleTime: 60_000,
  });

  const unread = data?.unread ?? 0;

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      await markSeen().catch(() => {});
      qc.invalidateQueries({ queryKey: ["changelog"] });
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label="What's new"
        className={`relative grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground ${className}`}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-background" />
        )}
      </button>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              className="absolute right-0 top-11 z-50 w-[22rem] overflow-hidden rounded-2xl border border-border bg-popover shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <p className="text-sm font-semibold text-foreground">What&apos;s new</p>
                <button onClick={() => setOpen(false)} aria-label="Close" className="text-muted-foreground hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="max-h-96 overflow-y-auto">
                {(data?.entries ?? []).length === 0 && (
                  <p className="px-4 py-6 text-sm text-muted-foreground">No updates yet.</p>
                )}
                {(data?.entries ?? []).map((e: { id: string; title: string; body: string; tag: string; published_at: string }) => (
                  <div key={e.id} className="border-b border-border/60 px-4 py-3 last:border-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                        {e.tag}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(e.published_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-foreground">{e.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{e.body}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
