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

export function PlanCard({
  plan,
  disabled,
  onApprove,
  onEdit,
  interactive = plan.awaiting_approval === true,
}: {
  plan: AgentPlan;
  disabled?: boolean;
  onApprove: (plan: AgentPlan) => void;
  onEdit: (plan: AgentPlan, change: string) => void;
  /** Build mode shows the plan as evidence; plan mode keeps the controls. */
  interactive?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [change, setChange] = useState("");

  const rows: string[] = [];
  if (plan.design_direction) rows.push(`Design — ${plan.design_direction}`);
  if (plan.pages?.length) rows.push(`Pages — ${plan.pages.join(", ")}`);
  if (plan.sections?.length) rows.push(`Sections — ${plan.sections.join(", ")}`);
  if (plan.files?.length) rows.push(`Files — ${plan.files.join(", ")}`);

  return (
    <div className="space-y-1.5">
      <p className={`text-[13.5px] font-semibold ${interactive ? "agent-live-glow" : ""} ${INK}`}>
        {plan.title || "Proposed build"}
      </p>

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

      {editing && interactive ? (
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
      ) : interactive ? (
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

/** The newest plan that is still waiting for the user to approve it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function latestPendingPlan(messages: { parts?: any[] }[]): AgentPlan | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const plans = plansFromParts((messages[i]?.parts ?? []) as any[]);
    const pending = [...plans].reverse().find(({ plan }) => plan.awaiting_approval);
    if (pending) return pending.plan;
    if (plans.length) return null;
  }
  return null;
}

export function approvalMessage(plan: AgentPlan): string {
  return `Approved — build this plan exactly as proposed:\n${JSON.stringify(plan)}`;
}

export function editMessage(plan: AgentPlan, change: string): string {
  return `Change the plan before building: ${change}\n\nPrevious plan: ${JSON.stringify(plan)}`;
}
