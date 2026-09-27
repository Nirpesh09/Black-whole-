import { useState } from "react";
import { Check, Pencil, Layers, FileCode2, Palette } from "lucide-react";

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


/**
 * The plan card the agent streams before it writes any code. Nothing is built
 * until the user presses "Approve & build" — the button sends a real message
 * back into the same chat, so approval lives in the transcript.
 */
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

  const Row = ({
    icon,
    label,
    value,
  }: {
    icon: React.ReactNode;
    label: string;
    value?: string;
  }) =>
    value ? (
      <div className="flex gap-2.5 px-4 py-2 text-xs">
        <span className="mt-0.5 shrink-0 text-muted-foreground">{icon}</span>
        <span className="w-28 shrink-0 font-medium text-muted-foreground">{label}</span>
        <span className="min-w-0 flex-1 text-foreground">{value}</span>
      </div>
    ) : null;

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-border/70 bg-card/70">
      <div className="border-b border-border/60 px-4 py-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {interactive ? "Action plan" : "Action plan · active"}
        </p>
        <p className="text-sm font-semibold text-foreground">{plan.title || "Proposed build"}</p>
      </div>

      <div className="divide-y divide-border/40">
        <Row icon={<Palette className="h-3.5 w-3.5" />} label="Design" value={plan.design_direction} />
        <Row icon={<Layers className="h-3.5 w-3.5" />} label="Pages" value={plan.pages?.join(", ")} />
        <Row
          icon={<Layers className="h-3.5 w-3.5" />}
          label="Sections"
          value={plan.sections?.join(", ")}
        />
        <Row
          icon={<FileCode2 className="h-3.5 w-3.5" />}
          label="Files"
          value={plan.files?.join(", ")}
        />
      </div>

      {plan.steps?.length ? (
        <ol className="space-y-1 border-t border-border/40 px-4 py-2.5 text-xs text-muted-foreground">
          {plan.steps.map((s, i) => (
            <li key={i}>
              {i + 1}. {s}
            </li>
          ))}
        </ol>
      ) : null}

      {editing && interactive ? (
        <div className="border-t border-border/60 p-3">
          <textarea
            autoFocus
            rows={2}
            value={change}
            onChange={(e) => setChange(e.target.value)}
            placeholder="What should change in this plan?"
            className="w-full resize-none rounded-lg border border-border/70 bg-background px-3 py-2 text-xs outline-none"
          />
          <div className="mt-2 flex gap-2">
            <button
              disabled={!change.trim() || disabled}
              onClick={() => {
                onEdit(plan, change.trim());
                setEditing(false);
                setChange("");
              }}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40"
            >
              Update plan
            </button>
            <button
              onClick={() => setEditing(false)}
              className="rounded-lg border border-border/70 px-3 py-1.5 text-xs"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : interactive ? (
        <div className="flex flex-wrap gap-2 border-t border-border/60 p-3">
          <button
            disabled={disabled}
            onClick={() => onApprove(plan)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40"
          >
            <Check className="h-3.5 w-3.5" />
            Approve &amp; build
          </button>
          <button
            disabled={disabled}
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 px-3 py-1.5 text-xs disabled:opacity-40"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit plan
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 border-t border-border/60 px-4 py-2.5 text-[11px] text-muted-foreground">
          <Check className="h-3.5 w-3.5 text-emerald-500" />
          Following this plan and reporting each verified step below.
        </div>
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
