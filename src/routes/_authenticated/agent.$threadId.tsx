import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Activity, FileText, Mail, Bell, Globe, Zap } from "lucide-react";
import { AgentChat } from "@/components/agent/AgentChat";
import { AgentActivity } from "@/components/cosmic/agent-activity";
import { useAgentContext } from "@/components/agent/agent-context";

export const Route = createFileRoute("/_authenticated/agent/$threadId")({
  component: AgentThreadRoute,
});

const SHORTCUTS = [
  { label: "Uptime Monitor", icon: Activity, prompt: "Monitor my site for downtime and alert me on Slack if it goes down." },
  { label: "Weekly Report", icon: FileText, prompt: "Send me a weekly performance report of my site by email every Monday morning." },
  { label: "Lead Capture", icon: Mail, prompt: "Capture new form submissions from my site and forward them to my email." },
  { label: "Smart Alert", icon: Bell, prompt: "Alert me when my site's traffic drops below its normal daily levels." },
  { label: "SEO Watchdog", icon: Globe, prompt: "Watch my site's SEO and flag any ranking or meta-tag regressions you find." },
  { label: "Build a Site", icon: Zap, prompt: "Build me a modern landing page for a specialty coffee shop with a hero, menu, and contact section." },
];

function AgentThreadRoute() {
  const { agentId } = useAgentContext();
  const { threadId } = Route.useParams();
  const [prefill, setPrefill] = useState<string | undefined>(undefined);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {SHORTCUTS.map((s) => (
          <button
            key={s.label}
            onClick={() => setPrefill(s.prompt)}
            className="group flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition hover:border-[#6366F1]"
            style={{ background: "#FFFFFF", borderColor: "#E5E5E0" }}
          >
            <s.icon className="h-4 w-4" style={{ color: "#6366F1" }} />
            <div className="text-xs font-semibold" style={{ color: "#1A1A1A" }}>
              {s.label}
            </div>
          </button>
        ))}
      </div>

      <AgentChat
        key={threadId}
        agentId={agentId}
        threadId={threadId}
        prefill={prefill}
        onPrefillConsumed={() => setPrefill(undefined)}
      />

      <AgentActivity agentId={agentId} refreshKey={0} />
    </div>
  );
}
