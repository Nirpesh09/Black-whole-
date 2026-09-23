import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ChevronDown, ChevronRight, Loader2, X } from "lucide-react";
import { collectActivity, type ActivityStep, type AnyPart } from "./activity";
import { StepReasoning } from "./StepReasoning";

/**
 * PHASE 4/5 — the itemised execution checklist.
 *
 * Every row here corresponds to a REAL streamed backend event (`data-step`
 * emitted immediately around the operation, or an AI SDK tool part with its
 * real state). Rows are never synthesised, never pre-scripted and never
 * removed: the list grows top-to-bottom and stays as the run's real history.
 *
 * Multi-file operations (reading / writing project files) collapse into one
 * parent row whose children are the real individual file paths.
 */

const PAST: Record<string, string> = {
  "Scoring the brief": "Brief scored",
  "Enhancing the brief": "Brief enhanced",
  "Analysing the brief": "Brief analysed",
  "Writing the build plan": "Task planned",
  "Searching the web": "Web searched",
  "Searching": "Search completed",
  "Opening in browser": "Page opened",
  "Analysing the reference": "Reference analysed",
  "Checking site status": "Site status checked",
  "Listing project files": "Project files listed",
  "Reading file": "File read",
  "Reading files": "Files read",
  "Reading project files": "Files read",
  "Writing files": "Files written",
  "Writing the site": "Site written",
  "Verifying assets and links": "Assets and links verified",
  "Verifying the build": "Build verified",
  "Reviewing the build": "Build reviewed",
  "Modifying database": "Database updated",
  "Saving preview": "Preview saved",
  "Saved checkpoint": "Checkpoint saved",
  "Drafting with the base model": "Draft completed",
  "Refining with Codestral": "Refinement completed",
};

const GROUP_LABEL: Record<"read" | "write", string> = {
  read: "Reading files",
  write: "Writing files",
};

function labelFor(label: string, status: ActivityStep["status"]) {
  if (status === "running") return label;
  return PAST[label] ?? label;
}

