import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";
import { useAgentContext } from "@/components/agent/agent-context";
import { AgentFace, type FaceState } from "@/components/agent/AgentFace";
import { LiveRun, RunSummaryMessage } from "@/components/agent/run/LiveRun";
import { LiveBrowser, type BrowsedPage } from "@/components/agent/LiveBrowser";
import { AgentOrb, orbStateFor } from "@/components/agent/ThinkingOrb";
import { AdStrip } from "@/components/ads/AdStrip";
import { Message, MessageContent } from "@/components/ai-elements/message";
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
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/agent/chat")({
  head: () => ({
    meta: [
      { title: "Chat with Superagent — Black Hole" },
      {
        name: "description",
        content:
          "Talk to Black Hole Superagent: she searches the live web, opens pages in a real browser beside the chat and runs real commands.",
      },
      { property: "og:title", content: "Chat with Superagent — Black Hole" },
      {
        property: "og:description",
        content:
          "Talk to Black Hole Superagent: she searches the live web, opens real pages and runs real commands.",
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

function SuperagentChat() {
  const { agentId } = useAgentContext();
  const tokenRef = useRef<string>("");
  const [input, setInput] = useState("");
  const [mobileView, setMobileView] = useState<"chat" | "browser">("chat");
  const scrollRef = useRef<HTMLDivElement>(null);
  const runStartedAt = useRef<number>(0);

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

  const { messages, sendMessage, status, stop } = useChat({ transport });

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

  return (
    <div className="flex h-[calc(100vh-9.5rem)] min-h-[32rem] flex-col gap-3 lg:flex-row">
      {/* Mobile switch keeps one surface visible at a time. */}
      <div className="flex gap-1 rounded-lg border border-border bg-card p-1 lg:hidden">
        <Button
          variant={mobileView === "chat" ? "secondary" : "ghost"}
          size="sm"
          className="flex-1"
          onClick={() => setMobileView("chat")}
        >
          <MessageSquare className="h-4 w-4" /> Chat
        </Button>
        <Button
          variant={mobileView === "browser" ? "secondary" : "ghost"}
          size="sm"
          className="flex-1"
          onClick={() => setMobileView("browser")}
        >
          <Globe className="h-4 w-4" /> Browser {pages.length > 0 && `(${pages.length})`}
        </Button>
      </div>

      <section
        className={`studio-panel min-h-0 flex-1 flex-col overflow-hidden rounded-3xl ${
          mobileView === "chat" ? "flex" : "hidden"
        } lg:flex`}
      >
        <div className="relative flex items-center gap-3 border-b border-border px-4 py-3 before:absolute before:inset-x-0 before:bottom-0 before:h-px before:bg-primary/30 before:shadow-[0_0_18px_#38d9f5]">
          <AgentFace state={faceState} size={56} />
          <div className="min-w-0">
            <h1 className="font-display text-base font-semibold text-foreground">Superagent</h1>
            <p className="flex items-center gap-2 truncate text-xs text-muted-foreground">
              {busy && <AgentOrb state={orbStateFor(runningTool?.type)} speed={1.15} />}
              <span className="truncate">
                {busy
                  ? runningTool
                    ? (toolLabel(runningTool.type)?.label ?? "Working")
                    : "Thinking it through"
                  : "She searches, browses and runs real commands for you."}
              </span>
            </p>
          </div>
        </div>

        <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 && (
            <div className="space-y-3 py-6 text-center">
              <AgentFace state="idle" size={96} label="Say hello" />
              <div className="mx-auto flex max-w-xl flex-wrap justify-center gap-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    onClick={() => submit(s)}
                    className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground"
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
              <div key={message.id} className="space-y-1.5">
                {message.role === "assistant" &&
                  tools.length > 0 &&
                  (busy && message.id === messages[messages.length - 1]?.id ? (
                    <LiveRun parts={parts} streaming startedAt={runStartedAt.current} />
                  ) : (
                    <RunSummaryMessage parts={parts} messageId={message.id} />
                  ))}
                {text && (
                  <Message from={message.role === "user" ? "user" : "assistant"}>
                    <MessageContent>
                      <div className="whitespace-pre-wrap text-sm leading-6">{text}</div>
                    </MessageContent>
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
                          className="w-full max-w-md rounded-xl border border-border shadow-lg"
                          loading="lazy"
                        />
                      </a>
                    ))}
              </div>
            );
          })}
        </div>

        <div className="border-t border-border p-3">
          <PromptInput
            onSubmit={() => submit(input)}
            className={
              busy
                ? "border-primary/50 shadow-[0_0_28px_rgba(56,217,245,.14)]"
                : "border-border bg-black/30"
            }
          >
            <PromptInputTextarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask Superagent anything — she will search, browse and run it for real"
            />
            <PromptInputFooter className="justify-end">
              <PromptInputSubmit
                status={busy ? "streaming" : undefined}
                onClick={busy ? () => stop() : undefined}
              />
            </PromptInputFooter>
          </PromptInput>
        </div>
        <AdStrip slot="7391204865" placement="bar" />
      </section>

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
