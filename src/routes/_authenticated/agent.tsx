import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ArrowLeft,
  Activity,
  Bell,
  FileText,
  Globe,
  Mail,
  Zap,
  Sparkles,
} from "lucide-react";
import { WarpLogo, WarpWordmark } from "@/components/WarpLogo";
import { ProGate } from "@/components/ProGate";
import { AgentActivity } from "@/components/cosmic/agent-activity";
import { AgentChat } from "@/components/agent/AgentChat";
import { ensureAgent } from "@/lib/agent-chat.functions";

export const Route = createFileRoute("/_authenticated/agent")({
  head: () => ({
    meta: [
      { title: "Warp Superagent — Chat-first AI that builds & researches" },
      {
        name: "description",
        content:
          "Warp Superagent is a chat-first autonomous AI: project-aware via @mentions, web-search capable, and able to generate and preview a live website right inside the conversation.",
      },
    ],
  }),
  component: AgentRoute,
});

const SHORTCUTS = [
  {
    label: "Uptime Monitor",
    icon: Activity,
    prompt: "Monitor my site for downtime and alert me on Slack if it goes down.",
  },
  {
    label: "Weekly Report",
    icon: FileText,
    prompt: "Send me a weekly performance report of my site by email every Monday morning.",
  },
  {
    label: "Lead Capture",
    icon: Mail,
    prompt: "Capture new form submissions from my site and forward them to my email.",
  },
  {
    label: "Smart Alert",
    icon: Bell,
    prompt: "Alert me when my site's traffic drops below its normal daily levels.",
  },
  {
    label: "SEO Watchdog",
    icon: Globe,
    prompt: "Watch my site's SEO and flag any ranking or meta-tag regressions you find.",
  },
  {
    label: "Build a Site",
    icon: Zap,
    prompt: "Build me a modern landing page for a specialty coffee shop with a hero, menu, and contact section.",
  },
];

function AgentRoute() {
  return (
    <ProGate>
      <WarpAgentPage />
    </ProGate>
  );
}

function WarpAgentPage() {
  const ensure = useServerFn(ensureAgent);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [prefill, setPrefill] = useState<string | undefined>(undefined);

  useEffect(() => {
    (async () => {
      try {
        const a = await ensure({});
        setAgentId((a as { id: string }).id);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not start your agent");
      } finally {
        setLoading(false);
      }
    })();
  }, [ensure]);

  return (
    <main
      id="main-content"
      className="min-h-screen px-4 py-6 md:px-6 md:py-8"
      style={{ background: "#0f0f1a", color: "#e2e8f0" }}
    >
      <header className="mx-auto mb-6 flex max-w-6xl items-center justify-between">
        <Link to="/">
          <WarpWordmark />
        </Link>
        <Link
          to="/"
          className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm opacity-70 transition hover:opacity-100"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
      </header>

      <section className="mx-auto mb-6 flex max-w-6xl flex-col items-center text-center">
        <WarpLogo size={56} />
        <h1 className="mt-4 flex items-center gap-2 text-2xl font-bold tracking-tight md:text-3xl">
          Warp Superagent
          <span className="rounded-full bg-[#6366f1]/20 px-2 py-0.5 text-[11px] font-semibold text-[#a5b4fc]">
            <Sparkles className="mr-1 inline h-3 w-3" />
            live
          </span>
        </h1>
        <p className="mt-2 max-w-xl text-sm opacity-70">
          Chat with a real AI that builds live websites, researches the web, and answers grounded
          questions about your projects. Type <span className="text-[#a5b4fc]">@</span> to mention a project.
        </p>
      </section>

      {loading || !agentId ? (
        <div className="flex justify-center py-24">
          <div
            className="h-10 w-10 rounded-full border-[3px] border-[#6366f1]/30 border-t-[#6366f1]"
            style={{ animation: "spin 0.8s linear infinite" }}
          />
          <style>{"@keyframes spin{to{transform:rotate(360deg)}}"}</style>
        </div>
      ) : (
        <div className="mx-auto max-w-6xl space-y-6">
          {/* Shortcut cards — prefill the chat instead of hardcoded actions */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {SHORTCUTS.map((s) => (
              <button
                key={s.label}
                onClick={() => setPrefill(s.prompt)}
                className="group flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition hover:border-[#6366f1]"
                style={{ background: "#1a1a30", borderColor: "rgba(129,140,248,0.15)" }}
              >
                <s.icon className="h-4 w-4 text-[#818cf8]" />
                <div className="text-xs font-semibold">{s.label}</div>
              </button>
            ))}
          </div>

          <AgentChat
            agentId={agentId}
            prefill={prefill}
            onPrefillConsumed={() => setPrefill(undefined)}
          />

          {/* Live metrics, activity feed & memory */}
          <AgentActivity agentId={agentId} refreshKey={0} />
        </div>
      )}
    </main>
  );
}
