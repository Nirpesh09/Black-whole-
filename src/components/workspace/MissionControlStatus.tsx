import type { CSSProperties } from "react";
import { missionPhaseLabel, PHASE_HUE, type AgentPhase } from "@/lib/agent-phase";
import "./mission-control.css";

type Props = { busy: boolean; phase?: AgentPhase; delegating?: boolean };

export function MissionControlStatus({ busy, phase, delegating }: Props) {
  const label = !busy
    ? "Idle"
    : delegating
      ? "Delegating"
      : phase
        ? missionPhaseLabel(phase)
        : "Working";
  const accent = busy && !delegating && phase ? PHASE_HUE[phase] : "#a78bfa";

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
