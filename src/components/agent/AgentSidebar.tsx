import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Plus,
  MessageSquare,
  Plug,
  Folder,
  Brain,
  Settings as SettingsIcon,
  Trash2,
  Pencil,
  Check,
  X,
  Search,
  ChevronDown,
  Pin,
  PinOff,
} from "lucide-react";
import {
  listThreads,
  createThread,
  renameThread,
  deleteThread,
} from "@/lib/agent-threads.functions";
import { supabase } from "@/integrations/supabase/client";
import { useAgentContext } from "./agent-context";
import { AgentOrb } from "./AgentOrb";
import { CommandPalette } from "./CommandPalette";

type Thread = { id: string; title: string | null; updated_at: string };

function groupByDate(threads: Thread[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const startOfWeek = startOfToday - 6 * 86400000;

  const groups: { label: string; items: Thread[] }[] = [
    { label: "Today", items: [] },
    { label: "Yesterday", items: [] },
    { label: "This week", items: [] },
    { label: "Older", items: [] },
  ];
  for (const t of threads) {
    const ts = new Date(t.updated_at).getTime();
    if (ts >= startOfToday) groups[0].items.push(t);
    else if (ts >= startOfYesterday) groups[1].items.push(t);
    else if (ts >= startOfWeek) groups[2].items.push(t);
    else groups[3].items.push(t);
  }
  return groups.filter((g) => g.items.length > 0);
}

export function AgentSidebar() {
  const { agentId, threadsVersion, refreshThreads, orbState, activeSteps } = useAgentContext();
  const navigate = useNavigate();
  const listFn = useServerFn(listThreads);
  const createFn = useServerFn(createThread);
  const renameFn = useServerFn(renameThread);
  const deleteFn = useServerFn(deleteThread);

  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const activeThreadId = pathname.match(/\/agent\/([0-9a-f-]{36})/)?.[1] ?? null;

  const [threads, setThreads] = useState<Thread[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [creating, setCreating] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeAutomations, setActiveAutomations] = useState(0);

  // Collapsible section state.
  const [openSections, setOpenSections] = useState({
    pinned: true,
    conversations: true,
    workspace: true,
  });
  const toggle = (k: keyof typeof openSections) => setOpenSections((s) => ({ ...s, [k]: !s[k] }));

  // Pins persisted per-agent in localStorage.
  const pinsKey = `warp:pins:${agentId}`;
  const [pins, setPins] = useState<string[]>([]);
  useEffect(() => {
    try {
      setPins(JSON.parse(localStorage.getItem(pinsKey) || "[]"));
    } catch {
      setPins([]);
    }
  }, [pinsKey]);
  const togglePin = useCallback(
    (id: string) => {
      setPins((prev) => {
        const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
        localStorage.setItem(pinsKey, JSON.stringify(next));
        return next;
      });
    },
    [pinsKey],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const rows = await listFn({ data: { agentId } });
        if (alive) setThreads(rows as Thread[]);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      alive = false;
    };
  }, [agentId, threadsVersion, listFn]);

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

  // Cmd/Ctrl+K opens the palette.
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

  async function newChat() {
    if (creating) return;
    setCreating(true);
    try {
      const t = await createFn({ data: { agentId } });
      refreshThreads();
      navigate({ to: "/agent/$threadId", params: { threadId: (t as Thread).id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create chat");
    } finally {
      setCreating(false);
    }
  }

  async function saveRename(id: string) {
    const title = draft.trim();
    if (!title) return setEditingId(null);
    try {
      await renameFn({ data: { threadId: id, title } });
      setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, title } : t)));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not rename");
    } finally {
      setEditingId(null);
    }
  }

  async function removeThread(id: string) {
    try {
      await deleteFn({ data: { threadId: id } });
      setThreads((prev) => prev.filter((t) => t.id !== id));
      if (activeThreadId === id) navigate({ to: "/agent" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete");
    }
  }

  const pinnedThreads = useMemo(() => threads.filter((t) => pins.includes(t.id)), [threads, pins]);
  const unpinnedThreads = useMemo(
    () => threads.filter((t) => !pins.includes(t.id)),
    [threads, pins],
  );
  const dateGroups = useMemo(() => groupByDate(unpinnedThreads), [unpinnedThreads]);

  const navItem = (active: boolean) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200 ${
      active ? "bg-[rgba(99,102,241,0.12)] text-[#6366F1]" : "text-[#6B6B6B] hover:bg-[#F3F3F1]"
    }`;

  const renderThreadRow = (t: Thread) => {
    const active = t.id === activeThreadId;
    const pinned = pins.includes(t.id);
    if (editingId === t.id) {
      return (
        <div className="flex items-center gap-1 px-2 py-1" key={t.id}>
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") saveRename(t.id);
              if (e.key === "Escape") setEditingId(null);
            }}
            className="min-w-0 flex-1 rounded-md border px-2 py-1 text-sm outline-none"
            style={{ borderColor: "#E5E5E0", color: "#1A1A1A" }}
          />
          <button onClick={() => saveRename(t.id)} aria-label="Save" className="p-1 text-[#6366F1]">
            <Check className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setEditingId(null)}
            aria-label="Cancel"
            className="p-1 text-[#9A9A94]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      );
    }
    return (
      <div
        key={t.id}
        className={`group flex items-center gap-1 rounded-lg pr-1 transition-colors duration-200 ${
          active ? "bg-[rgba(99,102,241,0.1)]" : "hover:bg-[#F3F3F1]"
        }`}
      >
        <Link
          to="/agent/$threadId"
          params={{ threadId: t.id }}
          className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-sm"
          style={{ color: active ? "#6366F1" : "#1A1A1A" }}
        >
          <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
          <span className="truncate">{t.title || "New chat"}</span>
        </Link>
        <button
          onClick={() => togglePin(t.id)}
          aria-label={pinned ? "Unpin chat" : "Pin chat"}
          className={`p-1 text-[#9A9A94] transition hover:text-[#6366F1] ${pinned ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
        >
          {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
        </button>
        <button
          onClick={() => {
            setEditingId(t.id);
            setDraft(t.title || "");
          }}
          aria-label="Rename chat"
          className="p-1 text-[#9A9A94] opacity-0 transition group-hover:opacity-100 hover:text-[#6366F1]"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => removeThread(t.id)}
          aria-label="Delete chat"
          className="p-1 text-[#9A9A94] opacity-0 transition group-hover:opacity-100 hover:text-[#DC2626]"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  };

  const sectionHeader = (
    label: string,
    key: keyof typeof openSections,
    trailing?: React.ReactNode,
  ) => (
    <button
      onClick={() => toggle(key)}
      className="flex w-full items-center gap-1.5 px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide transition-colors hover:text-[#6366F1]"
      style={{ color: "#9A9A94" }}
    >
      <ChevronDown
        className={`h-3 w-3 transition-transform duration-200 ${openSections[key] ? "" : "-rotate-90"}`}
      />
      <span className="flex-1 text-left">{label}</span>
      {trailing}
    </button>
  );

  return (
    <aside
      className="flex w-64 shrink-0 flex-col rounded-2xl border"
      style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}
    >
      {/* Agent header — live orb avatar with status colour */}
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
          onClick={newChat}
          disabled={creating}
          className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-white transition-all duration-200 hover:opacity-90 disabled:opacity-60"
          style={{ background: "#6366F1" }}
        >
          <Plus className="h-4 w-4" /> New chat
        </button>

        {/* Command palette trigger */}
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

        {/* Live "Active now" indicator */}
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

      <div className="flex-1 overflow-y-auto px-2">
        {/* Pinned */}
        {pinnedThreads.length > 0 && (
          <>
            {sectionHeader("Pinned", "pinned")}
            <CollapsibleBody open={openSections.pinned}>
              <div className="space-y-0.5">{pinnedThreads.map(renderThreadRow)}</div>
            </CollapsibleBody>
          </>
        )}

        {/* Conversations grouped by date */}
        {sectionHeader("Conversations", "conversations")}
        <CollapsibleBody open={openSections.conversations}>
          {threads.length === 0 && (
            <p className="px-3 py-2 text-xs" style={{ color: "#9A9A94" }}>
              No chats yet. Start one above.
            </p>
          )}
          {dateGroups.map((g) => (
            <div key={g.label} className="mb-1">
              <div
                className="px-3 py-1 text-[10px] font-medium uppercase tracking-wide"
                style={{ color: "#C0C0B8" }}
              >
                {g.label}
              </div>
              <div className="space-y-0.5">{g.items.map(renderThreadRow)}</div>
            </div>
          ))}
        </CollapsibleBody>
      </div>

      {/* Workspace nav — collapsible */}
      <div className="border-t p-2" style={{ borderColor: "#E5E5E0" }}>
        {sectionHeader("Workspace", "workspace")}
        <CollapsibleBody open={openSections.workspace}>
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
        </CollapsibleBody>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        threads={threads}
        onNewChat={newChat}
      />
    </aside>
  );
}

function CollapsibleBody({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.24, ease: "easeOut" }}
          style={{ overflow: "hidden" }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
