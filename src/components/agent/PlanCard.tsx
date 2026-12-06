import { useState } from "react";

/**
 * The agent's plan, rendered as PLAIN TEXT — no card, no borders, no chrome.
 * The plan text breathes with the same glow the live run uses while it waits
 * for approval. Approval still sends a real message back into the same chat,
 * so the decision lives in the transcript.
 */

export type AgentPlan = {
  title?: string;
  design_direction?: string;
  pages?: string[];
  sections?: string[];
  files?: string[];
  steps?: string[];
  approved?: boolean;
  /** True when the plan came from Plan mode and no code was written yet. */
  awaiting_approval?: boolean;
};

const INK = "text-[#0A0A0A]";
const INK_META = "text-slate-700";

/** The plan itself, no buttons: title, design, pages, sections, files, steps. Shared by the inline card and the approval pop-up above the prompt bar, so both always show the same plan. */
export function PlanDetails({ plan }: { plan: AgentPlan }) {
  const rows: string[] = [];
  if (plan.design_direction) rows.push(`Design — ${plan.design_direction}`);
  if (plan.pages?.length) rows.push(`Pages — ${plan.pages.join(", ")}`);
  if (plan.sections?.length) rows.push(`Sections — ${plan.sections.join(", ")}`);
  if (plan.files?.length) rows.push(`Files — ${plan.files.join(", ")}`);

  return (
    <div className="space-y-1.5">
      <p className={`text-[13.5px] font-semibold ${INK}`}>{plan.title || "Proposed build"}</p>

      {rows.map((row) => (
        <p key={row} className={`text-[13px] leading-5 ${INK}`}>
          {row}
        </p>
      ))}

      {plan.steps?.length ? (
        <div className="space-y-0.5">
          {plan.steps.map((s, i) => (
            <p key={i} className={`text-[12.5px] leading-5 ${INK_META}`}>
              {i + 1}. {s}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function PlanCard({
  plan,
  disabled,
  onApprove,
  onEdit,
  decision,
  interactive = plan.awaiting_approval === true,
}: {
  plan: AgentPlan;
  disabled?: boolean;
  onApprove: (plan: AgentPlan) => void;
  onEdit: (plan: AgentPlan, change: string) => void;
  /** What the user already decided about this plan, if anything. A decided plan goes quiet everywhere — inline card and pop-up alike. */
  decision?: PlanDecision | null;
  /** Build mode shows the plan as evidence; plan mode keeps the controls. */
  interactive?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [change, setChange] = useState("");
  const isInteractive = interactive && !decision;

  return (
    <div className="space-y-1.5">
      <div className={isInteractive ? "agent-live-glow" : ""}>
        <PlanDetails plan={plan} />
      </div>

      {editing && isInteractive ? (
        <div className="space-y-1.5">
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
              disabled={!change.trim() || disabled}
              onClick={() => {
                onEdit(plan, change.trim());
                setEditing(false);
                setChange("");
              }}
              className={`text-[12.5px] font-medium ${INK} disabled:opacity-40 hover:underline`}
            >
              Update plan
            </button>
            <button
              onClick={() => setEditing(false)}
              className={`text-[12.5px] ${INK_META} hover:underline`}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : isInteractive ? (
        <div className="flex flex-wrap gap-4 pt-0.5">
          <button
            disabled={disabled}
            onClick={() => onApprove(plan)}
            className={`text-[12.5px] font-semibold ${INK} disabled:opacity-40 hover:underline`}
          >
            Approve &amp; build
          </button>
          <button
            disabled={disabled}
            onClick={() => setEditing(true)}
            className={`text-[12.5px] ${INK_META} disabled:opacity-40 hover:underline`}
          >
            Edit plan
          </button>
        </div>
      ) : decision === "denied" ? (
        <p className={`text-[11.5px] ${INK_META}`}>
          Plan declined — tell the agent what to do instead.
        </p>
      ) : (
        <p className={`text-[11.5px] ${INK_META}`}>
          Following this plan and reporting each verified step below.
        </p>
      )}
    </div>
  );
}

/** Extracts every proposed plan from a message's tool parts. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function plansFromParts(parts: any[]): { key: string; plan: AgentPlan }[] {
  const out: { key: string; plan: AgentPlan }[] = [];
  for (const p of parts ?? []) {
    if (p?.type !== "tool-propose_plan" || p.state !== "output-available") continue;
    const plan = p.output?.plan as AgentPlan | undefined;
    if (plan) out.push({ key: p.toolCallId ?? String(out.length), plan });
  }
  return out;
}

/** The newest plan that is still waiting for the user to approve it, with its key (the tool call id — stable across reloads, so a decision about this plan can be recorded against it). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function latestPendingPlanEntry(messages: { parts?: any[] }[]): {
  key: string;
  plan: AgentPlan;
} | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const plans = plansFromParts((messages[i]?.parts ?? []) as any[]);
    const pending = [...plans].reverse().find(({ plan }) => plan.awaiting_approval);
    if (pending) return pending;
    if (plans.length) return null;
  }
  return null;
}

/** The newest plan that is still waiting for the user to approve it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function latestPendingPlan(messages: { parts?: any[] }[]): AgentPlan | null {
  return latestPendingPlanEntry(messages)?.plan ?? null;
}

// ─── Plan decisions ─────────────────────────────────────────────────────────
// Approve / Deny are decided once per plan, in two places at once: the
// inline card under the plan message and the approval pop-up above the
// prompt bar. Both read the same record, so a decided plan goes quiet
// everywhere. A decision is NOT a chat message (Deny must not start a
// new run — the plan run already finished cleanly), so it is recorded
// here, in localStorage, keyed by project + plan. A reload must not
// resurrect a denied plan's pop-up, and an approved plan must not offer
// "Approve & build" a second time (that would start a duplicate build).
export type PlanDecision = "approved" | "denied";

export function planDecisionKey(projectId: string, planKey: string): string {
  return `warp:plan-decision:${projectId}:${planKey}`;
}

export function readPlanDecision(
  projectId: string,
  planKey: string,
): PlanDecision | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const v = localStorage.getItem(planDecisionKey(projectId, planKey));
    return v === "approved" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

export function writePlanDecision(
  projectId: string,
  planKey: string,
  decision: PlanDecision,
): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(planDecisionKey(projectId, planKey), decision);
  } catch {
    // Decision persistence is best-effort: a denied plan whose record
    // could not be written shows its pop-up again, which is annoying
    // but never starts a run or loses work.
  }
}

/** Every decision recorded for one project, keyed by plan key. */
export function loadPlanDecisions(projectId: string): Record<string, PlanDecision> {
  const out: Record<string, PlanDecision> = {};
  try {
    if (typeof localStorage === "undefined") return out;
    const prefix = `warp:plan-decision:${projectId}:`;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(prefix)) continue;
      const v = localStorage.getItem(k);
      if (v === "approved" || v === "denied") out[k.slice(prefix.length)] = v;
    }
  } catch {
    // Best-effort, as above.
  }
  return out;
}

export function approvalMessage(plan: AgentPlan): string {
  return `Approved — build this plan exactly as proposed:\n${JSON.stringify(plan)}`;
}

export function editMessage(plan: AgentPlan, change: string): string {
  return `Change the plan before building: ${change}\n\nPrevious plan: ${JSON.stringify(plan)}`;
}
