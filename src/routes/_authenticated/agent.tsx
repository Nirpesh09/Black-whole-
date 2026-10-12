import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { AgentOrb } from "@/components/agent/AgentOrb";
import { ProGate } from "@/components/ProGate";
import { AgentSidebar } from "@/components/agent/AgentSidebar";
import { AgentProvider, useAgentContext } from "@/components/agent/agent-context";
import { AccountGate } from "@/components/agent/AccountGate";
import { ensureAgent } from "@/lib/agent-chat.functions";
import { amIOwner } from "@/lib/admin.functions";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/_authenticated/agent")({
  head: () => ({
    meta: [
      { title: "Black Whole Superagent — Chat-first AI that builds & researches" },
      {
        name: "description",
        content:
          "Black Whole Superagent is a chat-first autonomous AI: project-aware via @mentions, web-search capable, and able to generate and preview a live website right inside the conversation.",
      },
    ],
  }),
  component: AgentLayoutRoute,
});

function AgentLayoutRoute() {
  return (
    <AccountGate>
      <ProGate>
        <AgentShell />
      </ProGate>
    </AccountGate>
  );
}

// Admin / owner shortcuts — only render for authorized users.
function AdminLinks() {
  const checkOwner = useServerFn(amIOwner);
  const { data: owner } = useQuery({ queryKey: ["amIOwner"], queryFn: () => checkOwner() });
  return (
    <>
      {owner?.isOwner && (
        <Link
          to="/warp-master"
          className="rounded-full px-3 py-2 text-sm font-medium text-primary transition-colors duration-200 hover:bg-primary/10"
        >
          Black Whole Master
        </Link>
      )}
    </>
  );
}

// Live presence mark in the header — colour + motion reflect the real agent state.
function HeaderPresence() {
  const { orbState, activeSteps, activeKind } = useAgentContext();
  return (
    <span className="hidden items-center gap-2.5 sm:inline-flex">
      <AgentOrb size={40} state={orbState} activeSteps={activeSteps} activeKind={activeKind} />
      <span
        className="font-display font-extrabold"
        style={{
          fontSize: 20,
          letterSpacing: "0",
          color: "#38d9f5",
        }}
      >
        Superagent
      </span>
    </span>
  );
}

function AgenticGridBackdrop() {
  const { orbState, activeSteps } = useAgentContext();
  const active = orbState !== "idle" || activeSteps.length > 0;
  return (
    <div
      aria-hidden="true"
      className="agentic-grid-backdrop"
      data-active={active ? "true" : "false"}
    >
      <span className="agentic-grid-scan" />
      <span className="agentic-grid-path agentic-grid-path-a" />
      <span className="agentic-grid-path agentic-grid-path-b" />
      <span className="agentic-grid-node agentic-grid-node-a" />
      <span className="agentic-grid-node agentic-grid-node-b" />
    </div>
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

  if (loading || !agentId) {
    return (
      <main
        id="main-content"
        className="workspace-root min-h-screen bg-background px-4 py-6 text-foreground md:px-6 md:py-8"
      >
        <div className="flex justify-center py-24">
          <AgentOrb size={56} state="thinking" />
        </div>
      </main>
    );
  }

  return (
    <AgentProvider agentId={agentId}>
      <main
        id="main-content"
        className="workspace-root agent-workspace relative isolate min-h-screen overflow-hidden bg-background px-4 py-6 text-foreground md:px-6 md:py-8"
      >
        <AgenticGridBackdrop />
         <header className="studio-panel relative z-10 mx-auto mb-5 flex max-w-7xl items-center justify-between rounded-2xl px-4 py-3">
          <Link to="/">
            <WarpWordmark />
          </Link>
          <div className="flex items-center gap-3">
            <HeaderPresence />
            <AdminLinks />
            <Link
              to="/"
              className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary"
            >
              <ArrowLeft className="h-4 w-4" /> Home
            </Link>
          </div>
        </header>

         <div className="relative z-10 mx-auto flex max-w-7xl gap-4">
          <div className="hidden md:block">
            <AgentSidebar />
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-4 flex items-center gap-3 md:hidden">
              <AgentOrb size={32} state="idle" />
              <h1 className="font-display text-lg font-bold text-foreground">
                Superagent
              </h1>
            </div>
            <Outlet />
          </div>
        </div>
      </main>
    </AgentProvider>
  );
}
