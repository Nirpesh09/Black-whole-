import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Plus, SlidersHorizontal,
  ChevronDown, Crown, X, MessageCircle, Send,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useAgentContext } from "./agent-context";
import { listThreads, createThread, getThreadMessages } from "@/lib/agent-threads.functions";
import { getTelegramLink } from "@/lib/telegram-link.functions";
import { threadRowToMessage } from "@/lib/agent-thread-messages";
import { useMe } from "@/hooks/use-me";
import { toast } from "sonner";

type Thread = { id: string; title: string; updated_at: string };

/**
 * Base44-style superagent sidebar (cream theme).
 * Apps|Agent toggle, nav list, Conversations, upgrade card,
 * workspace footer. Telegram channel connect lives under Channels.
 *
 * Every nav item is wired to a real route — no dead links.
 */
export function AgentSidebar() {
  const { agentId, threadsVersion } = useAgentContext();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [threadsOpen, setThreadsOpen] = useState(true);
  const [showTg, setShowTg] = useState(false);
  const getThreads = useServerFn(listThreads);
  const newThread = useServerFn(createThread);
  const navigate = useNavigate();
  const { data: me } = useMe();
  const routerState = useRouterState();
  const activeThread = routerState.location.search.thread;

  useEffect(() => {
    if (!agentId) return;
    (async () => {
      try {
        const rows = (await getThreads({ data: { agentId } })) as Thread[];
        setThreads(rows ?? []);
      } catch {
        /* threads are best-effort */
      }
    })();
  }, [agentId, threadsVersion, getThreads]);

  const startNew = async () => {
    if (!agentId) return;
    try {
      const t = (await newThread({ data: { agentId } })) as { id: string };
      navigate({ to: "/agent/chat", search: { thread: t.id } as any });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start a conversation");
    }
  };

  const NAV = [
    { id: "new", label: "New conversation", icon: Plus, action: startNew },
    { id: "channels", label: "Channels", icon: MessageCircle, action: () => setShowTg(true) },
    { id: "settings", label: "Agent Settings", icon: SlidersHorizontal, to: "/settings" },
  ];

  return (
    <aside className="flex h-full flex-col border-r border-[#E8E3D9] bg-[#F7F5F1]">
      {/* Apps | Agent toggle */}
      <div className="px-3 pt-3">
        <div className="flex rounded-full bg-[#EDE9E1] p-1">
          <Link
            to="/"
            className="flex-1 rounded-full py-1.5 text-center text-[13px] font-medium text-[#6E6A63] hover:text-[#1A1A1A]"
          >
            Apps
          </Link>
          <span className="flex-1 rounded-full bg-white py-1.5 text-center text-[13px] font-semibold text-[#1A1A1A] shadow-sm">
            Agent
          </span>
        </div>
      </div>

      {/* Nav */}
      <nav className="mt-2 px-2">
        {NAV.map((item) => (
          item.to ? (
            <Link
              key={item.id}
              to={item.to}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14px] text-[#1A1A1A] hover:bg-black/5"
            >
              <item.icon className="h-[18px] w-[18px] text-[#6E6A63]" />
              {item.label}
            </Link>
          ) : (
            <button
              key={item.id}
              onClick={item.action}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[14px] text-[#1A1A1A] hover:bg-black/5"
            >
              <item.icon className="h-[18px] w-[18px] text-[#6E6A63]" />
              {item.label}
            </button>
          )
        ))}
      </nav>

      {/* Conversations */}
      <div className="mt-3 px-2">
        <button
          onClick={() => setThreadsOpen((v) => !v)}
          className="flex w-full items-center justify-between px-2.5 py-1.5 text-[13px] font-semibold text-[#1A1A1A]"
        >
          Conversations
          <ChevronDown className={`h-3.5 w-3.5 text-[#6E6A63] transition-transform ${threadsOpen ? "" : "-rotate-90"}`} />
        </button>
        {threadsOpen && (
          <div className="mt-1 max-h-48 space-y-0.5 overflow-y-auto">
            {threads.length === 0 ? (
              <p className="px-2.5 py-2 text-[13px] text-[#6E6A63]">No conversations yet.</p>
            ) : (
              threads.map((t) => (
                <Link
                  key={t.id}
                  to="/agent/chat"
                  search={{ thread: t.id } as any}
                  className={`block truncate rounded-lg px-2.5 py-2 text-[13px] ${
                    activeThread === t.id
                      ? "bg-black/5 font-medium text-[#1A1A1A]"
                      : "text-[#6E6A63] hover:bg-black/5 hover:text-[#1A1A1A]"
                  }`}
                >
                  {t.title || "New chat"}
                </Link>
              ))
            )}
          </div>
        )}
      </div>

      <div className="flex-1" />

      {/* Upgrade card */}
      <Link to="/pricing" className="mx-3 mb-3 block rounded-xl border border-[#E4DFD6] bg-white p-3 shadow-sm transition hover:border-[#F97316]/50 hover:shadow">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1A1A1A]">
          <Crown className="h-4 w-4 text-[#F97316]" /> Upgrade your plan
        </p>
        <p className="mt-0.5 text-xs text-[#6E6A63]">Get more out of your apps</p>
      </Link>

      {/* Workspace footer */}
      <div className="flex items-center gap-2.5 border-t border-[#E8E3D9] px-3 py-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5C518] text-xs font-bold text-[#1A1A1A]">
          {(me as any)?.name?.[0]?.toUpperCase() ?? "U"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-[#1A1A1A]">
            {(me as any)?.name ?? "My Workspace"}
          </p>
          <p className="text-[11px] text-[#6E6A63]">Pro</p>
        </div>
      </div>

      {showTg && <TelegramConnectDialog onClose={() => setShowTg(false)} />}
    </aside>
  );
}

/** Telegram: personal per-user code + t.me link, plus the mirrored chat history. */
function TelegramConnectDialog({ onClose }: { onClose: () => void }) {
  const getLink = useServerFn(getTelegramLink);
  const getThreads = useServerFn(listThreads);
  const getMessages = useServerFn(getThreadMessages);
  const { agentId } = useAgentContext();
  const navigate = useNavigate();
  const [link, setLink] = useState<{ linked: boolean; code: string | null; telegram_name: string | null; botUsername: string | null } | null>(null);
  const [tgThreadId, setTgThreadId] = useState<string | null>(null);
  const [tgMessages, setTgMessages] = useState<{ role: string; content: string }[]>([]);

  // getThreadMessages returns { role, parts } — extract plain text from text parts.

  useEffect(() => {
    (async () => {
      try {
        setLink((await getLink()) as any);
      } catch (e) {
        toast.error("Could not load Telegram status");
        onClose();
      }
    })();
  }, [getLink, onClose]);

  // When linked, load the mirrored "Telegram" thread so the chat history shows here.
  useEffect(() => {
    if (!link?.linked || !agentId) return;
    (async () => {
      try {
        const threads = (await getThreads({ data: { agentId } })) as { id: string; title: string }[];
        const tg = (threads ?? []).find((t) => t.title === "Telegram");
        if (!tg) return;
        setTgThreadId(tg.id);
        const msgs = (await getMessages({ data: { threadId: tg.id } })).map(threadRowToMessage);
        const textMsgs = (msgs ?? []).slice(-20).map((m) => ({
          role: m.role,
          content: (m.parts ?? [])
            .filter((p) => p.type === "text")
            .map((p) => p.text ?? "")
            .join(""),
        })).filter((m) => m.content.trim());
        setTgMessages(textMsgs);
      } catch {
        /* history is best-effort */
      }
    })();
  }, [link?.linked, agentId, getThreads, getMessages]);

  const botUrl = link?.botUsername && (link.linked || link.code)
    ? `https://t.me/${link.botUsername}${link.linked ? "" : "?start=" + link.code}`
    : null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-background/80 p-4" onClick={onClose}>
      <div
        className="flex max-h-[80vh] w-full max-w-md flex-col rounded-2xl border border-[#E4DFD6] bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#229ED9]">
              <Send className="h-5 w-5 text-foreground" />
            </span>
            <div>
              <h3 className="text-[15px] font-semibold text-[#1A1A1A]">Chat on Telegram</h3>
              <p className="text-xs text-[#6E6A63]">
                {link?.linked
                  ? `Connected${link.telegram_name ? ` as ${link.telegram_name}` : ""}`
                  : "Your Superagent, in your pocket"}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#6E6A63] hover:text-[#1A1A1A]" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {!link ? (
          <p className="py-6 text-center text-sm text-[#6E6A63]">Loading…</p>
        ) : link.linked ? (
          <>
            {tgMessages.length > 0 ? (
              <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto rounded-xl bg-[#F7F5F1] p-4">
                {tgMessages.map((m, i) => (
                  <div
                    key={i}
                    className={
                      m.role === "user"
                        ? "ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-[#EFEAE3] px-3.5 py-2 text-[13px] leading-relaxed text-[#1A1A1A]"
                        : "mr-auto max-w-[85%] rounded-2xl rounded-bl-md bg-foreground px-3.5 py-2 text-[13px] leading-relaxed text-[#1A1A1A] shadow-sm"
                    }
                  >
                    {m.content}
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4 rounded-xl bg-[#F7F5F1] p-4 text-center">
                <p className="text-sm text-[#6E6A63]">
                  No Telegram chats yet. Message the bot and your conversation will appear here.
                </p>
              </div>
            )}
            <div className="mt-3 flex gap-2">
              {tgThreadId && (
                <button
                  onClick={() => {
                    onClose();
                    navigate({ to: "/agent/chat", search: { thread: tgThreadId } as any });
                  }}
                  className="flex-1 rounded-xl border border-[#E4DFD6] px-4 py-2.5 text-sm font-semibold text-[#1A1A1A] hover:bg-[#F7F5F1]"
                >
                  Open full chat
                </button>
              )}
              {botUrl && (
                <a
                  href={botUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#229ED9] px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-popover"
                >
                  <Send className="h-4 w-4" /> Open Telegram
                </a>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="mt-4 text-[13px] leading-relaxed text-[#6E6A63]">
              One-time code (10 minutes) <span className="block break-all font-mono font-bold text-[#1A1A1A]">{link.code}</span>
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-[#6E6A63]">
              Open your link, tap <b>Start</b> — without your code the bot won&apos;t answer.
            </p>
            {botUrl && (
              <a
                href={botUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-[#229ED9] px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-popover"
              >
                <Send className="h-4 w-4" /> Open Telegram
              </a>
            )}
          </>
        )}
      </div>
    </div>
  );
}
