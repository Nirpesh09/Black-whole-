import "@/components/workspace/workspace-studio.css";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { BuildChat, type BuiltSite } from "@/components/workspace/BuildChat";

import { MissionControlStatus } from "@/components/workspace/MissionControlStatus";
import { NormalPreviewWork } from "@/components/workspace/NormalPreviewWork";
import type { NormalToolAction } from "@/components/workspace/studio-motion";
import type { Activity } from "@/components/agent/activity";
import type { MissionRunOutcome } from "@/lib/mission-run-state";
function StudioFixture() {
  const showPreviewWork = new URLSearchParams(location.search).has("preview-work");
  const [site, setSite] = useState<BuiltSite | null>(null);
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState<Activity>();
  const [step, setStep] = useState<string>();
  const [toolAction, setToolAction] = useState<NormalToolAction>();
  const [outcome, setOutcome] = useState<MissionRunOutcome | null>(null);
  return (
    <main
      className="agent-black workspace-root studio-workspace flex h-dvh flex-col bg-background"
      data-mission-workspace=""
    >
      <MissionControlStatus
        busy={busy}
        phase={activity?.phase?.phase}
        tool={toolAction?.tool}
        step={step}
        outcome={outcome}
        tasks={activity?.tasks}
      />
      <BuildChat
        projectId="fixture"
        onSite={setSite}
        onBusyChange={setBusy}
        onActivityChange={setActivity}
        onStepChange={setStep}
        onToolActionChange={setToolAction}
        onOutcomeChange={setOutcome}
      />
      {showPreviewWork && busy && !site && (
        <div style={{ height: 184, flexShrink: 0 }}>
          <NormalPreviewWork activity={activity ?? null} step={step} toolAction={toolAction} />
        </div>
      )}
      {site && (
        <div
          className={showPreviewWork ? "normal-preview-surface" : undefined}
          style={{ height: 184, flexShrink: 0 }}
        >
          <iframe
            className="block h-full w-full border-0"
            title="Verified fixture preview"
            sandbox="allow-scripts"
            srcDoc={site.html}
          />
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<StudioFixture />);
