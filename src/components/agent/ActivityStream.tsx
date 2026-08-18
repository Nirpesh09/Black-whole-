import { motion, AnimatePresence } from "framer-motion";
import { Check, X } from "lucide-react";
import { collectActivity, type Activity, type ActivityStep, type AnyPart } from "./activity";
import { BreathingGlow } from "./ActivityBox";

/**
 * ActivityStream — a single-layer, top-to-bottom stream of REAL agent steps.
 *
 * Each streamed step renders as one row: a live 4K breathing glow while it runs
 * (green check / red cross once the server reports the result), the action
 * title, and a one-line description built from the step's real input/output.
 * A connector line grows downward between rows so the next effect visibly
 * "comes down" as the run progresses. Nothing is simulated.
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

function titleFor(step: ActivityStep) {
  return step.status === "running" ? step.label : (PAST[step.label] ?? step.label);
}

/** One short, real description of what this step is doing / did. */
function describe(step: ActivityStep): string | undefined {
  if (step.error) return step.error;
  const out = step.output as
    | {
        files?: { path?: string }[];
        results?: { url?: string; title?: string }[];
        path?: string;
        title?: string;
        summary?: string;
      }
    | undefined;

  if (out?.files?.length) {
    const paths = out.files.map((f) => f?.path).filter(Boolean) as string[];
    return paths.slice(0, 3).join(", ") + (paths.length > 3 ? ` +${paths.length - 3} more` : "");
  }
  if (out?.results?.length) {
    const titles = out.results.map((r) => r.title ?? r.url).filter(Boolean) as string[];
    return titles.slice(0, 2).join(" · ");
  }
  return step.detail;
}

function StreamRow({ step, last }: { step: ActivityStep; last: boolean }) {
  const running = step.status === "running";
  const desc = describe(step);

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="relative flex gap-3 pb-3 last:pb-0"
    >
      {/* Marker + connector */}
      <div className="relative flex w-6 shrink-0 flex-col items-center">
        <span className="grid h-6 w-6 place-items-center">
          {running ? (
            <BreathingGlow size={18} />
          ) : step.status === "error" ? (
            <span className="grid h-4 w-4 place-items-center rounded-full bg-destructive/10">
              <X className="h-3 w-3 text-destructive" />
            </span>
          ) : (
            <motion.span
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 20 }}
              className="grid h-4 w-4 place-items-center rounded-full bg-emerald-500/12"
            >
              <Check className="h-3 w-3 text-emerald-500" />
            </motion.span>
          )}
        </span>
        {!last && (
          <motion.span
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            style={{ transformOrigin: "top" }}
            className="mt-1 w-px flex-1 bg-gradient-to-b from-border to-transparent"
          />
        )}
      </div>

      {/* Title + one-line real description */}
      <div className="min-w-0 flex-1 pt-0.5">
        <p
          className={`truncate text-[13px] leading-5 ${
            running
              ? "font-medium text-foreground"
              : step.status === "error"
                ? "text-destructive"
                : "text-foreground/80"
          }`}
        >
          {titleFor(step)}
          {running && <span className="ml-1 animate-pulse text-muted-foreground">…</span>}
        </p>
        {desc && (
          <p
            className={`truncate text-[11px] leading-4 ${
              step.status === "error" ? "text-destructive/80" : "text-muted-foreground"
            }`}
            title={desc}
          >
            {desc}
          </p>
        )}
      </div>
    </motion.li>
  );
}

export function ActivityStream({
  parts,
  streaming,
  onOpen,
}: {
  parts: AnyPart[];
  streaming: boolean;
  onOpen?: (activity: Activity) => void;
}) {
  const activity = collectActivity(parts, streaming);
  if (!activity.steps.length) return null;

  return (
    <div className="rounded-xl border border-border/70 bg-card/95 px-3 py-2.5 shadow-sm backdrop-blur">
      <ul className="relative">
        <AnimatePresence initial={false}>
          {activity.steps.map((step, i) => (
            <StreamRow key={step.key} step={step} last={i === activity.steps.length - 1} />
          ))}
        </AnimatePresence>
      </ul>
      {!activity.running && onOpen && (
        <button
          type="button"
          onClick={() => onOpen(activity)}
          className="mt-1 text-[11px] font-medium text-primary hover:underline"
        >
          Full activity
        </button>
      )}
    </div>
  );
}
