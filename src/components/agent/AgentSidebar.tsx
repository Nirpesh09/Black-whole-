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
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      active
        ? "bg-primary/10 text-primary"
        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
    }`;

  const NAV = [
    { to: "/agent/chat" as const, icon: MessageSquare, label: "Chat" },
    { to: "/agent/commands" as const, icon: TerminalSquare, label: "Commands" },
    { to: "/agent/connectors" as const, icon: Plug, label: "Plugins" },
    { to: "/agent/files" as const, icon: Folder, label: "Files" },
    { to: "/agent/memory" as const, icon: Brain, label: "Memory" },
    { to: "/agent/settings" as const, icon: SettingsIcon, label: "Settings" },
  ];

  return (
    <aside className="flex w-64 shrink-0 flex-col rounded-2xl border border-border bg-card">
      <div className="flex items-center gap-2.5 border-b border-border p-3">
        <AgentOrb size={34} state={orbState} activeSteps={activeSteps} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-sm font-semibold text-foreground">
            Superagent
          </div>
          <div className="text-[11px] capitalize text-muted-foreground">
            {orbState === "idle" ? "Ready" : orbState}
          </div>
        </div>
      </div>

      <div className="space-y-2 p-3 pb-2">
        <button
          onClick={newBuild}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Plus className="h-4 w-4" /> New build
        </button>

        <button
          onClick={() => setPaletteOpen(true)}
          className="flex w-full items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1 text-left">Search…</span>
          <kbd className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
            ⌘K
          </kbd>
        </button>

        <div className="flex items-center gap-2 rounded-lg bg-secondary/60 px-3 py-1.5 text-xs text-muted-foreground">
          <span className="relative flex h-2 w-2">
            {activeAutomations > 0 && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
            )}
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                activeAutomations > 0 ? "bg-success" : "bg-muted-foreground/40"
              }`}
            />
          </span>
          Active now: {activeAutomations} automation{activeAutomations === 1 ? "" : "s"}
        </div>
      </div>

      <div className="flex-1" />

      <div className="border-t border-border p-2">
        <button
          onClick={() => setOpenWorkspace((v) => !v)}
          className="flex w-full items-center gap-1.5 px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:text-primary"
        >
          <ChevronDown
            className={`h-3 w-3 transition-transform duration-200 ${openWorkspace ? "" : "-rotate-90"}`}
          />
          <span className="flex-1 text-left">Workspace</span>
        </button>
        <AnimatePresence initial={false}>
          {openWorkspace && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.24, ease: "easeOut" }}
              style={{ overflow: "hidden" }}
            >
              <div className="space-y-0.5">
                {NAV.map(({ to, icon: Icon, label }) => (
                  <Link key={to} to={to} className={navItem(pathname === to)}>
                    <Icon className="h-4 w-4" /> {label}
                  </Link>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNewChat={newBuild}
      />
    </aside>
  );
}
