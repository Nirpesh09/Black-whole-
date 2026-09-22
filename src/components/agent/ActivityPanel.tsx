import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, AlertTriangle, ChevronRight, GitCommitHorizontal, X } from "lucide-react";
import { Loader2 } from "lucide-react";
import { StepReasoning } from "./StepReasoning";
import type { Activity, ActivityStep } from "./activity";
import { summaryLine } from "./activity";

/** Does this step carry any real payload worth opening? */
function hasReasoning(step: ActivityStep) {
  const input = step.input as Record<string, unknown> | undefined;
  const output = step.output as Record<string, unknown> | undefined;
  return Boolean((input && Object.keys(input).length) || (output && Object.keys(output).length));
}

function StepRow({ step }: { step: ActivityStep }) {
  const [open, setOpen] = useState(false);
  const expandable = hasReasoning(step);
  const output = step.output as Record<string, unknown> | undefined;
  const screenshot =
    typeof output?.screenshot === "string" ? (output.screenshot as string) : null;
  const running = step.status === "running";

  return (
    <li className="relative pl-6">
      <span className="absolute left-0 top-1.5">
        {running ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-label="In progress" />
        ) : step.status === "error" ? (
          <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
        ) : (
          <Check className="h-3.5 w-3.5 text-emerald-500" />
        )}
      </span>

      <button
        type="button"
        onClick={() => expandable && setOpen((v) => !v)}
        disabled={!expandable}
        className={`group -mx-2 -my-1 flex w-[calc(100%+16px)] items-start gap-2 rounded-lg px-2 py-1 text-left transition-colors ${
          expandable ? "cursor-pointer hover:bg-card/60" : "cursor-default"
        }`}
      >
        <span className="min-w-0 flex-1">
          <span
            className="block text-sm font-medium text-foreground"
          >
            {step.label}
          </span>
          {step.detail && <p className="mt-0.5 truncate text-xs text-muted-foreground">{step.detail}</p>}
          {step.error && <p className="mt-0.5 text-xs text-destructive">{step.error}</p>}
        </span>
        {expandable && (
          <ChevronRight
            className={`mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform group-hover:text-foreground ${
              open ? "rotate-90" : ""
            }`}
          />
        )}
      </button>

      <AnimatePresence initial={false}>
        {open && expandable && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="mt-1.5 rounded-lg border border-border/50 bg-card/40 px-3 py-2">
              <StepReasoning step={step} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {screenshot && (
        <img
          src={screenshot}
          alt={`Screenshot captured by the agent for ${step.detail ?? step.label}`}
          className="mt-2 w-full max-w-sm rounded-lg border border-border/60"
          loading="lazy"
        />
      )}
      {step.ts && (
        <p className="mt-0.5 text-[10px] tabular-nums text-muted-foreground/70">
          {new Date(step.ts).toLocaleTimeString()}
        </p>
      )}
    </li>
  );
}

/** The expanded, full timeline — rendered in the preview pane. Every step
 *  that carries real input/output is clickable to reveal why the agent did
 *  it, built entirely from data the backend actually returned. */
export function ActivityPanel({ activity, onClose }: { activity: Activity; onClose: () => void }) {
  return (
     <div className="flex h-full min-h-0 flex-col bg-card">
       <div className="flex shrink-0 items-center justify-between border-b border-border px-5 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">Activity</p>
          <p className="truncate text-xs text-muted-foreground">{summaryLine(activity)}</p>
        </div>
        <button
          onClick={onClose}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border/60 text-muted-foreground hover:text-foreground"
          aria-label="Back to preview"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

       <div className="workspace-scroll min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
         <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[6px] before:top-2 before:w-px before:bg-border">
          {activity.steps.map((s) => (
            <StepRow key={s.key} step={s} />
          ))}
        </ol>

        {activity.checkpoint && (
           <div className="mt-6 rounded-lg border border-border bg-secondary/50 p-3">
            <p className="flex items-center gap-2 text-sm font-medium text-foreground">
              <GitCommitHorizontal className="h-4 w-4 text-primary" />
              Checkpoint · {new Date(activity.checkpoint.at).toLocaleString()}
            </p>
            <ul className="mt-2 space-y-1">
              {activity.checkpoint.files.map((f) => (
                <li key={f.path} className="flex items-center gap-2 text-xs">
                  <span className="truncate font-mono">{f.path}</span>
                  <span className="ml-auto shrink-0 text-muted-foreground">
                    {(f.bytes / 1024).toFixed(1)} KB
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
