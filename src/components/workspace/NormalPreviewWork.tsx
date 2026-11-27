import type { Activity } from "@/components/agent/activity";
import { missionPhaseLabel } from "@/lib/agent-phase";
import { SignalCaption, StudioSignal } from "./StudioSignal";
import {
  missionWaitLabel,
  observeSignalVisibility,
  studioSignalShape,
  type NormalToolAction,
} from "./studio-motion";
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
  const shape = studioSignalShape({
    waiting,
    tool: toolAction?.tool,
    phase: current?.phase ?? phase,
    delegating: activity?.delegating,
  });

  return (
    <div className="normal-preview-work">
      <div className="normal-preview-work-window" ref={observeSignalVisibility}>
        <div className="normal-preview-display">
          <StudioSignal
            shape={shape}
            active={!waiting && Boolean(action || phase || activity?.delegating)}
          />
        </div>
        <SignalCaption text={label} cue={action?.id} />
        <p>Preview will appear after checks pass.</p>
      </div>
    </div>
  );
}
