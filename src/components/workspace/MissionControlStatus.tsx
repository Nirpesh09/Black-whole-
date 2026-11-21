import { useEffect, useState, type CSSProperties } from "react";
import { Check, CircleAlert, Minus, Pause } from "lucide-react";
import { missionPhaseLabel, type AgentPhase } from "@/lib/agent-phase";
import type { MissionRunOutcome } from "@/lib/mission-run-state";
import type { Activity } from "@/components/agent/activity";
import "./mission-control.css";

export const OUTCOME_LABEL: Record<MissionRunOutcome, string> = {
  awaiting_approval: "Awaiting approval",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

export function missionWaitLabel(step?: string) {
  return step &&
    [
      "Sending request…",
      "Queued",
      "Preparing job",
      "Paused",
      "Reconnecting",
      "Waiting for worker",
      "Loading reply",
    ].includes(step)
    ? step
    : undefined;
}

const OUTCOME_ACCENT: Record<MissionRunOutcome, string> = {
  awaiting_approval: "#eac390",
  completed: "#93c9ab",
  failed: "#ef9b93",
  cancelled: "#a6a4ae",
};

const OUTCOME_ICON = {
  awaiting_approval: Pause,
  completed: Check,
  failed: CircleAlert,
  cancelled: Minus,
};

export function MissionMark({ outcome }: { outcome?: MissionRunOutcome | null }) {
  const Icon = outcome ? OUTCOME_ICON[outcome] : null;
  return (
    <span className="mission-orb" aria-hidden="true">
      <span className="mission-orb-light" />
      <span className="mission-orb-disc" />
      <span className="mission-orb-ring" />
      <span className="mission-orb-center" />
      {Icon && <Icon key={outcome} className="mission-orb-outcome" size={15} strokeWidth={1.75} />}
    </span>
  );
}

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
  const waiting = missionWaitLabel(step);
  const motion = waiting
    ? "waiting"
    : !busy
      ? (outcome ?? "idle")
      : delegating
        ? "delegating"
        : (phase ?? "working");
  const current = tasks.find((task) => task.status === "running");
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
      data-active={busy && !waiting}
      data-motion={motion}
      data-visible={visible}
      style={{ "--mission-accent": accent } as CSSProperties}
    >
      <div className="mission-heading">
        <MissionMark outcome={busy || waiting ? null : outcome} />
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
          <span className="mission-status-label" key={label}>
            {label}
          </span>
        </div>
      </div>
    </section>
  );
}
