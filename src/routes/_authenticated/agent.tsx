import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ArrowLeft,
  Play,
  Activity,
  Cpu,
  Layers,
  Search,
  Sparkles,
  Terminal,
  ExternalLink,
  Sun,
  Moon,
} from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { AgentOrb } from "@/components/agent/AgentOrb";
import { ProGate } from "@/components/ProGate";
import { AgentSidebar } from "@/components/agent/AgentSidebar";
import { AgentProvider, useAgentContext } from "@/components/agent/agent-context";
import { AccountGate } from "@/components/agent/AccountGate";
import { ensureAgent } from "@/lib/agent-chat.functions";
import { amIOwner } from "@/lib/admin.functions";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useSaTheme, type SaTheme } from "@/components/agent/use-sa-theme";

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
          className="rounded-full px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
        >
          Master
        </Link>
      )}
    </>
  );
}

// Live presence mark in the header — colour + motion reflect the real agent state.
function HeaderPresence() {
  const { orbState, activeSteps, activeKind } = useAgentContext();
  return (
    <span className="flex items-center gap-2">
      <AgentOrb size={28} state={orbState} activeSteps={activeSteps} activeKind={activeKind} />
      <span className="font-display text-sm font-bold tracking-tight text-[#38d9f5]">
        Superagent
      </span>
    </span>
  );
}

function AgenticGridBackdrop() {
  const { orbState, activeSteps } = useAgentContext();
  const active = orbState !== "idle" || activeSteps > 0;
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

function ReplitTopBar({ theme, onToggleTheme }: { theme: SaTheme; onToggleTheme: () => void }) {
  const { orbState, activeSteps } = useAgentContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isRunning = orbState !== "idle" || activeSteps > 0;

  const getSubSection = () => {
    if (pathname.includes("/chat")) return "Chat";
    if (pathname.includes("/commands")) return "Commands";
    if (pathname.includes("/connectors")) return "Integrations";
    if (pathname.includes("/files")) return "Files";
    if (pathname.includes("/memory")) return "Memory";
    if (pathname.includes("/settings")) return "Settings";
    return "Workspace";
  };

  return (
    <header className="replit-panel sticky top-0 z-40 mx-auto mb-4 flex w-full max-w-7xl items-center justify-between rounded-xl px-3 py-2.5 sm:px-4">
      {/* Left: Breadcrumbs & Brand */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <Link to="/" className="shrink-0 transition-opacity hover:opacity-85">
          <WarpWordmark size={24} />
        </Link>
        <span className="text-muted-foreground/40 font-mono text-xs">/</span>
        <HeaderPresence />
        <span className="text-muted-foreground/40 font-mono text-xs hidden sm:inline">/</span>
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-xs font-mono font-medium text-foreground">
          <Terminal className="h-3 w-3 text-primary" />
          {getSubSection()}
        </span>
      </div>

      {/* Center: Replit Run Action & Environment Telemetry */}
      <div className="flex items-center gap-2 sm:gap-3">
        <Link
          to="/agent/chat"
          className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
            isRunning
              ? "replit-run-btn-active text-white animate-pulse"
              : "replit-run-btn"
          }`}
          title="Run Superagent (Ctrl + Enter)"
        >
          {isRunning ? (
            <>
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
              <span>Running...</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Run Agent</span>
              <kbd className="hidden md:inline-block rounded bg-black/25 px-1.5 py-0.2 text-[9px] font-mono text-white/80">
                ⌘↵
              </kbd>
            </>
          )}
        </Link>

        {/* Live Container Telemetry Pill */}
        <div className="hidden lg:flex items-center gap-2.5 rounded-lg border border-white/10 bg-[#0c1219] px-2.5 py-1 text-xs text-muted-foreground font-mono">
          <span className="flex items-center gap-1.5 text-emerald-400">
            <span className="replit-beacon bg-emerald-500 rounded-full" />
            <span className="text-[11px] font-medium">Sandbox</span>
          </span>
          <span className="text-muted-foreground/30">|</span>
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Cpu className="h-3 w-3 text-primary/70" /> 1 vCPU
          </span>
          <span className="text-muted-foreground/30">|</span>
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Activity className="h-3 w-3 text-cyan-400/70" /> 2GB RAM
          </span>
        </div>
      </div>

      {/* Right: Quick shortcuts */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <AdminLinks />
        <Button
          asChild
          variant="outline"
          size="sm"
          className="hidden sm:inline-flex h-8 text-xs border-white/10 bg-white/5 hover:bg-white/10"
        >
          <Link to="/dashboard">
            <Layers className="h-3.5 w-3.5 mr-1" /> Studio
          </Link>
        </Button>
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === "black" ? "Switch to white" : "Switch to black"}
          aria-label={theme === "black" ? "Switch to white theme" : "Switch to black theme"}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-muted-foreground transition hover:bg-white/10 hover:text-foreground"
        >
          {theme === "black" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
        <Link
          to="/" onClick={(e) => { if (typeof window !== 'undefined' && window.history.length > 1) { e.preventDefault(); window.history.back(); } }}
          className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-muted-foreground transition hover:bg-white/10 hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Home</span>
        </Link>
      </div>
    </header>
  );
}

function AgentShell() {
  const ensure = useServerFn(ensureAgent);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { theme, toggle: toggleTheme } = useSaTheme();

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
        className="workspace-root min-h-screen bg-[#070a0e] px-4 py-6 text-foreground md:px-6 md:py-8"
      >
        <div className="flex flex-col items-center justify-center py-28 gap-4">
          <AgentOrb size={64} state="thinking" />
          <p className="font-mono text-xs uppercase tracking-widest text-[#38d9f5] animate-pulse">
            Initializing Replit Micro-Sandbox...
          </p>
        </div>
      </main>
    );
  }

  return (
    <AgentProvider agentId={agentId}>
      <main
        id="main-content"
        data-sa-theme={theme}
        className="workspace-root agent-workspace replit-workspace relative isolate min-h-screen overflow-hidden bg-[#070a0e] px-3 py-3 text-foreground sm:px-4 md:px-6 md:py-4"
      >
        <AgenticGridBackdrop />
        <ReplitTopBar theme={theme} onToggleTheme={toggleTheme} />

        <div className="relative z-10 mx-auto flex max-w-7xl gap-3 sm:gap-4">
          <div className="hidden md:block">
            <AgentSidebar theme={theme} onToggleTheme={toggleTheme} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-3 flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-2.5 md:hidden">
              <div className="flex items-center gap-2">
                <AgentOrb size={28} state="idle" />
                <h1 className="font-display text-sm font-bold text-foreground">
                  Superagent
                </h1>
              </div>
              <Link
                to="/agent/chat"
                className="replit-run-btn flex items-center gap-1 rounded-md px-2.5 py-1 text-xs"
              >
                <Play className="h-3 w-3 fill-current" /> Run
              </Link>
            </div>
            <Outlet />
          </div>
        </div>
      </main>
    </AgentProvider>
  );
}

