import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { SuperagentLogo, SuperagentWordmark } from "@/components/agent/SuperagentLogo";
import { ProGate } from "@/components/ProGate";
import { AgentSidebar } from "@/components/agent/AgentSidebar";
import { AgentProvider } from "@/components/agent/agent-context";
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
  component: AgentLayoutRoute,
});

function AgentLayoutRoute() {
  return (
    <ProGate>
      <AgentShell />
    </ProGate>
  );
}

function AgentShell() {
  const ensure = useServerFn(ensureAgent);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
      style={{ background: "#FAFAF8", color: "#1A1A1A" }}
    >
      <header className="mx-auto mb-6 flex max-w-7xl items-center justify-between">
        <Link to="/">
          <WarpWordmark />
        </Link>
        <div className="flex items-center gap-3">
          <span
            className="hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold sm:inline-flex"
            style={{ background: "rgba(99,102,241,0.12)", color: "#6366F1" }}
          >
            <Sparkles className="h-3 w-3" /> Gemini
          </span>
          <Link
            to="/"
            className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm transition hover:bg-[#F3F3F1]"
            style={{ color: "#6B6B6B" }}
          >
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        </div>
      </header>

      {loading || !agentId ? (
        <div className="flex justify-center py-24">
          <div
            className="h-10 w-10 rounded-full border-[3px]"
            style={{
              borderColor: "rgba(99,102,241,0.25)",
              borderTopColor: "#6366F1",
              animation: "spin 0.8s linear infinite",
            }}
          />
          <style>{"@keyframes spin{to{transform:rotate(360deg)}}"}</style>
        </div>
      ) : (
        <AgentProvider agentId={agentId}>
          <div className="mx-auto flex max-w-7xl gap-5">
            <div className="hidden md:block">
              <AgentSidebar />
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-4 flex items-center gap-3 md:hidden">
                <WarpLogo size={32} />
                <h1 className="text-lg font-bold" style={{ color: "#1A1A1A" }}>
                  Warp Agent
                </h1>
              </div>
              <Outlet />
            </div>
          </div>
        </AgentProvider>
      )}
    </main>
  );
}
