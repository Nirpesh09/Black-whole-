import { NormalRunTimeline } from "@/components/workspace/NormalRunTimeline";
import "@/components/workspace/normal-agent-motion.css";
import { createRoot } from "react-dom/client";
import { useBackgroundChat } from "@/components/workspace/use-background-chat";
import { MissionControlStatus } from "@/components/workspace/MissionControlStatus";
import { collectActivity } from "@/components/agent/activity";
export function Viewer() {
  const state = useBackgroundChat({
    projectId: "fixture",
    showMissionControl: true,
    getBody: (messages) => ({
      messages,
      projectId: "fixture",
      normalWorkspace: true,
      normalBuilder: true,
      mode: "build",
    }),
  });
  const a = collectActivity(state.messages.at(-1)?.parts ?? [], state.busy);
  return (
    <>
      <MissionControlStatus
        busy={state.busy}
        outcome={state.outcome}
        tasks={a.tasks}
        phase={a.phase?.phase}
        step={state.activeRun?.currentStep}
      />
      {state.activeRun && (
        <NormalRunTimeline
          live
          parts={state.messages.at(-1)?.parts ?? []}
          activity={a}
          log={state.executionLog}
        />
      )}
      <button
        disabled={!state.historyLoaded}
        onClick={() => state.sendMessage({ text: "Test background worker recovery" })}
      >
        Run
      </button>
      <output>
        {a.skills.map((s) => s.name).join(", ")} {state.error?.message}
      </output>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Viewer />);
