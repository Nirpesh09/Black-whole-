import { useEffect, useState, type CSSProperties } from "react";
import { missionPhaseLabel, type AgentPhase } from "@/lib/agent-phase";
import type { MissionRunOutcome } from "@/lib/mission-run-state";
import type { Activity } from "@/components/agent/activity";
import { StudioSignal } from "./StudioSignal";
import { missionWaitLabel, OUTCOME_LABEL, studioSignalShape } from "./studio-motion";
import "./mission-control.css";

const OUTCOME_ACCENT: Record<MissionRunOutcome, string> = {
  awaiting_approval: "#eac390",
  completed: "#93c9ab",
  failed: "#ef9b93",
  cancelled: "#a6a4ae",
};

type Props = {
  busy: boolean;
  phase?: AgentPhase;
  delegating?: boolean;
  outcome?: MissionRunOutcome | null;
  tasks?: Activity["tasks"];
  step?: string;
  tool?: string;
};

export function MissionControlStatus({
  busy,
  phase,
  delegating,
  outcome,
  tasks = [],
  step,
  tool,
}: Props) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const waiting = missionWaitLabel(step);
  const current = tasks.find((task) => task.status === "running");
  const active = busy && !waiting && Boolean(phase || tool || delegating || current);
  const shape = studioSignalShape({
    waiting,
    outcome: busy ? null : outcome,
    phase: active ? phase : undefined,
    tool: active ? tool : undefined,
    delegating: active && delegating,
  });
  const motion = waiting
    ? "waiting"
    : !busy
      ? (outcome ?? "idle")
      : delegating
        ? "delegating"
        : (phase ?? "working");
  const closed = tasks.filter((task) => task.status === "done").length;
  const label =
    waiting ??
    (!busy
      ? outcome
        ? OUTCOME_LABEL[outcome]
        : "Idle"
      : delegating
        ? "Delegating"
        : phase
          ? missionPhaseLabel(phase)
          : "Working");
  const accent =
    motion === "waiting"
      ? "#b6a497"
      : !busy && outcome
        ? OUTCOME_ACCENT[outcome]
        : motion === "verify"
          ? "#c4ca99"
          : motion === "debug"
            ? "#efa487"
            : "#ffc095";

  return (
    <section
      aria-label="Black Whole Mission Control"
      className="mission-control"
      data-motion={motion}
      data-visible={visible}
      style={{ "--mission-accent": accent } as CSSProperties}
    >
      <div className="mission-heading">
        <StudioSignal shape={shape} active={active} />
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
          <span>{label}</span>
        </div>
      </div>
    </section>
  );
}
