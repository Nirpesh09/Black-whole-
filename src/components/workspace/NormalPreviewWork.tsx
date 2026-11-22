import { Terminal } from "lucide-react";
import type { Activity } from "@/components/agent/activity";
import { missionPhaseLabel } from "@/lib/agent-phase";
import { missionWaitLabel } from "./MissionControlStatus";
import type { NormalToolAction } from "./NormalRunTimeline";
import "./normal-preview-motion.css";

export function NormalPreviewWork({
  activity,
  step,
  toolAction,
}: {
  activity: Activity | null;
  step?: string;
  toolAction?: NormalToolAction;
}) {
  const waiting = missionWaitLabel(step);
  const current = activity?.steps
    .slice()
    .reverse()
    .find((entry) => entry.status === "running");
  const action = waiting
    ? undefined
    : (toolAction ?? (current && { id: current.key, label: current.label }));
  const phase = activity?.phase?.phase;
  const label = waiting ?? action?.label ?? (phase ? missionPhaseLabel(phase) : "Preview pending");

  return (
    <div className="normal-preview-work">
      <div className="normal-preview-work-window" data-active={Boolean(action)}>
        <div className="normal-preview-work-bezel" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="normal-preview-work-screen">
          {action && (
            <span key={action.id} className="normal-preview-work-trace" aria-hidden="true" />
          )}
          <span className="normal-preview-work-icon" aria-hidden="true">
            <Terminal size={18} strokeWidth={1.55} />
          </span>
          <div className="normal-preview-work-content">
            <p className="normal-preview-work-label" key={label}>
              {label}
            </p>
            <p>Preview will appear after checks pass.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
