import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ChevronDown, ChevronRight, Loader2, X, Maximize2 } from "lucide-react";
import { collectActivity, summaryLine, type Activity, type ActivityStep, type AnyPart } from "./activity";

/**
 * Itemised, Lovable-style execution checklist.
 *
 * Every row is a REAL streamed step: the label is the gerund while the step is
 * running and switches to past tense the moment the server reports it done.
 * Nothing here is simulated — rows only appear when a step event arrives.
 */

const PAST: Record<string, string> = {
  "Analysing the brief": "Analysed the brief",
  "Writing the build plan": "Wrote the build plan",
  "Searching the web": "Searched the web",
  "Opening in browser": "Opened in browser",
  "Checking site status": "Checked site status",
  "Listing project files": "Listed project files",
  "Reading file": "Read file",
  "Reading project files": "Read project files",
  "Building the site": "Built the site",
  "Writing the site": "Wrote the site files",
  "Drafting with the base model": "Drafted with the base model",
  "Refining with Codestral": "Refined the code",
};

function labelFor(step: ActivityStep) {
  if (step.status === "running") return step.label;
  return PAST[step.label] ?? step.label;
}

/** Real sub-items for a step: file paths, sources, screenshots. */
function subItems(step: ActivityStep): string[] {
  const out = step.output as
    | { files?: { path?: string }[]; results?: { url?: string; title?: string }[]; path?: string }
    | undefined;
  const items: string[] = [];
  if (out?.files) for (const f of out.files) if (f?.path) items.push(f.path);
  if (out?.results) for (const r of out.results) if (r?.url) items.push(r.title ?? r.url);
  if (!items.length && step.detail && step.detail.includes(",")) {
    for (const bit of step.detail.split(/[,·]/)) {
      const t = bit.trim();
      if (t) items.push(t);
    }
  }
  return items.slice(0, 12);
}

function Row({ step }: { step: ActivityStep }) {
  const [open, setOpen] = useState(false);
  const items = subItems(step);
  const canExpand = items.length > 1 || !!step.error;

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="rounded-xl px-2 py-1.5 transition-colors hover:bg-secondary/50"
    >
      <button
        type="button"
        onClick={() => canExpand && setOpen((v) => !v)}
        className="flex w-full items-start gap-2.5 text-left"
      >
        <span className="mt-0.5 shrink-0">
          {step.status === "running" ? (
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
          ) : step.status === "error" ? (
            <X className="h-4 w-4 text-destructive" />
          ) : (
            <Check className="h-4 w-4 text-emerald-500" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={`block truncate text-sm ${
              step.status === "running"
                ? "font-medium text-foreground"
                : step.status === "error"
                  ? "text-destructive"
                  : "text-foreground/80"
            }`}
          >
            {labelFor(step)}
          </span>
          {(step.detail || step.error) && !open && (
            <span className="block truncate text-xs text-muted-foreground">
              {step.error ?? step.detail}
            </span>
          )}
        </span>
        {canExpand &&
          (open ? (
            <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          ))}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden pl-6"
          >
            {step.error && (
              <p className="py-1 text-xs text-destructive">{step.error}</p>
            )}
            <ul className="space-y-0.5 py-1">
              {items.map((it) => (
                <li key={it} className="truncate font-mono text-[11px] text-muted-foreground">
                  {it}
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

export function ActivityChecklist({
  parts,
  streaming,
  onOpen,
}: {
  parts: AnyPart[];
  streaming: boolean;
  onOpen: (activity: Activity) => void;
}) {
  const activity = collectActivity(parts, streaming);
  if (!activity.steps.length) return null;
  const failed = activity.steps.some((s) => s.status === "error");

  return (
    <div className="rounded-2xl border border-border/60 bg-card/60 p-2 backdrop-blur">
      <ul className="space-y-0.5">
        {activity.steps.map((s) => (
          <Row key={s.key} step={s} />
        ))}
      </ul>
      {!activity.running && (
        <div className="mt-1 flex items-center justify-between gap-2 border-t border-border/50 px-2 pt-2">
          <span className={`truncate text-xs ${failed ? "text-destructive" : "text-muted-foreground"}`}>
            {summaryLine(activity)}
          </span>
          <button
            type="button"
            onClick={() => onOpen(activity)}
            className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            <Maximize2 className="h-3 w-3" /> Details
          </button>
        </div>
      )}
    </div>
  );
}
