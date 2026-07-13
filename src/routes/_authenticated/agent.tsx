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
import { amIAdmin, amIOwner } from "@/lib/admin.functions";
import { useQuery } from "@tanstack/react-query";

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
    <AccountGate>
      <ProGate>
        <AgentShell />
      </ProGate>
    </AccountGate>
  );
}

// Admin / owner shortcuts — only render for authorized users.
function AdminLinks() {
  const checkAdmin = useServerFn(amIAdmin);
  const checkOwner = useServerFn(amIOwner);
  const { data: admin } = useQuery({ queryKey: ["amIAdmin"], queryFn: () => checkAdmin() });
  const { data: owner } = useQuery({ queryKey: ["amIOwner"], queryFn: () => checkOwner() });
  return (
    <>
      {admin?.isAdmin && (
        <Link
          to="/admin"
          className="rounded-full px-3 py-2 text-sm transition-colors duration-200 hover:bg-[#F3F3F1]"
          style={{ color: "#6B6B6B" }}
        >
          Admin
        </Link>
      )}
      {owner?.isOwner && (
        <Link
          to="/warp-master"
          className="rounded-full px-3 py-2 text-sm font-medium transition-colors duration-200 hover:bg-[#EEF2FF]"
          style={{ color: "#6366F1" }}
        >
          Warp Master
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
          letterSpacing: "-0.5px",
          backgroundImage: "linear-gradient(90deg, #818cf8, #7c3aed)",
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
        }}
      >
        Superagent
      </span>
    </span>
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
        className="min-h-screen px-4 py-6 md:px-6 md:py-8"
        style={{ background: "#FAFAF8", color: "#1A1A1A" }}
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
        className="min-h-screen px-4 py-6 md:px-6 md:py-8"
        style={{ background: "#FAFAF8", color: "#1A1A1A" }}
      >
        <header className="mx-auto mb-6 flex max-w-7xl items-center justify-between">
          <Link to="/">
            <WarpWordmark />
          </Link>
          <div class_name="flex items-center gap-3" className="flex items-center gap-3">
            <HeaderPresence />
            <AdminLinks />
            <Link
              to="/"
              className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm transition-colors duration-200 hover:bg-[#F3F3F1]"
              style={{ color: "#6B6B6B" }}
            >
              <ArrowLeft className="h-4 w-4" /> Home
            </Link>
          </div>
        </header>

        <div className="mx-auto flex max-w-7xl gap-5">
          <div className="hidden md:block">
            <AgentSidebar />
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-4 flex items-center gap-3 md:hidden">
              <AgentOrb size={32} state="idle" />
              <h1 className="text-lg font-bold" style={{ color: "#1A1A1A" }}>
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