function StatusIcon({ status, small }: { status: ActivityStep["status"]; small?: boolean }) {
  const size = small ? "h-3 w-3" : "h-3.5 w-3.5";
  if (status === "running")
    return (
      <span className="relative inline-flex">
        <motion.span
          className="absolute inset-[-4px] rounded-full bg-amber-400/50"
          style={{ filter: "blur(4px)" }}
          animate={{ opacity: [0.25, 0.65, 0.25], scale: [0.85, 1.08, 0.85] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
        />
        <Loader2 className={`${size} relative animate-spin text-amber-500`} aria-label="In progress" />
      </span>
    );
  if (status === "error") return <X className={`${size} text-destructive`} aria-label="Failed" />;
  return <Check className={`${size} text-emerald-500`} aria-label="Completed" />;
}

function Ellipsis() {
  return (
    <span className="ml-0.5 inline-flex">
      {[0, 0.15, 0.3].map((d) => (
        <motion.span
          key={d}
          animate={{ opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 1.1, repeat: Infinity, delay: d, ease: "easeInOut" }}
        >
          .
        </motion.span>
      ))}
    </span>
  );
}

type Node = {
  key: string;
  label: string;
  detail?: string;
  error?: string;
  status: ActivityStep["status"];
  children: ActivityStep[];
  /** The real underlying step, when this node isn't a file group — carries
   *  its real input/output so the row can be opened to show why. */
  step?: ActivityStep;
};

/** Fold the real steps into rows, grouping real per-file sub-operations. */
function toNodes(steps: ActivityStep[]): Node[] {
  const nodes: Node[] = [];
  const groupIndex = new Map<string, number>();

  for (const step of steps) {
    if (step.group) {
      const at = groupIndex.get(step.group);
      if (at === undefined) {
        groupIndex.set(step.group, nodes.length);
        nodes.push({
          key: `group:${step.group}`,
          label: step.path ? GROUP_LABEL[step.group] : step.label,
          detail: step.path ? undefined : step.detail,
          error: step.error,
          status: step.status,
          children: step.path ? [step] : [],
        });
        continue;
      }
      const node = nodes[at];
      if (step.path) {
        const existing = node.children.findIndex((c) => c.path === step.path);
        if (existing >= 0) node.children[existing] = step;
        else node.children.push(step);
      } else {
        // Parent lifecycle event for this group (running -> done/error).
        node.label = step.label;
        node.detail = step.detail;
        node.error = step.error;
        node.status = step.status;
      }
      if (node.children.some((c) => c.status === "running")) node.status = "running";
      if (node.children.some((c) => c.status === "error")) node.status = "error";
      continue;
    }
    nodes.push({
      key: step.key,
      label: step.label,
      detail: step.detail,
      error: step.error,
      status: step.status,
      children: [],
      step,
    });
  }
  return nodes;
}

/** Does this step carry any real payload worth opening on click? */
function hasReasoning(step?: ActivityStep) {
  if (!step) return false;
  const input = step.input as Record<string, unknown> | undefined;
  const output = step.output as Record<string, unknown> | undefined;
  return Boolean((input && Object.keys(input).length) || (output && Object.keys(output).length));
}

function Row({ node }: { node: Node }) {
  const [open, setOpen] = useState(false);
  const hasFiles = node.children.length > 0;
  const hasWhy = !hasFiles && hasReasoning(node.step);
  const expandable = hasFiles || hasWhy;
  // Auto-collapse once the parent finishes; still re-expandable at any time.
  const expanded = hasFiles && (open || node.status === "running");
  const whyOpen = hasWhy && open;

  return (
    <li className="py-[3px]">
      <div className="flex items-start gap-2">
        <span className="mt-[3px] shrink-0">
          <StatusIcon status={node.status} />
        </span>
        <button
          type="button"
          onClick={() => expandable && setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-start gap-1.5 text-left"
        >
          <span className="min-w-0 flex-1">
            <span
              className={`block truncate text-[13px] leading-5 ${
                node.status === "running"
                  ? "font-medium text-foreground"
                  : node.status === "error"
                    ? "text-destructive"
                    : "text-foreground/80"
              }`}
            >
              {labelFor(node.label, node.status)}
              {node.status === "running" && <Ellipsis />}
            </span>
            {(node.error ?? node.detail) && (
              <span
                className={`block truncate text-[11px] leading-4 ${
                  node.error ? "text-destructive/90" : "text-muted-foreground"
                }`}
                title={node.error ?? node.detail}
              >
                {node.error ?? node.detail}
              </span>
            )}
          </span>
          {expandable &&
            ((expanded || whyOpen) ? (
              <ChevronDown className="mt-1 h-3 w-3 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="mt-1 h-3 w-3 shrink-0 text-muted-foreground" />
            ))}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {whyOpen && node.step && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden pl-[22px]"
          >
            <div className="mt-1 rounded-lg border border-border/50 bg-card/40 px-2.5 py-1.5">
              <StepReasoning step={node.step} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden pl-[22px]"
          >
            {node.children.map((child) => (
              <li key={child.key} className="flex items-center gap-2 py-[2px]">
                <StatusIcon status={child.status} small />
                <span
                  className={`truncate font-mono text-[11px] ${
                    child.status === "error" ? "text-destructive" : "text-muted-foreground"
                  }`}
                  title={child.error ?? child.path}
                >
                  {child.path}
                </span>
                {child.detail && !child.error && (
                  <span className="shrink-0 text-[10px] text-muted-foreground/70">
                    {child.detail}
                  </span>
                )}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </li>
  );
}

export function ExecutionChecklist({
  parts,
  streaming,
}: {
  parts: AnyPart[];
  streaming: boolean;
}) {
  const activity = collectActivity(parts, streaming);
  if (!activity.steps.length) return null;
  const nodes = toNodes(activity.steps);

  return (
    <motion.ul
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="space-y-0 border-l border-border/60 pl-3"
    >
      {nodes.map((node) => (
        <Row key={node.key} node={node} />
      ))}
    </motion.ul>
  );
}
