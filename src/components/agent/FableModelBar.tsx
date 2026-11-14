import { useCallback, useEffect, useState } from "react";
import { FABLE_OPTIONS, fableLabel, isFableModelId, type FableSelection } from "@/lib/fable-models";
import type { FableAccess } from "@/components/agent/FablePicker";

export type FableWorkspaceScope = "superagent" | "code";

function storageKey(scope: FableWorkspaceScope): string {
  return `bw-fable-selection-${scope}`;
}

/**
 * Per-workspace Fable selection that actually sticks: the pick survives
 * thread switches, project switches and reloads (localStorage, one key
 * per workspace, so Superagent and Code keep independent picks). The
 * server still re-checks Ultra access and the monthly cap on every send,
 * so a stored pick can never grant Fable to someone who lost access.
 */
export function useFableSelection(scope: FableWorkspaceScope): [
  FableSelection,
  (model: FableSelection) => void,
] {
  const [model, setModelState] = useState<FableSelection>("auto");
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey(scope));
      if (raw === "auto" || isFableModelId(raw)) setModelState(raw);
    } catch {
      /* storage unavailable — selection just does not persist */
    }
  }, [scope]);
  const setModel = useCallback(
    (next: FableSelection) => {
      setModelState(next);
      try {
        window.localStorage.setItem(storageKey(scope), next);
      } catch {
        /* storage unavailable — selection just does not persist */
      }
    },
    [scope],
  );
  return [model, setModel];
}

/**
 * Section-level Fable control — one per workspace, in the workspace
 * header, never buried in the prompt bar. Renders NOTHING for
 * non-Ultra/non-staff users (same gate as the old prompt-bar picker:
 * fableAccess.show). When a Fable model is picked, the active model is
 * shown plainly next to the select, so the selection is visible on every
 * send — and the send really does run only on that model (the transport
 * and build-chat body send it, the router serves chain [picked]).
 */
export function FableModelBar({
  label,
  fableAccess,
  fableModel,
  onFableModelChange,
}: {
  /** Workspace name shown on the left ("Superagent" / "Code"). */
  label: string;
  fableAccess: FableAccess;
  fableModel: FableSelection;
  onFableModelChange: (model: FableSelection) => void;
}) {
  if (!fableAccess.show) return null;
  const picked = fableModel !== "auto" && !fableAccess.disabled;
  return (
    <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
      <span className="min-w-0 truncate text-[13px] font-medium text-muted-foreground">
        {label}
      </span>
      <div className="flex min-w-0 shrink-0 items-center gap-2">
        {picked && (
          <span className="hidden truncate text-[11px] text-foreground sm:block">
            Running on {fableLabel(fableModel)}
          </span>
        )}
        <label
          className="flex h-8 shrink-0 items-center gap-1.5 border border-border/70 bg-muted/60 px-2"
          title="Ultra only — pick a Fable model, or Auto for the normal agent"
        >
          <span className="text-[11px] font-medium text-muted-foreground">Fable</span>
          <select
            aria-label="Fable model"
            value={fableModel}
            disabled={fableAccess.disabled}
            onChange={(event) =>
              onFableModelChange(event.target.value as FableSelection)
            }
            className="h-7 max-w-56 bg-transparent text-[12.5px] font-medium text-foreground focus:outline-none disabled:cursor-not-allowed disabled:text-foreground/40"
          >
            {FABLE_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {fableAccess.note && (
          <span
            className="max-w-56 truncate text-[11px] text-muted-foreground"
            title={fableAccess.note}
          >
            {fableAccess.note}
          </span>
        )}
      </div>
    </div>
  );
}
