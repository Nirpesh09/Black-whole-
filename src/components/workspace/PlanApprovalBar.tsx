import { useState } from "react";
import {
  PlanDetails,
  type AgentPlan,
} from "@/components/agent/PlanCard";

/**
 * Plan approval pop-up — floats ABOVE the prompt bar (same slot as the
 * floating task card) while a plan is waiting for the user.
 *
 * The run that proposed the plan already finished cleanly (a proposed
 * plan is the plan run's deliverable), so this is the decision surface,
 * not an error: Approve builds the plan, Deny ends it cleanly with no
 * run started, Review shows the full plan, Edit lets the user change
 * the plan before approving. The inline card under the plan message
 * offers the same Approve/Edit through the same handlers and the same
 * recorded decision — one source of truth, in PlanCard's decision
 * record — so the two can never disagree.
 */
export function PlanApprovalBar({
  plan,
  disabled,
  onApprove,
  onDeny,
  onEdit,
}: {
  plan: AgentPlan;
  disabled?: boolean;
  onApprove: (plan: AgentPlan) => void;
  onDeny: (plan: AgentPlan) => void;
  onEdit: (plan: AgentPlan, change: string) => void;
}) {
  const [view, setView] = useState<"actions" | "review" | "edit">("actions");
  const [change, setChange] = useState("");

  const counts: string[] = [];
  if (plan.pages?.length) counts.push(`${plan.pages.length} pages`);
  if (plan.files?.length) counts.push(`${plan.files.length} files`);
  if (plan.steps?.length) counts.push(`${plan.steps.length} steps`);

  return (
    <div className="rounded-xl border border-border bg-card p-3 shadow-lg">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wide text-muted-foreground">
            PLAN READY
          </p>
          <p className="truncate text-[13.5px] font-semibold text-foreground">
            {plan.title || "Proposed build"}
          </p>
          {counts.length ? (
            <p className="text-[11.5px] text-muted-foreground">{counts.join(" · ")}</p>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Dismiss"
          disabled={disabled}
          onClick={() => onDeny(plan)}
          className="shrink-0 rounded p-1 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          ✕
        </button>
      </div>

      {view === "review" && (
        <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-border bg-background px-3 py-2">
          <PlanDetails plan={plan} />
        </div>
      )}

      {view === "edit" && (
        <div className="mt-2 space-y-1.5">
          <textarea
            autoFocus
            rows={2}
            value={change}
            onChange={(e) => setChange(e.target.value)}
            placeholder="What should change in this plan?"
            className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none"
          />
          <div className="flex gap-3">
            <button
              type="button"
              disabled={!change.trim() || disabled}
              onClick={() => {
                onEdit(plan, change.trim());
                setChange("");
                setView("actions");
              }}
              className="text-[12.5px] font-medium text-foreground disabled:opacity-40 hover:underline"
            >
              Update plan
            </button>
            <button
              type="button"
              onClick={() => setView("actions")}
              className="text-[12.5px] text-muted-foreground hover:underline"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onApprove(plan)}
          className="rounded-md bg-primary px-3 py-1.5 text-[12.5px] font-semibold text-primary-foreground disabled:opacity-40 hover:opacity-90"
        >
          Approve &amp; build
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onDeny(plan)}
          className="rounded-md border border-border px-3 py-1.5 text-[12.5px] font-medium text-foreground disabled:opacity-40 hover:bg-muted"
        >
          Deny
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setView(view === "review" ? "actions" : "review")}
          className="rounded-md border border-border px-3 py-1.5 text-[12.5px] font-medium text-foreground disabled:opacity-40 hover:bg-muted"
        >
          {view === "review" ? "Hide plan" : "Review"}
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setView(view === "edit" ? "actions" : "edit")}
          className="rounded-md border border-border px-3 py-1.5 text-[12.5px] font-medium text-foreground disabled:opacity-40 hover:bg-muted"
        >
          Edit plan
        </button>
      </div>
    </div>
  );
}
