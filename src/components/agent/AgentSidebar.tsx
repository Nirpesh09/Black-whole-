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
  ChevronLeft,
  ChevronRight,
  MessageSquarePlus,
  Sun,
  Moon,
  History,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAgentContext } from "./agent-context";
import { AgentOrb } from "./AgentOrb";
import { CommandPalette } from "./CommandPalette";
import { listThreads, createThread } from "@/lib/agent-threads.functions";
import type { SaTheme } from "./use-sa-theme";

type Thread = { id: string; title: string | null; updated_at: string | null };

/**
 * Superagent sidebar — a full-height panel (full as the screen) in the
 * user's chosen black/white theme. Holds:
 *   - all conversations (real threads, newest first) + new conversation
 *   - agent memory + the other tool pages
 *   - options (theme switch)
 *   - a collapse button, and a back button to return to the full sidebar
 */
export function AgentSidebar({
  theme,
  onToggleTheme,
}: {
  theme: SaTheme;
  onToggleTheme: () => void;
}) {
  const { agentId, orbState, activeSteps, threadsVersion } = useAgentContext();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const search = useRouterState({ select: (s) => s.location.search as { thread?: string } });

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeAutomations, setActiveAutomations] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [threadsOpen, setThreadsOpen] = useState(true);

  const getThreads = useServerFn(listThreads);
  const newThread = useServerFn(createThread);

  // All conversations for this agent.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const rows = (await getThreads({ data: { agentId } })) as Thread[];
        if (alive) setThreads(rows ?? []);
      } catch {
        /* sidebar must never break the page */
      }
    })();
    return () => {
      alive = false;
    };
  }, [agentId, threadsVersion, getThreads]);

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
        setPaletteOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const newBuild = () => navigate({ to: "/" });

  const startConversation = async () => {
    try {
      const t = (await newThread({ data: { agentId } })) as { id: string };
      navigate({ to: "/agent/chat", search: { thread: t.id } });
    } catch {
      navigate({ to: "/agent/chat" });
    }
  };

  const white = theme === "white";

  const navItem = (active: boolean) =>
    `group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-mono font-medium transition-all ${
      active
        ? "bg-primary/15 text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] border border-primary/25 font-semibold"
        : white
          ? "text-neutral-600 hover:bg-black/5 hover:text-black border border-transparent"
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

  // Collapsed: slim icon rail with a back button to the full sidebar.
  if (collapsed) {
    return (
      <aside
        className={`sticky top-3 flex h-[calc(100vh-1.5rem)] w-14 shrink-0 flex-col items-center gap-1 overflow-hidden rounded-xl border py-3 ${
          white ? "border-black/10 bg-white" : "replit-panel"
        }`}
        aria-label="Collapsed sidebar"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Back to sidebar"
          aria-label="Back to sidebar"
          className={`mb-2 grid h-9 w-9 place-items-center rounded-lg border transition ${
            white
              ? "border-black/10 bg-black/5 text-black hover:bg-black/10"
              : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground"
          }`}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        {NAV.map(({ to, icon: Icon, label }) => {
          const active = pathname === to;
          return (
            <Link
              key={to}
              to={to}
              title={label}
              aria-label={label}
              className={`grid h-9 w-9 place-items-center rounded-lg transition ${
                active
                  ? "bg-primary/15 text-primary"
                  : white
                    ? "text-neutral-500 hover:bg-black/5 hover:text-black"
                    : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
            </Link>
          );
        })}
        <div className="mt-auto">
          <AgentOrb size={28} state={orbState} activeSteps={activeSteps} />
        </div>
      </aside>
    );
  }

  return (
    <aside
      className={`sticky top-3 flex h-[calc(100vh-1.5rem)] w-64 shrink-0 flex-col overflow-hidden rounded-xl border ${
        white ? "border-black/10 bg-white text-black" : "replit-panel"
      }`}
    >
      {/* Agent Identity & Status */}
      <div
        className={`flex items-center gap-2.5 border-b p-3 ${white ? "border-black/10 bg-black/[0.02]" : "border-white/10 bg-white/[0.02]"}`}
      >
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
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-md transition ${
            white ? "text-neutral-500 hover:bg-black/5 hover:text-black" : "text-muted-foreground hover:bg-white/10 hover:text-foreground"
          }`}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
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
          className={`flex w-full items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
            white
              ? "border-black/10 bg-black/5 text-neutral-600 hover:bg-black/10 hover:text-black"
              : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground"
          }`}
        >
          <Search className="h-3 w-3 text-muted-foreground" />
          <span className="flex-1 text-left font-mono text-[11px]">Command Palette</span>
          <kbd
            className={`rounded border px-1.5 py-0.5 text-[9px] font-mono text-muted-foreground ${
              white ? "border-black/10 bg-black/5" : "border-white/10 bg-black/40"
            }`}
          >
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Conversations */}
      <div className="px-2 py-1">
        <button
          type="button"
          onClick={() => setThreadsOpen((v) => !v)}
          className="flex w-full items-center gap-1.5 px-2 pb-1 pt-1 text-left"
        >
          <History className="h-3 w-3 text-muted-foreground" />
          <span className="flex-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-muted-foreground/70">
            Conversations
          </span>
          <span className="text-[10px] font-mono text-muted-foreground/60">{threads.length}</span>
          <ChevronDown
            className={`h-3 w-3 text-muted-foreground transition-transform ${threadsOpen ? "" : "-rotate-90"}`}
          />
        </button>
        <AnimatePresence initial={false}>
          {threadsOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="overflow-hidden"
            >
              <div className="max-h-44 space-y-0.5 overflow-y-auto px-1 pb-1">
                <button
                  type="button"
                  onClick={startConversation}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    white ? "text-neutral-700 hover:bg-black/5" : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                  }`}
                >
                  <MessageSquarePlus className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">New conversation</span>
                </button>
                {threads.map((t) => {
                  const active = search.thread === t.id;
                  return (
                    <Link
                      key={t.id}
                      to="/agent/chat"
                      search={{ thread: t.id }}
                      title={t.title || "Conversation"}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition ${
                        active
                          ? "bg-primary/15 font-medium text-primary"
                          : white
                            ? "text-neutral-600 hover:bg-black/5 hover:text-black"
                            : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                      }`}
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{t.title || "Conversation"}</span>
                    </Link>
                  );
                })}
                {threads.length === 0 && (
                  <p className="px-2.5 py-1 text-[11px] text-muted-foreground/70">No conversations yet.</p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Nav List */}
      <div className="flex-1 overflow-y-auto px-2 py-1">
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
                        : white
                          ? "bg-black/5 text-neutral-500 group-hover:text-black"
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

        {/* Options */}
        <div className="px-2 pb-1 pt-3 text-[10px] font-mono font-semibold uppercase tracking-wider text-muted-foreground/70">
          Options
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-mono font-medium transition-all ${
            white ? "text-neutral-600 hover:bg-black/5 hover:text-black" : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
          } border border-transparent`}
        >
          {white ? <Moon className="h-3.5 w-3.5 shrink-0" /> : <Sun className="h-3.5 w-3.5 shrink-0" />}
          <span className="flex-1 truncate text-left">{white ? "Black theme" : "White theme"}</span>
        </button>
      </div>

      {/* Replit Environment & Sandbox Telemetry Widget */}
      <div className={`border-t p-2.5 ${white ? "border-black/10 bg-black/[0.02]" : "border-white/10 bg-black/25"}`}>
        <div className={`rounded-lg border p-2.5 space-y-1.5 ${white ? "border-black/10 bg-black/[0.03]" : "border-white/10 bg-black/40"}`}>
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
