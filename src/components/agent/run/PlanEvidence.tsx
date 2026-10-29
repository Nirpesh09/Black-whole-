// ---------------------------------------------------------------------------
// PlanEvidence — the plan the agent actually set out to follow.
//
// In Build mode the agent records its approach with `propose_plan` and keeps
// building; that plan used to be streamed and then thrown away, so the user
// could never see what it intended. This renders it as one quiet line that is
// open while the run works and collapses when it settles, with the design
// direction, pages, files and steps inside.
//
// Renders only from a real `tool-propose_plan` result. An approval-gated plan
// (Plan mode) keeps its own interactive card and is skipped here.
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, ListChecks } from "lucide-react";
import { plansFromParts, type AgentPlan } from "@/components/agent/PlanCard";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

const INK = "var(--run-ink, var(--foreground))";
const MUTED = "var(--run-ink-meta, var(--muted-foreground))";
const FAINT = "var(--muted-foreground)";

function facts(plan: AgentPlan): string[] {
  const rows: string[] = [];
  if (plan.design_direction) rows.push(`Design — ${plan.design_direction}`);
  if (plan.pages?.length) rows.push(`Pages — ${plan.pages.join(", ")}`);
  if (plan.sections?.length) rows.push(`Sections — ${plan.sections.join(", ")}`);
  if (plan.files?.length) rows.push(`Files — ${plan.files.join(", ")}`);
  return rows;
}

export function PlanEvidence({ parts, streaming }: { parts: AnyPart[]; streaming: boolean }) {
  const plan = useMemo(() => {
    const plans = plansFromParts(parts ?? []).filter(({ plan: p }) => p.awaiting_approval !== true);
    return plans.length ? plans[plans.length - 1].plan : null;
  }, [parts]);

  const [open, setOpen] = useState(streaming);
  const [userToggled, setUserToggled] = useState(false);
  const reduceMotion = useReducedMotion();

  // Follow the run: open while it works, pull up when it settles — unless the
  // reader opened or closed it themselves.
  useEffect(() => {
    if (!userToggled) setOpen(streaming);
  }, [streaming, userToggled]);

  if (!plan) return null;

  const rows = facts(plan);
  const steps = plan.steps ?? [];
  const stepCount = steps.length;

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => {
          setUserToggled(true);
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        className="group flex w-full items-center gap-1.5 py-1 text-left"
      >
        <ListChecks className="h-3 w-3 shrink-0" style={{ color: FAINT }} aria-hidden="true" />
        <span className="min-w-0 truncate text-[12px]" style={{ color: MUTED }}>
          Plan · <span style={{ color: INK }}>{plan.title || "Proposed build"}</span>
          {stepCount > 0 && (
            <span className="tabular-nums">
              {" "}
              · {stepCount} step{stepCount === 1 ? "" : "s"}
            </span>
          )}
        </span>
        <motion.span
          animate={{ rotate: open ? 0 : -90 }}
          transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
          className="shrink-0"
          style={{ color: FAINT }}
        >
          <ChevronDown className="h-3 w-3" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div
              className="ml-[5px] space-y-1 border-l py-1 pl-3 text-[12px] leading-5"
              style={{ borderColor: FAINT, color: MUTED }}
            >
              {rows.map((row) => (
                <p key={row} className="min-w-0 break-words">
                  {row}
                </p>
              ))}
              {stepCount > 0 && (
                <ol className="space-y-0.5 pl-4 [list-style:decimal]">
                  {steps.map((step, i) => (
                    <li key={`${i}-${step}`} className="min-w-0 break-words" style={{ color: INK }}>
                      {step}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
