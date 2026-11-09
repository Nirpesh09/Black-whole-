// ---------------------------------------------------------------------------
// MessageActions — the quiet row under a finished agent answer:
// copy · helpful / not helpful · restore · worked for N.
//
// Ratings are saved per user + project + message (agent_feedback) and the
// agent's reflection reads them. Restore only appears when this answer
// replaced the preview, and asks once before rolling it back.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Clock, RotateCcw, ThumbsDown, ThumbsUp } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CopyMessageButton } from "@/components/workspace/AgentUx";
import { rateAgentMessage } from "@/lib/agent-feedback.functions";
import { formatRunDuration } from "@/lib/agent-run-summary";

type Rating = 1 | -1;

function IconButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`rounded-md p-1 transition-colors hover:bg-muted ${
        active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

export function MessageActions({
  projectId,
  messageId,
  text,
  rating: savedRating,
  durationMs,
  onUndo,
}: {
  projectId: string;
  messageId: string;
  text: string;
  rating?: Rating;
  durationMs?: number | null;
  onUndo?: () => void;
}) {
  const rate = useServerFn(rateAgentMessage);
  const [rating, setRating] = useState<Rating | undefined>(savedRating);
  const [confirmRestore, setConfirmRestore] = useState(false);
  useEffect(() => setRating(savedRating), [savedRating]);

  // A restore confirmation that is ignored quietly goes away.
  useEffect(() => {
    if (!confirmRestore) return;
    const t = window.setTimeout(() => setConfirmRestore(false), 5000);
    return () => window.clearTimeout(t);
  }, [confirmRestore]);

  const send = async (next: Rating) => {
    if (rating === next) return;
    const previous = rating;
    setRating(next);
    try {
      const res = await rate({ data: { projectId, messageId, rating: next } });
      if (!res.ok) throw new Error(res.error);
      if (next === -1) toast("Thanks — the agent will learn from this.");
    } catch {
      setRating(previous);
      toast.error("Couldn't save your rating. Try again.");
    }
  };

  return (
    <div className="flex items-center gap-0.5 pt-0.5">
      <CopyMessageButton text={text} />
      <IconButton label="Helpful" active={rating === 1} onClick={() => void send(1)}>
        <ThumbsUp className="h-3.5 w-3.5" fill={rating === 1 ? "currentColor" : "none"} />
      </IconButton>
      <IconButton label="Not helpful" active={rating === -1} onClick={() => void send(-1)}>
        <ThumbsDown className="h-3.5 w-3.5" fill={rating === -1 ? "currentColor" : "none"} />
      </IconButton>
      {onUndo && (
        <AnimatePresence initial={false} mode="wait">
          {confirmRestore ? (
            <motion.span
              key="confirm"
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              className="ml-0.5 flex items-center gap-1"
            >
              <span className="text-[11px] text-muted-foreground">Restore the preview to before this?</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmRestore(false);
                  onUndo();
                }}
                className="rounded-full bg-foreground px-2 py-0.5 text-[11px] font-semibold text-background transition-opacity hover:opacity-90"
              >
                Restore
              </button>
              <button
                type="button"
                onClick={() => setConfirmRestore(false)}
                className="rounded-full px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
            </motion.span>
          ) : (
            <motion.span key="restore" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <IconButton label="Restore the preview to before this change" onClick={() => setConfirmRestore(true)}>
                <RotateCcw className="h-3.5 w-3.5" />
              </IconButton>
            </motion.span>
          )}
        </AnimatePresence>
      )}
      {durationMs != null && durationMs >= 1000 && !confirmRestore && (
        <span className="ml-1.5 flex items-center gap-1 text-[11px] font-medium tabular-nums text-muted-foreground">
          <Clock className="h-3 w-3" />
          Worked for {formatRunDuration(durationMs)}
        </span>
      )}
    </div>
  );
}
