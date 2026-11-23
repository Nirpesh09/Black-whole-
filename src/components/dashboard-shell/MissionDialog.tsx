import { X } from "lucide-react";
import type { MissionConfig, MissionEffort, MissionType } from "./useSlashCommands";
import { cn } from "@/lib/utils";

const TYPES: { id: MissionType; label: string; desc: string }[] = [
  {
    id: "explore",
    label: "Explore",
    desc: "Investigate and report back, changing nothing.",
  },
  {
    id: "commit",
    label: "Commit",
    desc: "Do the work and commit locally, never push.",
  },
  {
    id: "merge-pr",
    label: "Merge PR",
    desc: "All the way to a merged pull request.",
  },
  { id: "custom", label: "Custom", desc: "Keep working toward the goal until it is done." },
];

const EFFORTS: MissionEffort[] = ["Low", "Medium", "High", "Xhigh", "Max"];

/**
 * Mission configuration dialog (Code mode only). Pick a mission type and an
 * effort level; the choice becomes the /mission chip on the prompt bar, and
 * its instructions are prepended to the message when it is sent. Removing
 * the chip restores the normal bar.
 */
export function MissionDialog({
  open,
  config,
  onChange,
  onClose,
}: {
  open: boolean;
  config: MissionConfig;
  onChange: (c: MissionConfig) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-label="Mission configuration"
        className="w-full max-w-md rounded-2xl border border-border bg-popover p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">Mission configuration</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mission configuration"
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-sm text-muted-foreground">
          The agent keeps working toward this goal instead of stopping after one reply.
        </p>

        <div className="mt-5 space-y-2">
          {TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChange({ ...config, type: t.id })}
              aria-pressed={config.type === t.id}
              className={cn(
                "flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
                config.type === t.id
                  ? "border-foreground/30 bg-muted"
                  : "border-border hover:border-foreground/40",
              )}
            >
              <span
                className={cn(
                  "mt-1 h-3.5 w-3.5 shrink-0 rounded-full border",
                  config.type === t.id ? "border-white bg-white" : "border-zinc-500",
                )}
              />
              <span>
                <span className="block text-sm font-semibold text-foreground">{t.label}</span>
                <span className="mt-0.5 block text-[13px] text-muted-foreground">{t.desc}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="mt-5">
          <p className="text-sm font-medium text-foreground">Mission effort</p>
          <div className="mt-2 flex gap-1.5" role="radiogroup" aria-label="Mission effort">
            {EFFORTS.map((effort) => (
              <button
                key={effort}
                type="button"
                role="radio"
                aria-checked={config.effort === effort}
                onClick={() => onChange({ ...config, effort })}
                className={cn(
                  "flex-1 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors",
                  config.effort === effort
                    ? "border-white bg-foreground text-background"
                    : "border-foreground/30 text-muted-foreground hover:border-foreground/40 hover:text-foreground",
                )}
              >
                {effort}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-lg bg-white py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90"
        >
          Done
        </button>
      </div>
    </div>
  );
}
