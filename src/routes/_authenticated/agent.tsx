import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Bell, ChevronDown, Crown, PanelLeft, Plug } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { WarpWordmark } from "@/components/WarpLogo";
import { AgentSidebar } from "@/components/agent/AgentSidebar";
import { AgentProvider } from "@/components/agent/agent-context";
import { AccountGate } from "@/components/agent/AccountGate";
import { ensureAgent } from "@/lib/agent-chat.functions";
import { Button } from "@/components/ui/button";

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
  const location = useLocation();
  const content = <AgentShell />;
  return location.pathname === "/agent/connectors" ? content : <AccountGate>{content}</AccountGate>;
}

/** Base44-style top header: logo left, Superagent title, Upgrade + bell right. */
function SuperagentTopBar({ onToggleSidebar }: { onToggleSidebar: () => void }) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[#E8E3D9] bg-[#F7F5F1] px-2 sm:px-4">
      <button
        onClick={onToggleSidebar}
        className="rounded-lg p-1.5 text-[#6E6A63] hover:bg-black/5"
        aria-label="Toggle sidebar"
      >
        <PanelLeft className="h-5 w-5" />
      </button>
      <Link to="/" className="flex items-center gap-2">
        <WarpWordmark size={24} />
      </Link>
      <div className="ml-2 hidden items-center gap-1.5 sm:flex">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2F5BFF] text-sm font-bold text-white">
          ✦
        </span>
        <span className="text-[15px] font-semibold text-[#1A1A1A]">Superagent</span>
        <ChevronDown className="h-4 w-4 text-[#6E6A63]" />
      </div>
      <div className="ml-auto flex items-center gap-2">
        <Link to="/agent/connectors">
          <Button
            size="sm"
            variant="outline"
            aria-label="Connections"
            className="gap-1.5 rounded-lg border-[#E4DFD6] bg-white text-sm font-medium text-[#1A1A1A] hover:bg-[#F7F5F1]"
          >
            <Plug className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Connections</span>
          </Button>
        </Link>
        <Link to="/pricing">
          <Button
            size="sm"
            className="gap-1.5 rounded-lg bg-[#F97316] text-sm font-medium text-white shadow-sm hover:bg-[#EA6A0A]"
          >
            <Crown className="h-3.5 w-3.5" /> Upgrade
          </Button>
        </Link>
        <button
          onClick={() => toast.success("You're all caught up.")}
          className="relative rounded-lg p-2 text-[#6E6A63] hover:bg-black/5"
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5" />
        </button>
      </div>
    </header>
  );
}

function AgentShell() {
  const ensure = useServerFn(ensureAgent);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);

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
      <main className="flex min-h-screen items-center justify-center bg-[#F7F5F1]">
        <div className="flex flex-col items-center gap-4">
          <Spinner />
        </div>
      </main>
    );
  }

  return (
    <AgentProvider agentId={agentId}>
      <main className="flex min-h-screen flex-col bg-[#F7F5F1] text-[#1A1A1A]">
        <SuperagentTopBar onToggleSidebar={() => setSidebarOpen((v) => !v)} />
        <div className="flex min-h-0 flex-1">
          {sidebarOpen && (
            <div className="hidden w-[230px] shrink-0 md:block">
              <AgentSidebar />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <Outlet />
          </div>
        </div>
      </main>
    </AgentProvider>
  );
}
