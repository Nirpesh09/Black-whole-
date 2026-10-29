import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";
import { useAgentContext } from "@/components/agent/agent-context";
import { useServerFn } from "@tanstack/react-start";
import { getThreadMessages } from "@/lib/agent-threads.functions";
import { getTelegramLink } from "@/lib/telegram-link.functions";
import { AgentFace, type FaceState } from "@/components/agent/AgentFace";
import { LiveRun, RunSummaryMessage } from "@/components/agent/run/LiveRun";
import { LiveBrowser, type BrowsedPage } from "@/components/agent/LiveBrowser";
import { AdStrip } from "@/components/ads/AdStrip";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { AgentOrb } from "@/components/agent/AgentOrb";
import { AgentStatusLine } from "@/components/agent/AgentStatusLine";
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
  Sparkles,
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
  return (message.parts ?? [])
    .filter((p: AnyPart) => p.type === "text")
    .map((p: AnyPart) => p.text as string)
    .join("");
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

/**
 * A past conversation opened from the sidebar — its stored messages become
 * the chat history. New messages continue in the normal (unthreaded) flow.
 */
function threadRowToMessage(row: {
  id: string;
  role: string;
  content: string | null;
  tool_calls: unknown;
}): UIMessage {
  const parts: AnyPart[] = [];
  const tc = row.tool_calls;
  if (Array.isArray(tc) && tc.length) {
    for (const t of tc as Array<{ type?: string; text?: string }>) {
      if (t && typeof t.text === "string" && t.text.trim()) parts.push({ type: "text", text: t.text });
    }
  }
  if (!parts.length && row.content) parts.push({ type: "text", text: row.content });
  return { id: row.id, role: row.role === "user" ? "user" : "assistant", parts } as UIMessage;
}

