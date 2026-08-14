import { Check, X, Palette, Layers, FileCode2, ListOrdered } from "lucide-react";
import type { AgentPlan } from "./PlanCard";

function Section({
  icon,
  title,
  items,
}: {
  icon: React.ReactNode;
  title: string;
  items?: string[];
}) {
  if (!items?.length) return null;
  return (
    <section className="rounded-2xl border border-border/60 bg-card/70 p-5">
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <span className="text-muted-foreground">{icon}</span>
        {title}
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {items.map((item, i) => (
          <li
            key={`${item}-${i}`}
            className="rounded-xl border border-border/50 bg-background/60 px-3 py-2 text-sm text-foreground"
          >
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The full plan, rendered large in the preview pane. */
export function PlanPanel({
  plan,
  disabled,
  onApprove,
  onClose,
}: {
  plan: AgentPlan;
  disabled?: boolean;
  onApprove: () => void;
  onClose: () => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex shrink-0 items-center justify-between border-b border-border/60 px-5 py-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Plan {plan.awaiting_approval ? "— awaiting your approval" : ""}
          </p>
          <p className="truncate text-base font-semibold text-foreground">
            {plan.title || "Proposed build"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {plan.awaiting_approval && (
            <button
              onClick={onApprove}
              disabled={disabled}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-cosmic px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              <Check className="h-4 w-4" /> Approve &amp; build
            </button>
          )}
          <button
            onClick={onClose}
            aria-label="Close plan"
            className="grid h-9 w-9 place-items-center rounded-lg border border-border/60 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 cosmic-scroll">
        {plan.design_direction && (
          <section className="rounded-2xl border border-border/60 bg-card/70 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Palette className="h-4 w-4 text-muted-foreground" /> Design direction
            </div>
            <p className="mt-2 text-sm leading-relaxed text-foreground">{plan.design_direction}</p>
          </section>
        )}
        <Section icon={<Layers className="h-4 w-4" />} title="Pages" items={plan.pages} />
        <Section icon={<Layers className="h-4 w-4" />} title="Sections" items={plan.sections} />
        <Section icon={<FileCode2 className="h-4 w-4" />} title="Files" items={plan.files} />

        {plan.steps?.length ? (
          <section className="rounded-2xl border border-border/60 bg-card/70 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <ListOrdered className="h-4 w-4 text-muted-foreground" /> Build steps
            </div>
            <ol className="mt-3 space-y-2">
              {plan.steps.map((s, i) => (
                <li key={i} className="flex gap-3 text-sm text-foreground">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{s}</span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
    </div>
  );
}
