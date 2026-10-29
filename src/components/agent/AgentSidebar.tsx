import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Plug,
  Folder,
  Brain,
  Settings as SettingsIcon,
  Search,
  MessageSquare,
  TerminalSquare,
  ChevronDown,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAgentContext } from "./agent-context";
import { AgentOrb } from "./AgentOrb";
import { CommandPalette } from "./CommandPalette";

/**
 * Workspace sidebar for the agent tool pages.
 *
 * The old parallel chat path (/agent/:threadId) has been retired — building
 * happens in one place now, the project workspace — so this sidebar only holds
 * the real tool pages plus a shortcut back to the builder.
 */
export function AgentSidebar() {
  const { agentId, orbState, activeSteps, threadsVersion } = useAgentContext();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeAutomations, setActiveAutomations] = useState(0);
  const [openWorkspace, setOpenWorkspace] = useState(true);

  // Live "Active now" — real count of currently-active automations (RLS-scoped).
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { count } = await supabase
        .from("agent_automations")
        .select("id", { count: "exact", head: true })
        .eq("agent_id", agentId)
        .eq("status", "active");
      if (alive) setActiveAutomations(count ?? 0);
    };
    load();
    const iv = setInterval(load, 30000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [agentId, threadsVersion]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const newBuild = () => navigate({ to: "/" });

  const navItem = (active: boolean) =>
    `group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-mono font-medium transition-all ${
      active
        ? "bg-primary/15 text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] border border-primary/25 font-semibold"
        : "text-muted-foreground hover:bg-white/5 hover:text-foreground border border-transparent"
    }`;

  const NAV = [
    { to: "/agent/chat" as const, icon: MessageSquare, label: "Agent Chat", badge: "Live" },
    { to: "/agent/commands" as const, icon: TerminalSquare, label: "Console / Shell", badge: "REPL" },
    { to: "/agent/files" as const, icon: Folder, label: "Files & Storage", badge: null },
    { to: "/agent/connectors" as const, icon: Plug, label: "Integrations", badge: null },
    { to: "/agent/memory" as const, icon: Brain, label: "Agent Memory", badge: "Durable" },
    { to: "/agent/learned" as const, icon: Brain, label: "Learned About You", badge: "New" },
    { to: "/agent/settings" as const, icon: SettingsIcon, label: "Compute Settings", badge: null },
  ];

  return (
    <aside className="replit-panel flex w-64 shrink-0 flex-col rounded-xl overflow-hidden">
      {/* Agent Identity & Status */}
      <div className="flex items-center gap-2.5 border-b border-white/10 p-3 bg-white/[0.02]">
        <AgentOrb size={32} state={orbState} activeSteps={activeSteps} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-sm font-semibold text-foreground flex items-center gap-1.5">
            Superagent
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
          </div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <span className="capitalize">{orbState === "idle" ? "Idle / Ready" : orbState}</span>
            {activeSteps > 0 && <span className="text-primary font-bold">({activeSteps} active)</span>}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="space-y-1.5 p-2.5 pb-2">
        <button
          onClick={newBuild}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary/90 px-3 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition hover:bg-primary"
        >
          <Plus className="h-3.5 w-3.5" /> New Project Build
        </button>

        <button
          onClick={() => setPaletteOpen(true)}
          className="flex w-full items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
        >
          <Search className="h-3 w-3 text-muted-foreground" />
          <span className="flex-1 text-left font-mono text-[11px]">Command Palette</span>
          <kbd className="rounded border border-white/10 bg-black/40 px-1.5 py-0.5 text-[9px] font-mono text-muted-foreground">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Nav List */}
      <div className="px-2 py-1 flex-1">
        <div className="px-2 pb-1 pt-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-muted-foreground/70">
          Tools & Workspaces
        </div>
        <div className="space-y-0.5">
          {NAV.map(({ to, icon: Icon, label, badge }) => {
            const active = pathname === to;
            return (
              <Link key={to} to={to} className={navItem(active)}>
                {active && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-1 rounded-r bg-primary" />
                )}
                <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? "text-primary" : "text-muted-foreground group-hover:text-foreground"}`} />
                <span className="flex-1 truncate">{label}</span>
                {badge && (
                  <span
                    className={`rounded px-1.5 py-0.2 text-[9px] font-mono ${
                      active
                        ? "bg-primary/20 text-primary"
                        : "bg-white/5 text-muted-foreground group-hover:text-foreground"
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Replit Environment & Sandbox Telemetry Widget */}
      <div className="border-t border-white/10 p-2.5 bg-black/25">
        <div className="rounded-lg border border-white/10 bg-black/40 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <span className="replit-beacon bg-emerald-500 rounded-full" />
              Micro-Container
            </span>
            <span className="text-emerald-400 font-semibold text-[10px]">ACTIVE</span>
          </div>

          <div className="grid grid-cols-2 gap-1 text-[10px] font-mono text-muted-foreground/80 pt-1 border-t border-white/5">
            <div>Linux 6.1 VM</div>
            <div className="text-right">Node 22 LTS</div>
            <div>Automations: {activeAutomations}</div>
            <div className="text-right text-cyan-400">Playwright ✓</div>
          </div>
        </div>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNewChat={newBuild}
      />
    </aside>
  );
}