function SuperagentChat() {
  const search = Route.useSearch();
  const threadId = search.thread;
  const [initialMessages, setInitialMessages] = useState<UIMessage[] | null>(threadId ? null : []);
  const getMessages = useServerFn(getThreadMessages);

  useEffect(() => {
    if (!threadId) {
      setInitialMessages([]);
      return;
    }
    let alive = true;
    setInitialMessages(null);
    (async () => {
      try {
        const rows = (await getMessages({ data: { threadId } })) as Array<{
          id: string; role: string; content: string | null; tool_calls: unknown;
        }>;
        if (alive) setInitialMessages((rows ?? []).map(threadRowToMessage));
      } catch {
        if (alive) setInitialMessages([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [threadId, getMessages]);

  if (initialMessages === null) {
    return (
      <div className="flex h-[calc(100vh-8.5rem)] min-h-[34rem] items-center justify-center">
        <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground animate-pulse">
          Loading conversation…
        </span>
      </div>
    );
  }
  return <ChatInner key={threadId ?? "live"} initialMessages={initialMessages} />;
}

function ChatInner({ initialMessages }: { initialMessages: UIMessage[] }) {
  const [showTgChannels, setShowTgChannels] = useState(false);
  const { agentId, setPresence } = useAgentContext();
  const search = Route.useSearch();
  const tokenRef = useRef<string>("");
  const [input, setInput] = useState("");
  const [mobileView, setMobileView] = useState<"chat" | "browser">("chat");
  const scrollRef = useRef<HTMLDivElement>(null);
  const runStartedAt = useRef<number>(0);
  const autoRanRef = useRef(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      tokenRef.current = data.session?.access_token ?? "";
    });
  }, []);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/superagent-chat",
        prepareSendMessagesRequest: ({ messages }) => ({
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokenRef.current}`,
          },
          body: { messages, agentId },
        }),
      }),
    [agentId],
  );

  const { messages, sendMessage, status, stop } = useChat({ transport, initialMessages } as never);

  const pages = useMemo(() => browsedPages(messages as UIMessage[]), [messages]);

  const busy = status === "submitted" || status === "streaming";
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  if (busy && !runStartedAt.current) runStartedAt.current = Date.now();
  if (!busy) runStartedAt.current = 0;

  const runningTool = busy
    ? ((lastAssistant?.parts ?? []) as AnyPart[])
        .filter((p) => p.type?.startsWith("tool-") && p.state !== "output-available")
        .at(-1)
    : undefined;

  const faceState: FaceState = !busy
    ? input.trim()
      ? "listening"
      : "idle"
    : runningTool
      ? "working"
      : status === "streaming"
        ? "speaking"
        : "thinking";

  // Synchronize live agent presence across top bar and layout
  useEffect(() => {
    if (busy) {
      if (runningTool) {
        setPresence("working", 1, null);
      } else if (status === "streaming") {
        setPresence("working", 1, null);
      } else {
        setPresence("thinking", 0, null);
      }
    } else {
      setPresence("idle", 0, null);
    }
  }, [busy, runningTool, status, setPresence]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  const submit = useCallback(
    (text: string) => {
      const value = text.trim();
      if (!value || busy) return;
      setInput("");
      sendMessage({ text: value });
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
    <div className="flex h-[calc(100vh-8.5rem)] min-h-[34rem] flex-col gap-3 lg:flex-row">
      {/* Mobile switch keeps one surface visible at a time. */}
      <div className="flex gap-1 rounded-xl border border-white/10 bg-[#0d1219] p-1 lg:hidden">
        <Button
          variant={mobileView === "chat" ? "secondary" : "ghost"}
          size="sm"
          className="flex-1 text-xs font-mono"
          onClick={() => setMobileView("chat")}
        >
          <MessageSquare className="h-3.5 w-3.5 mr-1" /> Chat
        </Button>
        <Button
          variant={mobileView === "browser" ? "secondary" : "ghost"}
          size="sm"
          className="flex-1 text-xs font-mono"
          onClick={() => setMobileView("browser")}
        >
          <Globe className="h-3.5 w-3.5 mr-1" /> Live Browser {pages.length > 0 && `(${pages.length})`}
        </Button>
      </div>

      {/* Main Replit Agent Chat Panel */}
      <section
        className={`replit-panel min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/10 ${
          mobileView === "chat" ? "flex" : "hidden"
        } lg:flex`}
      >
        {/* Terminal Header Bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-black/40 px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-2.5">
            {/* Window control dots */}
            <div className="flex items-center gap-1.5 mr-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f56]/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#ffbd2e]/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#27c93f]/80" />
            </div>

            <AgentFace state={faceState} size={42} />

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  Superagent
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.2 text-[10px] font-mono text-emerald-400">
                  <span className="replit-beacon bg-emerald-400 rounded-full" />
                  Live
                </span>
              </div>
              <p className="truncate font-mono text-[11px] text-muted-foreground">
                {busy
                  ? runningTool
                    ? (toolLabel(runningTool.type)?.label ?? "Running subtask...")
                    : "Thinking through plan..."
                  : "Ready for next prompt or command"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
            <span className="hidden sm:inline-block rounded border border-white/10 bg-white/5 px-2 py-0.5">
              GPT-4.1 / Gemini Flash
            </span>
          </div>
        </div>

        {/* Messages Stream */}
        <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 workspace-scroll">
          {messages.length === 0 && (
            <div className="space-y-4 py-8 text-center">
              <AgentFace state="idle" size={88} label="Online & Listening" />
              <div className="max-w-md mx-auto">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
                  Interactive Autonomous Agent
                </h3>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  Superagent can search Google, open a real Playwright browser beside you, and execute commands in your container.
                </p>
              </div>

              <div className="mx-auto flex max-w-xl flex-wrap justify-center gap-2 pt-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    onClick={() => submit(s)}
                    className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 font-mono text-xs text-muted-foreground transition hover:border-primary/40 hover:bg-primary/10 hover:text-foreground"
                  >
                    $ {s}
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
              <div key={message.id} className="space-y-1.5">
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
                      <div className="w-full space-y-2 text-foreground">
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground select-none">
                          <div className="flex items-center gap-2">
                            <AgentOrb
                              size={14}
                              state={
                                busy && message.id === messages[messages.length - 1]?.id
                                  ? "working"
                                  : "idle"
                              }
                            />
                            <span className="font-medium text-foreground">Superagent</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(text);
                              toast.success("Output copied to clipboard");
                            }}
                            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-muted-foreground transition hover:bg-white/5 hover:text-foreground"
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
                          <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-white/5">
                            <span className="text-[10px] text-muted-foreground font-mono flex items-center gap-1 mr-1">
                              <Search className="h-3 w-3 text-cyan-400" /> Sources:
                            </span>
                            {getSources(parts).map((s, idx) => (
                              <a
                                key={idx}
                                href={s.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-mono text-cyan-400 hover:bg-cyan-500/10 hover:text-cyan-300 hover:underline border border-cyan-500/20 transition-colors"
                              >
                                <span className="max-w-[140px] truncate">{s.title}</span>
                                <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <MessageContent className="bg-[#EFEAE3] text-[#1A1A1A] font-medium rounded-2xl px-4 py-2.5 text-xs sm:text-sm">
                        <div className="whitespace-pre-wrap">{text}</div>
                      </MessageContent>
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
                        className="block mt-1"
                      >
                        <img
                          src={p.output.screenshot}
                          alt={p.output.title ? `Screenshot of ${p.output.title}` : "Screenshot"}
                          className="w-full max-w-md rounded-xl border border-white/15 shadow-xl"
                          loading="lazy"
                        />
                      </a>
                    ))}
              </div>
            );
          })}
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
            {busy && (
              <div className="px-1 pb-2">
                <AgentStatusLine
                  label={
                    runningTool
                      ? (toolLabel(runningTool.type)?.label ?? "Working…")
                      : "Thinking…"
                  }
                />
              </div>
            )}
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
              <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground/70">
                <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1">
                  <Sparkles className="h-3 w-3 text-[#F97316]" /> Auto
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1">
                  <Zap className="h-3 w-3 text-[#F97316]" /> Build
                </span>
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

      {/* Right: Replit Live Browser / Environment View */}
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
