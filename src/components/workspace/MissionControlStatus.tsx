import type { CSSProperties } from "react";
import { missionPhaseLabel, PHASE_HUE, type AgentPhase } from "@/lib/agent-phase";
import type { MissionRunOutcome } from "@/lib/mission-run-state";
import "./mission-control.css";

const OUTCOME_LABEL: Record<MissionRunOutcome, string> = {
  awaiting_approval: "Awaiting approval",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

const OUTCOME_ACCENT: Record<MissionRunOutcome, string> = {
  awaiting_approval: "#fbbf24",
  completed: "#34d399",
  failed: "#fb7185",
  cancelled: "#a1a1aa",
};

type Props = {
  busy: boolean;
  phase?: AgentPhase;
  delegating?: boolean;
  outcome?: MissionRunOutcome | null;
};

export function MissionControlStatus({ busy, phase, delegating, outcome }: Props) {
  const label = !busy
    ? outcome
      ? OUTCOME_LABEL[outcome]
      : "Idle"
    : delegating
      ? "Delegating"
      : phase
        ? missionPhaseLabel(phase)
        : "Working";
  const accent =
    !busy && outcome
      ? OUTCOME_ACCENT[outcome]
      : busy && !delegating && phase
        ? PHASE_HUE[phase]
        : "#a78bfa";

  return (
    <section
      aria-label="Black Whole Mission Control"
      className="mission-control"
      data-active={busy}
      style={{ "--mission-accent": accent } as CSSProperties}
    >
      <h2 className="mission-control-title">
        Black Whole <span>Mission Control</span>
      </h2>
      <div className="mission-control-status" role="status">
        <span className="mission-control-core" aria-hidden="true" />
        {label}
      </div>
    </section>
  );
}
