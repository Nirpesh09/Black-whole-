import "@/components/workspace/workspace-studio.css";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { BuildChat, type BuiltSite } from "@/components/workspace/BuildChat";

import { MissionControlStatus } from "@/components/workspace/MissionControlStatus";
import type { Activity } from "@/components/agent/activity";
import type { MissionRunOutcome } from "@/lib/mission-run-state";
function StudioFixture() {
  const [site, setSite] = useState<BuiltSite | null>(null);
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState<Activity>();
  const [step, setStep] = useState<string>();
  const [outcome, setOutcome] = useState<MissionRunOutcome | null>(null);
  return (
    <main
      className="agent-black workspace-root studio-workspace flex h-dvh flex-col bg-background"
      data-mission-workspace=""
    >
      <MissionControlStatus
        busy={busy}
        phase={activity?.phase?.phase}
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
        onOutcomeChange={setOutcome}
      />
      {site && (
        <iframe title="Verified fixture preview" sandbox="allow-scripts" srcDoc={site.html} />
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<StudioFixture />);
