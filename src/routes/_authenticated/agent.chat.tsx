import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";
import { useAgentContext } from "@/components/agent/agent-context";
import { useServerFn } from "@tanstack/react-start";
import { createThread, getThreadMessages } from "@/lib/agent-threads.functions";
import { threadRowToMessage } from "@/lib/agent-thread-messages";
import { getTelegramLink } from "@/lib/telegram-link.functions";
import { LiveRun, RunSummaryMessage } from "@/components/agent/run/LiveRun";
import { LiveBrowser, type BrowsedPage } from "@/components/agent/LiveBrowser";
import { AdStrip } from "@/components/ads/AdStrip";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { AgentOrb } from "@/components/agent/AgentOrb";
import { AgentStatusLine } from "@/components/agent/AgentStatusLine";
import { GAME_BRIEF_HANDOFF_KEY } from "@/lib/game-mode";
import { toast } from "sonner";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Button } from "@/components/ui/button";
import {
  Globe,
  Gamepad2,
  MessageSquare,
  Search,
  TerminalSquare,
  MousePointerClick,
  Keyboard,
  Save,
  FolderOpen,
  Camera,
  Zap,
  Copy,
  ExternalLink,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/agent/chat")({
  validateSearch: (s: Record<string, unknown>): { q?: string; thread?: string } => ({
    q: typeof s.q === "string" ? s.q : undefined,
    thread: typeof s.thread === "string" ? s.thread : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Chat with Superagent — Black Whole" },
      {
        name: "description",
        content:
          "Talk to Black Whole Superagent: she searches the live web, opens pages in a real browser beside the chat and runs real commands.",
      },
      { property: "og:title", content: "Chat with Superagent — Black Whole" },
      {
        property: "og:description",
        content:
          "Talk to Black Whole Superagent: she searches the live web, opens real pages and runs real commands.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SuperagentChat,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

const STARTERS = [
  "Take a screenshot of stripe.com and show me",
  "Research the best pricing model for a solo SaaS and cite sources",
  "Open lovable.dev and tell me what you actually see",
  "Check which Node and Python versions your sandbox has",
];

function textOf(message: UIMessage) {
  const parts = (message.parts ?? []) as AnyPart[];
  // Primary: AI SDK v5 text parts
  const v5Text = parts
    .filter((p: AnyPart) => p.type === "text")
    .map((p: AnyPart) => p.text as string)
    .join("");
  if (v5Text) return v5Text;
  // Fallback: older content field (string or array)
  const c = (message as AnyPart).content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) {
    return c
      .map((p: AnyPart) => (typeof p === "string" ? p : p.text || ""))
      .join("");
  }
  return "";
}

/** Real pages the agent opened — from browse_website results and from every
 * step of the interactive browser (browser_open / click / type / scroll). */
/** Screenshots the agent captured for the user, inline in the chat. */
function capturedScreenshots(messages: UIMessage[]): string[] {
  const shots: string[] = [];
  for (const message of messages) {
    for (const part of (message.parts ?? []) as AnyPart[]) {
      if (part.type !== "tool-take_screenshot") continue;
      if (part.state === "output-available" && part.output?.ok && part.output?.screenshot) {
        const url = part.output.screenshot as string;
        if (!shots.includes(url)) shots.push(url);
      }
    }
  }
  return shots;
}

const BROWSER_PAGE_TOOLS = [
  "tool-browse_website",
  "tool-browser_open",
  "tool-browser_click",
  "tool-browser_type",
  "tool-browser_scroll",
  "tool-browser_back",
];

function browsedPages(messages: UIMessage[]): BrowsedPage[] {
  const pages: BrowsedPage[] = [];
  for (const message of messages) {
    for (const part of (message.parts ?? []) as AnyPart[]) {
      if (!BROWSER_PAGE_TOOLS.includes(part.type)) continue;
      if (part.state === "output-available" && part.output) {
        pages.push({
          url: part.output.url,
          title: part.output.title,
          status: part.output.status,
          screenshot: part.output.screenshot,
          liveUrl: part.output.liveUrl,
          text: part.output.text,
          error: part.output.error,
        });
      } else if (part.type === "tool-browser_open" && part.input?.url) {
        pages.push({ url: part.input.url, loading: true });
      }
    }
  }
  return pages;
}

function toolLabel(type: string) {
  if (type === "tool-web_search") return { icon: Search, label: "Researching the live web" };
  if (type === "tool-browse_website") return { icon: Globe, label: "Opening the page" };
  if (type === "tool-browser_open") return { icon: Globe, label: "Opening in the real browser" };
  if (type === "tool-browser_click")
    return { icon: MousePointerClick, label: "Clicking in the browser" };
  if (type === "tool-browser_type") return { icon: Keyboard, label: "Typing in the browser" };
  if (type === "tool-browser_press_key") return { icon: Keyboard, label: "Pressing a key" };
  if (type === "tool-browser_scroll")
    return { icon: MousePointerClick, label: "Scrolling the page" };
  if (type === "tool-browser_back") return { icon: Globe, label: "Going back a page" };
  if (type === "tool-browser_extract") return { icon: Globe, label: "Reading the full page" };
  if (type === "tool-take_screenshot")
    return { icon: Camera, label: "Taking a screenshot for you" };
  if (type === "tool-run_skill") return { icon: Zap, label: "Running a skill" };
  if (type === "tool-remember") return { icon: Save, label: "Saving to memory" };
  if (type === "tool-recall_memory") return { icon: Save, label: "Recalling memory" };
  if (type === "tool-list_projects") return { icon: FolderOpen, label: "Listing projects" };
  if (type === "tool-run_command")
    return { icon: TerminalSquare, label: "Running a command in the sandbox" };
  if (type === "tool-fetch_url") return { icon: Globe, label: "Fetching a URL" };
  if (type === "tool-check_site_online")
    return { icon: Globe, label: "Checking if the site is online" };
  return null;
}

function getSources(parts: AnyPart[]): { title: string; url: string }[] {
  const sources: { title: string; url: string }[] = [];
  for (const p of parts ?? []) {
    if (
      p.type === "tool-web_search" &&
      p.state === "output-available" &&
      Array.isArray(p.output?.results)
    ) {
      for (const r of p.output.results) {
        if (r?.url && !sources.some((s) => s.url === r.url)) {
          sources.push({ title: r.title || r.name || r.url, url: r.url });
        }
      }
    }
  }
  return sources;
}

/** A past conversation opened from the sidebar retains its thread on follow-up. */
function SuperagentChat() {
  const search = Route.useSearch();
  const threadId = search.thread;
  const [loaded, setLoaded] = useState<{ threadId: string; messages: UIMessage[] }>();
  const getMessages = useServerFn(getThreadMessages);

  useEffect(() => {
    if (!threadId) return;
    let alive = true;
    (async () => {
      try {
        const rows = await getMessages({ data: { threadId } });
        if (alive) setLoaded({ threadId, messages: (rows ?? []).map(threadRowToMessage) });
      } catch {
        if (alive) {
          toast.error("Could not load the conversation.");
          setLoaded({ threadId, messages: [] });
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [threadId, getMessages]);

  if (threadId && loaded?.threadId !== threadId) {
    return (
      <div className="flex h-[calc(100vh-8.5rem)] min-h-[34rem] items-center justify-center bg-[#F7F5F1]">
        <div className="flex flex-col items-center gap-3">
          <span className="text-lg text-[#2F5BFF]">✦</span>
          <span className="text-xs text-[#6E6A63]">Loading conversation…</span>
        </div>
      </div>
    );
  }
  return (
    <ChatInner
      key={threadId ?? "live"}
      threadId={threadId}
      initialMessages={threadId ? (loaded?.messages ?? []) : []}
    />
  );
}

function ChatInner({ initialMessages, threadId }: { initialMessages: UIMessage[]; threadId?: string }) {
  const [showTgChannels, setShowTgChannels] = useState(false);
  const { agentId, setPresence, refreshThreads } = useAgentContext();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const createConversation = useServerFn(createThread);
  const activeThreadRef = useRef(threadId);
  const [input, setInput] = useState("");
  const [mobileView, setMobileView] = useState<"chat" | "browser">("chat");
  const scrollRef = useRef<HTMLDivElement>(null);
  const runStartedAt = useRef<number>(0);
  const autoRanRef = useRef(false);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/superagent-chat",
        prepareSendMessagesRequest: async ({ messages }) => {
          const { data } = await supabase.auth.getSession();
          if (!data.session) throw new Error("Your session expired. Sign in and try again.");
          if (!activeThreadRef.current && agentId) {
            const firstUser = messages.find((message) => message.role === "user");
            const title = firstUser && textOf(firstUser).slice(0, 80);
            const thread = await createConversation({ data: { agentId, title } });
            activeThreadRef.current = thread.id;
            refreshThreads();
          }
          return {
            headers: { Authorization: `Bearer ${data.session.access_token}` },
            body: { messages, agentId, threadId: activeThreadRef.current },
          };
        },
      }),
    [agentId, createConversation, refreshThreads],
  );

  const { messages, sendMessage, status, stop, error } = useChat({
    transport,
    messages: initialMessages,
  });

  const pages = useMemo(() => browsedPages(messages as UIMessage[]), [messages]);

  const busy = status === "submitted" || status === "streaming";
  const latest = messages.at(-1);
  const activeParts = (latest?.role === "assistant" ? latest.parts : []) as AnyPart[];
  const startedTools = activeParts.filter((part) => part.type?.startsWith("tool-"));
  if (busy && !runStartedAt.current) runStartedAt.current = Date.now();
  if (!busy) runStartedAt.current = 0;

  const runningTool = busy
    ? startedTools
        .filter((part) => part.state === "input-streaming" || part.state === "input-available")
        .at(-1)
    : undefined;

  // Synchronize live agent presence across top bar and layout
  useEffect(() => {
    const presence = busy
      ? runningTool || status === "streaming"
        ? "working"
        : "thinking"
      : "idle";
    setPresence(presence, busy ? startedTools.length : 0, null);
    return () => setPresence("idle", 0, null);
  }, [busy, runningTool, startedTools.length, status, setPresence]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  const submit = useCallback(
    (text: string) => {
      const value = text.trim();
      if (!value || busy) return;
      setInput("");
      void sendMessage({ text: value });
    },
    [busy, sendMessage],
  );

  // Auto-run if query param was passed from the launcher
  useEffect(() => {
    if (search.q && !autoRanRef.current && messages.length === 0 && !busy) {
      autoRanRef.current = true;
      submit(search.q);
    }
  }, [search.q, messages.length, busy, submit]);

  return (
    <div className="flex h-[calc(100vh-8.5rem)] min-h-[34rem] flex-col gap-3 bg-[#F7F5F1] lg:flex-row">
      {/* Mobile switch keeps one surface visible at a time. */}
      <div className="flex gap-1 rounded-xl border border-[#E4DFD6] bg-white p-1 lg:hidden">
        <Button
          variant="ghost"
          size="sm"
          className={`flex-1 text-xs ${mobileView === "chat" ? "bg-[#1A1A1A] text-white hover:bg-[#1A1A1A] hover:text-white" : "text-[#6E6A63]"}`}
          onClick={() => setMobileView("chat")}
        >
          <MessageSquare className="h-3.5 w-3.5 mr-1" /> Chat
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className={`flex-1 text-xs ${mobileView === "browser" ? "bg-[#1A1A1A] text-white hover:bg-[#1A1A1A] hover:text-white" : "text-[#6E6A63]"}`}
          onClick={() => setMobileView("browser")}
        >
          <Globe className="h-3.5 w-3.5 mr-1" /> Live Browser {pages.length > 0 && `(${pages.length})`}
        </Button>
      </div>

      {/* Main chat column */}
      <section
        className={`min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[#E8E3D9] bg-[#F7F5F1] ${
          mobileView === "chat" ? "flex" : "hidden"
        } lg:flex`}
      >
        {/* Messages Stream */}
        <div ref={scrollRef} className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-6 sm:px-6">
          {messages.length === 0 && (
            <div className="mx-auto max-w-xl space-y-5 py-10 text-center">
              <div className="flex justify-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2F5BFF] text-2xl text-white">
                  ✦
                </span>
              </div>
              <div>
                <h3 className="text-[15px] font-semibold text-[#1A1A1A]">
                  What do you want to build or find out?
                </h3>
                <p className="mt-1 text-[13px] leading-relaxed text-[#6E6A63]">
                  I search the live web, open pages in a real browser beside you, and run real commands.
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    onClick={() => submit(s)}
                    className="rounded-full border border-[#E4DFD6] bg-white px-3.5 py-1.5 text-xs text-[#1A1A1A] shadow-sm transition hover:border-[#2F5BFF]/50 hover:shadow"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message) => {
            const parts = (message.parts ?? []) as AnyPart[];
            const text = textOf(message as UIMessage);
            const tools = parts.filter((p) => p.type?.startsWith("tool-"));
            return (
              <div key={message.id} className="mx-auto w-full max-w-[760px] space-y-1.5">
                {message.role === "assistant" &&
                  tools.length > 0 &&
                  (busy && message.id === messages[messages.length - 1]?.id ? (
                    <LiveRun parts={parts} streaming startedAt={runStartedAt.current} />
                  ) : (
                    <RunSummaryMessage parts={parts} messageId={message.id} hideBody />
                  ))}
                {text && (
                  <Message from={message.role === "user" ? "user" : "assistant"}>
                    {message.role === "assistant" ? (
                      <div className="w-full space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-[#6E6A63] select-none">
                          <div className="flex items-center gap-2">
                            <AgentOrb
                              size={14}
                              state={
                                busy && message.id === messages[messages.length - 1]?.id
                                  ? "working"
                                  : "idle"
                              }
                            />
                            <span className="font-medium text-[#1A1A1A]">Superagent</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(text);
                              toast.success("Output copied to clipboard");
                            }}
                            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-[#6E6A63] transition hover:bg-black/5 hover:text-[#1A1A1A]"
                            title="Copy output"
                          >
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </button>
                        </div>

                        <div className="prose max-w-none text-[15px] leading-[1.6] text-[#1A1A1A] overflow-x-auto">
                          <MessageResponse>{text}</MessageResponse>
                        </div>

                        {/* Perplexity-style Research Sources Ribbon */}
                        {getSources(parts).length > 0 && (
                          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#E8E3D9] pt-2.5">
                            <span className="mr-1 flex items-center gap-1 font-mono text-[10px] text-[#6E6A63]">
                              <Search className="h-3 w-3 text-[#2F5BFF]" /> Sources:
                            </span>
                            {getSources(parts).map((s, idx) => (
                              <a
                                key={idx}
                                href={s.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-[#E4DFD6] bg-white px-2 py-0.5 font-mono text-[10px] text-[#2F5BFF] transition-colors hover:border-[#2F5BFF]/40 hover:underline"
                              >
                                <span className="max-w-[140px] truncate">{s.title}</span>
                                <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex justify-end">
                        <div className="max-w-[85%]">
                          <p className="mb-1 text-right text-[11px] font-medium text-[#6E6A63]">You</p>
                          <MessageContent className="rounded-2xl bg-[#EFEAE3] px-4 py-2.5 text-xs text-[#1A1A1A] font-medium sm:text-sm">
                            <div className="whitespace-pre-wrap">{text}</div>
                          </MessageContent>
                        </div>
                      </div>
                    )}
                  </Message>
                )}
                {message.role === "assistant" &&
                  parts
                    .filter(
                      (p) =>
                        p.type === "tool-take_screenshot" &&
                        p.state === "output-available" &&
                        p.output?.ok &&
                        p.output?.screenshot,
                    )
                    .map((p, i) => (
                      <a
                        key={`${message.id}-shot-${i}`}
                        href={p.output.screenshot}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 block"
                      >
                        <img
                          src={p.output.screenshot}
                          alt={p.output.title ? `Screenshot of ${p.output.title}` : "Screenshot"}
                          className="w-full max-w-md rounded-xl border border-[#E4DFD6] shadow-sm"
                          loading="lazy"
                        />
                      </a>
                    ))}
              </div>
            );
          })}

          {busy && (
            <div className="mx-auto w-full max-w-[760px]">
              <AgentStatusLine
                startedAt={runStartedAt.current}
                steps={startedTools.length}
                label={
                  runningTool
                    ? (toolLabel(runningTool.type)?.label ?? "Working…")
                    : status === "streaming" && activeParts.some((part) => part.type === "text")
                      ? "Writing the response…"
                      : "Thinking…"
                }
              />
            </div>
          )}
          {error && !busy && (
            <div
              role="alert"
              className="mx-auto max-w-[760px] rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              {error.message.startsWith("Your session expired")
                ? error.message
                : "The run ended before Superagent could finish. Review any completed steps above."}
            </div>
          )}
        </div>

        {/* Base44-style composer */}
        <div className="mx-auto w-full max-w-[760px] px-4 pb-4">
          {/* Channels strip */}
          <div className="mb-2 flex items-center gap-2 overflow-x-auto">
            <span className="shrink-0 text-xs text-[#6E6A63]">Chat with me from an app you already use</span>
            <button
              onClick={() => setShowTgChannels(true)}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-[#E4DFD6] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1A1A] shadow-sm hover:border-[#229ED9]"
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#229ED9] text-[9px] font-bold text-white">T</span>
              Telegram
            </button>
            <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-[#E4DFD6] bg-white px-3 py-1.5 text-xs text-[#6E6A63]">
              WhatsApp
            </span>
            <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-[#E4DFD6] bg-white px-3 py-1.5 text-xs text-[#6E6A63]">
              Slack
            </span>
          </div>
          <PromptInput
            onSubmit={() => submit(input)}
            className={
              busy
                ? "border-[#2F5BFF]/40 bg-white shadow-[0_8px_30px_rgba(0,0,0,0.08)]"
                : "border-[#E4DFD6] bg-white shadow-[0_8px_30px_rgba(0,0,0,0.06)] focus-within:border-[#2F5BFF]/50"
            }
            style={{ borderRadius: "16px" }}
          >
            <PromptInputTextarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={
                busy
                  ? "Anything else while you wait?"
                  : "Type a message..."
              }
              className="text-xs sm:text-sm"
            />
            <PromptInputFooter className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-1.5 text-[10px] text-[#6E6A63]">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    try {
                      const brief = input.trim();
                      if (brief) sessionStorage.setItem(GAME_BRIEF_HANDOFF_KEY, brief);
                      else sessionStorage.removeItem(GAME_BRIEF_HANDOFF_KEY);
                    } catch {
                      if (input.trim()) {
                        toast.error(
                          "Could not transfer this draft. Copy your brief before opening Game Agent.",
                        );
                        return;
                      }
                    }
                    void navigate({ to: "/agent/games" });
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E4DFD6] bg-[#F7F5F1] px-2 py-1 font-medium hover:bg-[#EFEAE3] disabled:opacity-50"
                >
                  <Gamepad2 className="h-3 w-3 text-[#2F5BFF]" />
                  {input.trim() ? "Send draft to Game Agent" : "Open Game Agent"}
                </button>
              </div>
              <PromptInputSubmit
                status={busy ? "streaming" : undefined}
                onClick={busy ? () => stop() : undefined}
              />
            </PromptInputFooter>
          </PromptInput>
        </div>
        <AdStrip slot="7391204865" placement="bar" />
      </section>

      {showTgChannels && <TelegramChannelsDialog onClose={() => setShowTgChannels(false)} />}

      {/* Right: Live Browser */}
      <section
        className={`min-h-0 w-full flex-col lg:flex lg:max-w-md ${
          mobileView === "browser" ? "flex flex-1" : "hidden"
        }`}
      >
        <LiveBrowser pages={pages} />
      </section>
    </div>
  );
}

/** Telegram connect dialog for the channels strip. */
function TelegramChannelsDialog({ onClose }: { onClose: () => void }) {
  const getLink = useServerFn(getTelegramLink);
  const [link, setLink] = useState<{ linked: boolean; code: string | null; telegram_name: string | null; botUsername: string | null } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setLink((await getLink()) as any);
      } catch {
        onClose();
      }
    })();
  }, [getLink, onClose]);

  const botUrl = link?.botUsername && link?.code
    ? `https://t.me/${link.botUsername}?start=${link.code}`
    : null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl border border-[#E4DFD6] bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-[15px] font-semibold text-[#1A1A1A]">Chat on Telegram</h3>
        {!link ? (
          <p className="py-6 text-center text-sm text-[#6E6A63]">Loading…</p>
        ) : link.linked ? (
          <p className="mt-3 text-sm text-[#1A1A1A]">
            Connected{link.telegram_name ? ` as ${link.telegram_name}` : ""}. Message the bot anytime.
          </p>
        ) : (
          <>
            <p className="mt-3 text-[13px] text-[#6E6A63]">
              Your code: <span className="font-mono font-bold text-[#1A1A1A]">{link.code}</span>
            </p>
            {botUrl && (
              <a href={botUrl} target="_blank" rel="noreferrer"
                className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-[#229ED9] px-4 py-2.5 text-sm font-semibold text-white">
                Open Telegram
              </a>
            )}
          </>
        )}
      </div>
    </div>
  );
}
