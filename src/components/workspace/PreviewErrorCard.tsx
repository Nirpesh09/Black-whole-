// ---------------------------------------------------------------------------
// PreviewErrorCard — the preview broke; one click hands the real error to
// the agent. Errors come from the preview error bridge, so every line shown
// here actually happened in the user's live preview.
// ---------------------------------------------------------------------------

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ChevronDown, Wrench, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  isBreakingError,
  previewErrorLabel,
  sortPreviewErrors,
  type PreviewError,
} from "@/lib/preview-error-bridge";

export function PreviewErrorCard({
  errors,
  onFix,
  onDismiss,
  disabled,
}: {
  errors: PreviewError[];
  onFix: () => void;
  onDismiss: () => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const sorted = sortPreviewErrors(errors);
  const first = sorted[0];
  const breaking = sorted.some(isBreakingError);
  const total = sorted.reduce((n, e) => n + (e.count ?? 1), 0);

  return (
    <AnimatePresence initial={true}>
      {first && (
        <motion.div
          key="preview-error"
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6 }}
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
          role="alert"
          className="preview-error-card mb-2 overflow-hidden rounded-2xl border border-border bg-background"
          data-breaking={breaking ? "true" : "false"}
        >
          <div className="flex items-start gap-2.5 px-3 pt-2.5">
            <span className="preview-error-icon mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full">
              <AlertTriangle className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-foreground">
                {breaking ? "Your preview has an error" : "Your preview logged a warning"}
                {total > 1 && (
                  <span className="ml-1.5 font-medium tabular-nums text-muted-foreground">
                    · {total} {total === 1 ? "event" : "events"}
                  </span>
                )}
              </p>
              <p className="mt-0.5 line-clamp-2 break-words font-mono text-[11.5px] leading-5 text-muted-foreground">
                {first.message}
              </p>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss preview errors"
              className="-mr-1 shrink-0 rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <AnimatePresence initial={false}>
            {open && (
              <motion.ul
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="workspace-scroll mx-3 mt-2 max-h-40 space-y-1.5 overflow-y-auto border-l border-border pl-3"
              >
                {sorted.map((e, i) => (
                  <li key={`${e.kind}-${i}`} className="text-[11.5px] leading-5">
                    <span className="font-semibold text-foreground">{previewErrorLabel(e)}</span>
                    {e.count && e.count > 1 ? (
                      <span className="tabular-nums text-muted-foreground"> ×{e.count}</span>
                    ) : null}
                    <span className="block break-words font-mono text-muted-foreground">{e.message}</span>
                    {e.source && (
                      <span className="block truncate font-mono text-[10.5px] text-muted-foreground/80">
                        {e.source}
                        {e.line ? `:${e.line}` : ""}
                      </span>
                    )}
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>

          <div className="flex items-center gap-2 px-3 pb-2.5 pt-2">
            <Button
              type="button"
              size="sm"
              onClick={onFix}
              disabled={disabled}
              className="h-7 gap-1.5 rounded-full px-3 text-[12px]"
            >
              <Wrench className="h-3.5 w-3.5" />
              Try to fix
            </Button>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {open ? "Hide details" : "Details"}
              <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
