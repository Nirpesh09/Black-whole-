import { useEffect, useState, type CSSProperties } from "react";
import { missionPhaseLabel, PHASE_HUE, type AgentPhase } from "@/lib/agent-phase";
import type { MissionRunOutcome } from "@/lib/mission-run-state";
import type { Activity } from "@/components/agent/activity";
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
  tasks?: Activity["tasks"];
  step?: string;
};

export function MissionControlStatus({
  busy,
  phase,
  delegating,
  outcome,
  tasks = [],
  step,
}: Props) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const waiting =
    step &&
    ["Queued", "Preparing job", "Paused", "Reconnecting", "Waiting for worker"].includes(step);
  const current = tasks.find((task) => task.status === "running");
  const closed = tasks.filter((task) => task.status === "done").length;
  const label = !busy
    ? outcome
      ? OUTCOME_LABEL[outcome]
      : "Idle"
    : waiting
      ? step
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
      data-active={visible && busy && !waiting}
      data-planning={Boolean(visible && busy && !waiting && phase === "plan")}
      data-delegating={Boolean(visible && busy && !waiting && delegating)}
      style={{ "--mission-accent": busy && !waiting ? "#f29e64" : accent } as CSSProperties}
    >
      <div className="mission-heading">
        <span className="mission-orb" aria-hidden="true">
          <i />
          <b />
        </span>
        <div>
          <p className="mission-brand">Black Whole</p>
          <h2 className="mission-control-title">Mission Control</h2>
        </div>
      </div>
      {busy && current && (
        <p className="mission-task" title={current.title}>
          {current.title}
        </p>
      )}
      <div className="mission-readout">
        {tasks.length > 0 && (
          <span className="mission-count">
            {closed}/{tasks.length} tasks done
          </span>
        )}
        <div className="mission-control-status" role="status">
          <span aria-hidden="true" />
          {label}
        </div>
      </div>
    </section>
  );
}
