import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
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
} from "lucide-react";
import {
  listThreads,
  createThread,
  renameThread,
  deleteThread,
} from "@/lib/agent-threads.functions";
import { useAgentContext } from "./agent-context";

type Thread = { id: string; title: string | null; updated_at: string };

export function AgentSidebar() {
  const { agentId, threadsVersion, refreshThreads } = useAgentContext();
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

  const navItem = (active: boolean) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
      active ? "bg-[rgba(99,102,241,0.12)] text-[#6366F1]" : "text-[#6B6B6B] hover:bg-[#F3F3F1]"
    }`;

  return (
    <aside
      className="flex w-64 shrink-0 flex-col rounded-2xl border"
      style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}
    >
      <div className="p-3">
        <button
          onClick={newChat}
          disabled={creating}
          className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
          style={{ background: "#6366F1" }}
        >
          <Plus className="h-4 w-4" /> New chat
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2">
        <div className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide" style={{ color: "#9A9A94" }}>
          Conversations
        </div>
        {threads.length === 0 && (
          <p className="px-3 py-2 text-xs" style={{ color: "#9A9A94" }}>
            No chats yet. Start one above.
          </p>
        )}
        <ul className="space-y-0.5">
          {threads.map((t) => {
            const active = t.id === activeThreadId;
            return (
              <li key={t.id}>
                {editingId === t.id ? (
                  <div className="flex items-center gap-1 px-2 py-1">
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
                    <button onClick={() => setEditingId(null)} aria-label="Cancel" className="p-1 text-[#9A9A94]">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div
                    className={`group flex items-center gap-1 rounded-lg pr-1 ${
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
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-0.5 border-t p-2" style={{ borderColor: "#E5E5E0" }}>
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
    </aside>
  );
}
