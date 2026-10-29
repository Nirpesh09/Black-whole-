import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Plus, Zap, Plug, StickyNote, SlidersHorizontal, MoreHorizontal,
  ChevronDown, Crown, X, MessageCircle, Send,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useAgentContext } from "./agent-context";
import { listThreads, createThread } from "@/lib/agent-threads.functions";
import { getTelegramLink } from "@/lib/telegram-link.functions";
import { useMe } from "@/hooks/use-me";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

type Thread = { id: string; title: string; updated_at: string };

/**
 * Base44-style superagent sidebar (cream theme).
 * Apps|Agent toggle, nav list, Conversations, setup card, upgrade card,
 * workspace footer. Telegram channel connect lives under Channels.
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
  const activeThread = new URLSearchParams(routerState.location.search).get("thread");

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
    { id: "workflows", label: "Workflows", icon: Zap, to: "/agent/workflows" },
    { id: "plugins", label: "Plugins", icon: Plug, to: "/agent/plugins" },
    { id: "channels", label: "Channels", icon: MessageCircle, action: () => setShowTg(true) },
    { id: "notes", label: "Notes", icon: StickyNote, to: "/agent/notes" },
    { id: "settings", label: "Agent Settings", icon: SlidersHorizontal, to: "/agent/settings" },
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
        <button className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[14px] text-[#1A1A1A] hover:bg-black/5">
          <MoreHorizontal className="h-[18px] w-[18px] text-[#6E6A63]" />
          More
        </button>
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

      {/* Setup card */}
      <div className="mx-3 mb-2 rounded-xl border border-[#E4DFD6] bg-white p-3 shadow-sm">
        <div className="flex items-start justify-between">
          <p className="text-[13px] font-semibold text-[#1A1A1A]">Set up your Superagent</p>
          <button className="text-[#6E6A63] hover:text-[#1A1A1A]" aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <p className="mt-0.5 text-xs text-[#6E6A63]">2 of 5 complete</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#EDE9E1]">
          <div className="h-full w-[40%] rounded-full bg-[#2F5BFF]" />
        </div>
        <Button size="sm" variant="outline" className="mt-2.5 w-full rounded-lg border-[#E4DFD6] text-[13px]">
          Finish setup
        </Button>
      </div>

      {/* Upgrade card */}
      <div className="mx-3 mb-3 rounded-xl border border-[#E4DFD6] bg-white p-3 shadow-sm">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1A1A1A]">
          <Crown className="h-4 w-4 text-[#F97316]" /> Upgrade your plan
        </p>
        <p className="mt-0.5 text-xs text-[#6E6A63]">Get more out of your apps</p>
      </div>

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
        <ChevronDown className="h-4 w-4 text-[#6E6A63]" />
      </div>

      {showTg && <TelegramConnectDialog onClose={() => setShowTg(false)} />}
    </aside>
  );
}

/** Connect Telegram: personal per-user code + t.me link. */
function TelegramConnectDialog({ onClose }: { onClose: () => void }) {
  const getLink = useServerFn(getTelegramLink);
  const [link, setLink] = useState<{ linked: boolean; code: string | null; telegram_name: string | null; botUsername: string | null } | null>(null);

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

  const botUrl = link?.botUsername && link?.code
    ? `https://t.me/${link.botUsername}?start=${link.code}`
    : null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-2xl border border-[#E4DFD6] bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#229ED9]">
              <Send className="h-5 w-5 text-white" />
            </span>
            <div>
              <h3 className="text-[15px] font-semibold text-[#1A1A1A]">Chat on Telegram</h3>
              <p className="text-xs text-[#6E6A63]">Your Superagent, in your pocket</p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#6E6A63] hover:text-[#1A1A1A]" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {!link ? (
          <p className="py-6 text-center text-sm text-[#6E6A63]">Loading…</p>
        ) : link.linked ? (
          <div className="mt-4 rounded-xl bg-[#F7F5F1] p-4 text-center">
            <p className="text-sm font-medium text-[#1A1A1A]">
              Connected{link.telegram_name ? ` as ${link.telegram_name}` : ""}
            </p>
            <p className="mt-1 text-xs text-[#6E6A63]">
              Message the bot anytime — replies appear here and in Telegram.
            </p>
          </div>
        ) : (
          <>
            <p className="mt-4 text-[13px] leading-relaxed text-[#6E6A63]">
              Your personal code: <span className="font-mono font-bold text-[#1A1A1A]">{link.code}</span>
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-[#6E6A63]">
              Open your link, tap <b>Start</b> — without your code the bot won't answer.
            </p>
            {botUrl && (
              <a
                href={botUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-[#229ED9] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E8AC0]"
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
