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
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200 ${
      active ? "bg-[rgba(99,102,241,0.12)] text-[#6366F1]" : "text-[#6B6B6B] hover:bg-[#F3F3F1]"
    }`;

  return (
    <aside
      className="flex w-64 shrink-0 flex-col rounded-2xl border"
      style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}
    >
      <div className="flex items-center gap-2.5 border-b p-3" style={{ borderColor: "#E5E5E0" }}>
        <AgentOrb size={34} state={orbState} activeSteps={activeSteps} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold" style={{ color: "#1A1A1A" }}>
            Superagent
          </div>
          <div className="text-[11px] capitalize" style={{ color: "#9A9A94" }}>
            {orbState === "idle" ? "Ready" : orbState}
          </div>
        </div>
      </div>

      <div className="space-y-2 p-3 pb-2">
        <button
          onClick={newBuild}
          className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-white transition-all duration-200 hover:opacity-90"
          style={{ background: "#6366F1" }}
        >
          <Plus className="h-4 w-4" /> New build
        </button>

        <button
          onClick={() => setPaletteOpen(true)}
          className="flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors duration-200 hover:bg-[#F3F3F1]"
          style={{ borderColor: "#E5E5E0", color: "#9A9A94" }}
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1 text-left">Search…</span>
          <kbd
            className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
            style={{ background: "#F3F3F1", color: "#6B6B6B" }}
          >
            ⌘K
          </kbd>
        </button>

        <div
          className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs"
          style={{ background: "#FAFAF8", color: "#6B6B6B" }}
        >
          <span className="relative flex h-2 w-2">
            {activeAutomations > 0 && (
              <span
                className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
                style={{ background: "#16A34A" }}
              />
            )}
            <span
              className="relative inline-flex h-2 w-2 rounded-full"
              style={{ background: activeAutomations > 0 ? "#16A34A" : "#C9C9C2" }}
            />
          </span>
          Active now: {activeAutomations} automation{activeAutomations === 1 ? "" : "s"}
        </div>
      </div>

      <div className="flex-1" />

      <div className="border-t p-2" style={{ borderColor: "#E5E5E0" }}>
        <button
          onClick={() => setOpenWorkspace((v) => !v)}
          className="flex w-full items-center gap-1.5 px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide transition-colors hover:text-[#6366F1]"
          style={{ color: "#9A9A94" }}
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
                <Link to="/agent/connectors" className={navItem(pathname === "/agent/connectors")}>
                  <Plug className="h-4 w-4" /> Plugins
                </Link>
                <Link to="/agent/files" className={navItem(pathname === "/agent/files")}>
                  <Folder className="h-4 w-4" /> Files
                </Link>
                <Link to="/agent/memory" className={navItem(pathname === "/agent/memory")}>
                  <Brain className="h-4 w-4" /> Memory
                </Link>
                <Link to="/agent/settings" className={navItem(pathname === "/agent/settings")}>
                  <SettingsIcon className="h-4 w-4" /> Settings
                </Link>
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
