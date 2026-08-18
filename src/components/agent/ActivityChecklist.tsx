import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ChevronDown, ChevronRight, Circle, X, Maximize2 } from "lucide-react";
import { collectActivity, summaryLine, type Activity, type ActivityStep, type AnyPart } from "./activity";
import { Shimmer } from "@/components/ai-elements/shimmer";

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
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="rounded-lg px-1.5 py-1 transition-colors hover:bg-secondary/60"
    >
      <button
        type="button"
        onClick={() => canExpand && setOpen((v) => !v)}
        className="flex w-full items-start gap-2 text-left"
      >
        <span className="mt-[3px] shrink-0">
          {step.status === "running" ? (
            <Circle className="h-3.5 w-3.5 fill-primary/20 text-primary" />
          ) : step.status === "error" ? (
            <X className="h-3.5 w-3.5 text-destructive" />
          ) : (
            <Check className="h-3.5 w-3.5 text-emerald-500" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={`block truncate text-[13px] leading-5 ${
              step.status === "running"
                ? "font-medium text-foreground"
                : step.status === "error"
                  ? "text-destructive"
                  : "text-foreground/75"
            }`}
          >
            {labelFor(step)}
          </span>
          {(step.detail || step.error) && !open && (
            <span className="block truncate text-[11px] leading-4 text-muted-foreground">
              {step.error ?? step.detail}
            </span>
          )}
        </span>
        {canExpand &&
          (open ? (
            <ChevronDown className="mt-1 h-3 w-3 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="mt-1 h-3 w-3 shrink-0 text-muted-foreground" />
          ))}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden pl-5"
          >
            {step.error && <p className="py-0.5 text-[11px] text-destructive">{step.error}</p>}
            <ul className="space-y-0.5 py-0.5">
              {items.map((it) => (
                <li key={it} className="truncate font-mono text-[10px] text-muted-foreground">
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
  const active = [...activity.steps].reverse().find((step) => step.status === "running");
  const completed = activity.steps.filter((step) => step.status !== "running").length;
  const [open, setOpen] = useState(false);

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-muted/40"
      >
        {activity.running ? (
          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-primary" />
        ) : failed ? (
          <X className="h-3.5 w-3.5 shrink-0 text-destructive" />
        ) : (
          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
        )}
        <span className="min-w-0 flex-1 truncate text-xs font-medium">
          {activity.running ? (
            <Shimmer>{active?.label ?? "Working"}</Shimmer>
          ) : (
            summaryLine(activity)
          )}
        </span>
        <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
          {completed}/{activity.steps.length}
        </span>
        {open ? (
          <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
        )}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-border/60"
          >
            <ul className="space-y-0 px-1.5 py-1">
              {activity.steps.map((step) => (
                <Row key={step.key} step={step} />
              ))}
            </ul>
            <div className="flex justify-end border-t border-border/50 px-2 py-1.5">
              <button
                type="button"
                onClick={() => onOpen(activity)}
                className="flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                <Maximize2 className="h-3 w-3" /> Full activity
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

