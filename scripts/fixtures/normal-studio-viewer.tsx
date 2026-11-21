import "@/components/workspace/workspace-studio.css";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { BuildChat, type BuiltSite } from "@/components/workspace/BuildChat";

function StudioFixture() {
  const [site, setSite] = useState<BuiltSite | null>(null);
  return (
    <main
      className="agent-black workspace-root studio-workspace flex h-dvh flex-col bg-background"
      data-mission-workspace=""
    >
      <BuildChat projectId="fixture" onSite={setSite} />
      {site && (
        <iframe title="Verified fixture preview" sandbox="allow-scripts" srcDoc={site.html} />
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<StudioFixture />);
