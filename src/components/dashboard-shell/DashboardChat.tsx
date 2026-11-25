import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useServerFn } from "@tanstack/react-start";
import { Globe, Monitor, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  releaseBrowserControl,
  takeBrowserControl,
} from "@/lib/superagent-browser.functions";
import { MessageResponse } from "@/components/ai-elements/message";
import { RectanglePromptBar } from "@/components/ui/RectanglePromptBar";
import { useMe } from "@/hooks/use-me";
import { SlashMenu } from "./SlashMenu";
import { MissionDialog } from "./MissionDialog";
import { useSlashCommands } from "./useSlashCommands";
import { createThread, getThreadMessages } from "@/lib/agent-threads.functions";
import { threadRowToMessage } from "@/lib/agent-thread-messages";
import { useFableAccess } from "@/components/agent/FablePicker";
import { FableModelBar, useFableSelection } from "@/components/agent/FableModelBar";
import type { FableSelection } from "@/lib/fable-models";
import { cn } from "@/lib/utils";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

function textOf(message: UIMessage): string {
  const parts = (message.parts ?? []) as AnyPart[];
  const v5 = parts
    .filter((p: AnyPart) => p.type === "text")
    .map((p: AnyPart) => p.text as string)
    .join("");
  if (v5) return v5;
  const c = (message as AnyPart).content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) {
    return c.map((p: AnyPart) => (typeof p === "string" ? p : p.text || "")).join("");
  }
  return "";
}

const CHAT_STARTERS = [
  {
    label: "Explain a project",
    prompt: "Explain how my latest project works, in plain language.",
  },
  {
    label: "Research something",
    prompt: "Research the best pricing model for a solo SaaS and cite live sources.",
  },
  {
    label: "Check my projects",
    prompt: "List my projects and tell me which ones I haven't touched in a while.",
  },
];

/** Browser tool calls — the same set agent.chat.tsx treats as the agent
 * using the real browser (its browsed-pages list + step labels). */
const BROWSER_TOOL_TYPES = [
  "tool-browse_website",
  "tool-browser_open",
  "tool-browser_click",
  "tool-browser_type",
  "tool-browser_press_key",
  "tool-browser_scroll",
  "tool-browser_back",
  "tool-browser_extract",
];

/** Live step labels for the activity row: the agent's current tool call,
 * in plain words. Tool names are the superagent-chat route's real tool
 * ids (part type is `tool-<name>`). Anything unlisted falls back to
 * "Working…"; plain text streaming with no tool call is "Thinking…". */
const TOOL_STEP_LABELS: Record<string, string> = {
  web_search: "Searching…",
  browse_website: "Browsing the web…",
  browser_open: "Browsing the web…",
  browser_click: "Browsing the web…",
  browser_type: "Browsing the web…",
  browser_press_key: "Browsing the web…",
  browser_scroll: "Browsing the web…",
  browser_back: "Browsing the web…",
  browser_extract: "Browsing the web…",
  fetch_url: "Browsing the web…",
  check_site_online: "Checking the site…",
  site_write_file: "Writing code…",
  site_delete_file: "Writing code…",
  site_read_files: "Reading your site…",
  site_overview: "Reading your site…",
  site_messages: "Checking site messages…",
  site_publish: "Publishing your site…",
  run_command: "Running a command…",
  run_skill: "Running a skill…",
  take_screenshot: "Taking a screenshot…",
  list_projects: "Checking your projects…",
  remember: "Remembering…",
  recall_memory: "Remembering…",
  recall_chapters: "Remembering…",
  save_chapter: "Remembering…",
};

function stepLabelForTool(toolName: string): string {
  return TOOL_STEP_LABELS[toolName] ?? "Working…";
}

/** Small dark "+" menu for the chat prompt bar: real prompt actions only.
 * There is no file-upload path in the chat API, so no fake Attach row. */
function ChatPlusMenu({ onPrompt }: { onPrompt: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open ]);
  const actions = [
    { label: "Browse a website", hint: "Open a real page and report back", prompt: "Open https:// and tell me what is on the page" },
    { label: "Deep research", hint: "Live web search with sources", prompt: "Research this and cite live sources: " },
    { label: "Explain a project", hint: "Plain-language summary of a build", prompt: "Explain how my latest project works, in plain language." },
  ];
  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="More options"
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-md text-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <Plus className={cn("h-4 w-4 transition-transform", open && "rotate-45")} />
      </button>
      {open && (
        <div className="absolute bottom-11 left-0 z-30 w-72 overflow-hidden rounded-xl border border-border bg-popover shadow-[0_16px_48px_-8px_rgba(0,0,0,0.25)]">
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => {
                onPrompt(a.prompt);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-accent"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-foreground">{a.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{a.hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Dashboard Superagent mode — a normal AI chat (ChatGPT/Claude-style) wired to
 * Black Whole's real superagent chat backend: the same /api/superagent-chat
 * stream the /agent/chat page uses, with the model auto-selected server-side
 * (never shown). Messages persist to agent_messages under the tab's thread
 * (created on the first send), so the thread shows up in the Superagent list
 * and reloads on revisit. No canned replies anywhere.
 */
export function DashboardChat({
  agentId,
  threadId,
  onThreadCreated,
  onCloseTab,
  onFocusPrompt,
}: {
  agentId: string | null;
  threadId: string | null;
  onThreadCreated: (threadId: string, title: string) => void;
  onCloseTab: () => void;
  onFocusPrompt?: (focus: () => void) => void;
}) {
  const [prompt, setPrompt] = useState("");
  const slash = useSlashCommands("chat");
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<string | null>(threadId);
  const sentRef = useRef(false);
  const prevStatusRef = useRef<string>("");

  useEffect(() => {
    threadRef.current = threadId;
  }, [threadId]);

  useEffect(() => {
    onFocusPrompt?.(() => promptRef.current?.focus());
  }, [onFocusPrompt]);

  // No loading gate here on purpose, and ChatInner is NOT keyed by
  // threadId: unmounting the chat the moment a tab gained its thread id
  // (or the user opened a thread) aborted the in-flight stream, wiped
  // the reply from the screen, and kept the server from ever saving it
  // — the thread then reopened empty forever. History loads inside
  // ChatInner via setMessages, without ever unmounting useChat.
  return (
    <ChatInner
      agentId={agentId}
      threadId={threadId}
      threadRef={threadRef}
      sentRef={sentRef}
      prevStatusRef={prevStatusRef}
      scrollRef={scrollRef}
      prompt={prompt}
      setPrompt={setPrompt}
      promptRef={promptRef}
      slash={slash}
      closeAfterReply={slash.chips.closeAfter}
      onCloseTab={onCloseTab}
      onThreadCreated={onThreadCreated}
    />
  );
}

function ChatInner({
  agentId,
  threadId,
  threadRef,
  sentRef,
  prevStatusRef,
  scrollRef,
  prompt,
  setPrompt,
  promptRef,
  slash,
  closeAfterReply,
  onCloseTab,
  onThreadCreated,
}: {
  agentId: string | null;
  threadId: string | null;
  threadRef: { current: string | null };
  sentRef: { current: boolean };
  prevStatusRef: { current: string };
  scrollRef: React.RefObject<HTMLDivElement | null>;
  prompt: string;
  setPrompt: (v: string) => void;
  promptRef: React.RefObject<HTMLTextAreaElement | null>;
  slash: ReturnType<typeof useSlashCommands>;
  closeAfterReply: boolean;
  onCloseTab: () => void;
  onThreadCreated: (threadId: string, title: string) => void;
}) {
  const tokenRef = useRef<string>("");
  // Supabase access tokens expire after an hour. This ref used to be filled once
  // on mount, so a long-lived chat tab started sending a dead credential and the
  // super agent answered "Unauthorized" until a reload. Supabase refreshes the
  // session in the background; keep the ref in step with every refresh so the
  // send path never holds an expired token.
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) tokenRef.current = session.access_token;
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const [creatingThread, setCreatingThread] = useState(false);
  const createThreadFn = useServerFn(createThread);
  // Ultra-only Fable: the section selector (workspace header) renders
  // only for Ultra users (Premium plan, plus the owner) and only while
  // the Coarena key is configured. Everyone else sees the workspace
  // exactly as before. The pick persists per workspace (localStorage),
  // so switching threads no longer resets it to Auto.
  const fableAccess = useFableAccess();
  const [fableModel, setFableModel] = useFableSelection("superagent");
  // The transport is created once per agent/thread — read the live pick
  // through a ref (like tokenRef) so a late-arriving access status never
  // recreates the transport mid-chat.
  const fableRef = useRef<{ show: boolean; disabled: boolean; model: FableSelection }>({
    show: false,
    disabled: false,
    model: "auto",
  });
  fableRef.current = { show: fableAccess.show, disabled: fableAccess.disabled, model: fableModel };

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
          body: {
            messages,
            // agentId starts as null until ensureAgent resolves it — never
            // send null on the wire (the server schema rejects it).
            ...(agentId ? { agentId } : {}),
            ...(threadRef.current ? { threadId: threadRef.current } : {}),
            // Ultra-only Fable: when an Ultra user picked a Fable model,
            // the server routes that chat through Coarena with that model.
            // "auto" sends nothing — today's behaviour, backend auto-selects.
            // A disabled pick (cap reached / daily allowance used up) also
            // sends nothing, so the send runs on Auto exactly as the note
            // next to the selector says.
            ...(fableRef.current.show &&
            !fableRef.current.disabled &&
            fableRef.current.model !== "auto"
              ? { model: fableRef.current.model }
              : {}),
          },
        }),
      }),
    [agentId, threadRef],
  );

  // onError above is the single toast for a failed send: @ai-sdk/react
  // calls onError AND sets `error` for the same failure, so a second
  // toast here would only ever add a generic duplicate next to the real
  // message. (The server now describes the failure honestly — see
  // superagent-chat — so this toast carries the real reason.)
  const { messages, sendMessage, status, stop, setMessages } = useChat({
    transport,
    // The chat instance is created once per dashboard tab and never
    // remounted for a thread change — history for a saved thread is
    // loaded into it with setMessages (see the thread effect below).
    messages: [],
    onError: (e) => {
      const raw = e instanceof Error && e.message ? e.message : "The chat could not reply. Try again.";
      // The transport surfaces the server's raw error body (a JSON blob like
      // {"ok":false,"error":{...}}) as the message — toast the inner reason.
      let message = raw;
      if (raw.trim().startsWith("{")) {
        try {
          const parsed = JSON.parse(raw) as { error?: { message?: unknown } };
          if (typeof parsed.error?.message === "string" && parsed.error.message) {
            message = parsed.error.message;
          }
        } catch {
          // Not JSON — keep the raw message.
        }
      }
      toast.error(message);
    },
  });

  const busy = status === "submitted" || status === "streaming";

  /* ── Thread history: load a saved thread into the LIVE chat ────────
     Root cause of both reported bugs: the old code remounted this whole
     component (key={threadId}) and swapped in a "Loading…" screen the
     moment a tab gained its thread id — which happens on the FIRST send,
     while the reply is still streaming. The remount aborted the stream,
     the server's onFinish never ran, the messages were never saved, and
     the thread reopened empty forever (only older threads, saved before
     the merge, still opened). This effect never unmounts the chat:
     - same thread as the one already shown → nothing to do;
     - this tab's own just-created thread → the live messages ARE the
       thread, never refetch them (a fetch mid-stream would return []
       and wipe the reply from the screen);
     - a different saved thread → stop the old stream, then fetch and
       setMessages. A failed fetch shows an error instead of silently
       pretending the thread is empty. */
  const getMessagesFn = useServerFn(getThreadMessages);
  const getMessagesRef = useRef(getMessagesFn);
  getMessagesRef.current = getMessagesFn;
  const stopRef = useRef(stop);
  stopRef.current = stop;
  const statusRef = useRef(status);
  statusRef.current = status;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const loadedThreadRef = useRef<string | null>(null);
  const createdHereRef = useRef(false);
  const [loadingHistory, setLoadingHistory] = useState(() => threadId != null);

  useEffect(() => {
    if (threadId && threadId === loadedThreadRef.current) return;
    if (
      threadId &&
      createdHereRef.current &&
      threadId === threadRef.current
    ) {
      // Our own just-created thread (streaming or just finished): the
      // live messages are authoritative — do not refetch.
      loadedThreadRef.current = threadId;
      setLoadingHistory(false);
      return;
    }
    if (!threadId) {
      loadedThreadRef.current = null;
      createdHereRef.current = false;
      setLoadingHistory(false);
      return;
    }
    // A different saved thread: stop the old stream so its deltas can't
    // land in this thread's view, then load this thread's history.
    stopRef.current();
    sentRef.current = false;
    prevStatusRef.current = "ready";
    createdHereRef.current = false;
    let alive = true;
    setLoadingHistory(true);
    (async () => {
      try {
        const rows = await getMessagesRef.current({ data: { threadId } });
        if (!alive) return;
        const mapped = (rows ?? []).map(threadRowToMessage);
        // Same-thread race guard: if the live view already holds
        // messages for this thread (reply landed while we fetched),
        // an empty server answer must not wipe them.
        if (
          mapped.length === 0 &&
          messagesRef.current.length > 0 &&
          threadRef.current === threadId
        ) {
          loadedThreadRef.current = threadId;
          return;
        }
        setMessages(mapped);
        loadedThreadRef.current = threadId;
      } catch {
        if (!alive) return;
        setMessages([]);
        loadedThreadRef.current = threadId;
        toast.error("Could not load this conversation — try again.");
      } finally {
        if (alive) setLoadingHistory(false);
      }
    })();
    return () => {
      alive = false;
    };
    // Deliberately [threadId] only: the fetch function is read through a
    // ref so an unstable server-fn identity can never re-fire this
    // effect (and wipe the chat) on an unrelated render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId]);

  // Live activity label: the newest UNFINISHED tool call in the message
  // currently streaming, named in plain words. Finished calls are
  // skipped (the step is done); with no live tool call the agent is
  // writing its answer, so it reads "Thinking…".
  const activityLabel = useMemo(() => {
    if (!busy) return "Thinking…";
    const last = messages[messages.length - 1];
    if (last && last.role === "assistant") {
      const parts = (last.parts ?? []) as AnyPart[];
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        if (typeof p?.type !== "string" || !p.type.startsWith("tool-")) continue;
        if (p.state === "output-available" || p.state === "output-error") continue;
        return stepLabelForTool(p.type.slice("tool-".length));
      }
    }
    return "Thinking…";
  }, [busy, messages]);

  // Browser takeover — the same flow as the standalone agent page's
  // LiveBrowser, driven by the same signal agent.chat.tsx derives its
  // browsed pages from: the agent's browser tool calls arrive as message
  // parts on this same /api/superagent-chat stream. While a run is
  // streaming and a browser tool call has not finished yet, the agent is
  // actively using the browser and the takeover button shows in the
  // workspace top bar. It stays visible while the user holds control so
  // they can hand the browser back; at all other times it is absent.
  const browserActive = useMemo(() => {
    if (!busy) return false;
    for (const m of messages) {
      for (const part of (m.parts ?? []) as AnyPart[]) {
        if (
          BROWSER_TOOL_TYPES.includes(part.type) &&
          part.state !== "output-available" &&
          part.state !== "output-error"
        ) {
          return true;
        }
      }
    }
    return false;
  }, [busy, messages]);
  const [takeover, setTakeover] = useState(false);
  const [takeoverBusy, setTakeoverBusy] = useState(false);

  async function onTakeControl() {
    setTakeoverBusy(true);
    try {
      await takeBrowserControl({});
      setTakeover(true);
    } catch {
      toast.error("Could not take over the browser — try again.");
    } finally {
      setTakeoverBusy(false);
    }
  }

  async function onReleaseControl() {
    setTakeoverBusy(true);
    try {
      await releaseBrowserControl({});
      setTakeover(false);
    } catch {
      toast.error("Could not release the browser — try again.");
    } finally {
      setTakeoverBusy(false);
    }
  }

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  // /close: once the reply finishes, close this tab.
  useEffect(() => {
    const prev = prevStatusRef.current;
    if (
      closeAfterReply &&
      sentRef.current &&
      (prev === "streaming" || prev === "submitted") &&
      status === "ready"
    ) {
      sentRef.current = false;
      onCloseTab();
    }
    prevStatusRef.current = status;
  }, [status, closeAfterReply, onCloseTab, prevStatusRef, sentRef]);

  const submit = useCallback(
    async (rawText: string) => {
      const body = rawText.trim();
      if (!body || busy || creatingThread) return;
      if (slash.chips.paused) {
        toast.info("Queue is paused — resume it to send.");
        return;
      }
      if (!agentId) {
        toast.error("The agent isn't ready yet — try again in a moment.");
        return;
      }
      if (loadingHistory) {
        toast.info("Loading this conversation — try again in a moment.");
        return;
      }
      const prefix = slash.sendPrefix();
      const text = prefix ? `${prefix}\n\n${body}` : body;
      // First message in a fresh tab: create the thread first so the reply
      // is persisted under it and the chat appears in the Superagent list.
      if (!threadRef.current) {
        setCreatingThread(true);
        try {
          const title = body.split(/\s+/).slice(0, 5).join(" ").slice(0, 80) || "New Superagent chat";
          const thread = await createThreadFn({ data: { agentId, title } });
          threadRef.current = thread.id;
          // Mark it ours: the thread effect must NOT refetch (and wipe)
          // the live messages when the tab's thread id arrives below.
          createdHereRef.current = true;
          onThreadCreated(thread.id, title);
        } catch {
          toast.error("Could not start this chat — try again.");
          setCreatingThread(false);
          return;
        }
        setCreatingThread(false);
      }
      sentRef.current = true;
      setPrompt("");
      slash.clearChips();
      sendMessage({ text });
    },
    [busy, creatingThread, agentId, loadingHistory, slash, threadRef, createThreadFn, onThreadCreated, sendMessage, setPrompt],
  );

  const chips = slash.chips;
  const hasChips = chips.plan || chips.compact || chips.mission !== null || chips.paused || chips.closeAfter;

  return (
    <div className="flex h-full flex-col">
      {/* Section-level Fable control — always visible in the workspace
          header for Ultra/staff, never in the prompt bar. Renders
          nothing for everyone else. */}
      <FableModelBar
        label="Superagent"
        fableAccess={fableAccess}
        fableModel={fableModel}
        onFableModelChange={setFableModel}
      />
      {/* Takeover bar — only while the agent is actively using the browser
          (or while the user holds control, so they can release it). The
          button runs the existing LiveBrowser takeover flow. */}
      {(browserActive || takeover) && (
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border bg-background/80 px-4">
          <Globe className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
            {takeover
              ? "You have control of the browser — the agent is waiting."
              : "Superagent is using the browser right now."}
          </span>
          <button
            type="button"
            onClick={takeover ? onReleaseControl : onTakeControl}
            disabled={takeoverBusy}
            aria-label={takeover ? "Release browser to agent" : "Take over the browser"}
            title={
              takeover
                ? "Hand the browser back to the agent"
                : "Take over the browser the agent is using"
            }
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Monitor className="h-3.5 w-3.5" />
            {takeover ? "Release to agent" : "Take over"}
          </button>
        </div>
      )}

      {/* Thread — the loading row is inline here, never a full-screen
          swap: swapping the whole chat out is what used to kill the
          in-flight reply (see the thread effect above). */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        {loadingHistory && messages.length === 0 ? (
          <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
            <p className="text-sm text-muted-foreground">Loading conversation…</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
            <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
              How can I help?
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
              Ask anything — plan an idea, research a topic, or get a plain-language answer.
              The agent picks the model for you.
            </p>
            <div className="mt-8 w-full">
              <ChatPromptBar
                prompt={prompt}
                setPrompt={setPrompt}
                promptRef={promptRef}
                slash={slash}
                busy={busy}
                sending={creatingThread}
                onSubmit={submit}
                onStop={stop}
              />
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {CHAT_STARTERS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setPrompt(s.prompt);
                    promptRef.current?.focus();
                  }}
                  className="rounded-full border border-border bg-muted px-3.5 py-1.5 text-[13px] text-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 px-6 py-8">
            {messages.map((m) => {
              const text = textOf(m);
              if (!text && m.role !== "assistant") return null;
              if (m.role === "user") {
                return (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-foreground px-4 py-3 text-[15px] leading-relaxed text-black">
                      {text}
                    </div>
                  </div>
                );
              }
              return (
                <div key={m.id} className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                    Black Whole
                  </p>
                  <div className="text-[15px] leading-[1.7] text-zinc-100 [&_a]:text-foreground [&_a]:underline [&_code]:rounded [&_code]:bg-accent [&_code]:px-1 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-muted [&_pre]:p-4">
                    {busy && m.id === messages[messages.length - 1]?.id && !text ? (
                      <span className="inline-flex gap-1">
                        <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-500 [animation-delay:0ms]" />
                        <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-500 [animation-delay:150ms]" />
                        <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-500 [animation-delay:300ms]" />
                      </span>
                    ) : (
                      <MessageResponse>{text}</MessageResponse>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {/* Live activity — a small breathing row (gently pulsing dots +
            the current step in plain words), inline in the thread, never
            a card. It follows the live stream and vanishes the moment
            the reply finishes. */}
        {busy && <ActivityRow label={activityLabel} />}
      </div>

      {/* Bottom prompt bar (once chatting) */}
      {messages.length > 0 && (
        <div className="shrink-0 border-t border-border bg-background px-6 py-4">
          <div className="mx-auto max-w-3xl">
            <ChatPromptBar
              prompt={prompt}
              setPrompt={setPrompt}
              promptRef={promptRef}
              slash={slash}
              busy={busy}
              sending={creatingThread}
              onSubmit={submit}
              onStop={stop}
            />
            {chips.paused && (
              <button
                type="button"
                onClick={slash.resumeQueue}
                className="mt-2 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent"
              >
                Queue paused — Resume
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Small inline "breathing" activity row: three gently pulsing dots
 * plus the agent's current step in plain words. Not a card — just a
 * quiet line at the end of the thread, shown only while a reply is
 * streaming. Black/white only. */
function ActivityRow({ label }: { label: string }) {
  return (
    <div
      className="mx-auto flex max-w-3xl items-center gap-2.5 px-6 pb-2 pt-1"
      aria-live="polite"
    >
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-zinc-500" />
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-zinc-500 [animation-delay:200ms]" />
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-zinc-500 [animation-delay:400ms]" />
      </span>
      <span className="text-[13px] text-muted-foreground">{label}</span>
    </div>
  );
}

/** Prompt bar shared by the empty hero and the bottom bar: slash menu,
 * chips, mission dialog, + menu, mic, send. */
function ChatPromptBar({
  prompt,
  setPrompt,
  promptRef,
  slash,
  busy,
  sending,
  onSubmit,
  onStop,
}: {
  prompt: string;
  setPrompt: (v: string) => void;
  promptRef: React.RefObject<HTMLTextAreaElement | null>;
  slash: ReturnType<typeof useSlashCommands>;
  busy: boolean;
  sending: boolean;
  onSubmit: (text: string) => void;
  onStop: () => void;
}) {
  // Owner-only CLI connect: the dashboard prompt bar has no model picker, so
  // the flag is passed explicitly.
  const { data: me } = useMe();
  const isOwner = !!me?.isOwner;
  const chips = slash.chips;
  const hasChips = chips.plan || chips.compact || chips.mission !== null || chips.paused || chips.closeAfter;
  return (
    <div className="relative">
      {slash.menuOpen && (
        <SlashMenu
          commands={slash.commands}
          selected={slash.selected}
          onSelect={(cmd) => slash.applyCommand(cmd, prompt, setPrompt)}
          onHover={(i) => slash.setSelected(i)}
        />
      )}
      <MissionDialog
        open={slash.missionDialogOpen}
        config={chips.mission ?? { type: "custom", effort: "High" }}
        onChange={(c) => slash.setChips((prev) => ({ ...prev, mission: c }))}
        onClose={() => slash.setMissionDialogOpen(false)}
      />
      <RectanglePromptBar
        value={prompt}
        onChange={(v) => setPrompt(slash.onPromptChange(v))}
        onSubmit={onSubmit}
        sending={sending}
        busy={busy}
        onStop={onStop}
        maxLength={4000}
        externalTextareaRef={promptRef}
        placeholder="Ask anything…"
        hideModeSwitch
        showCliConnect={isOwner}
        plusMenu={<ChatPlusMenu onPrompt={(t) => { setPrompt((prompt ? `${prompt} ` : "") + t); promptRef.current?.focus(); }} />}
        onKeyDown={(e) => slash.onPromptKeyDown(e, prompt, setPrompt)}
        headerContent={
          hasChips ? (
            <div className="flex flex-wrap items-center gap-1.5 pb-2">
              {chips.plan && (
                <Chip label="/plan" onRemove={() => slash.removeChip("plan")} />
              )}
              {chips.compact && (
                <Chip label="/compact" onRemove={() => slash.removeChip("compact")} />
              )}
              {chips.mission && (
                <Chip
                  label={`/mission · ${chips.mission.type} · ${chips.mission.effort}`}
                  onRemove={() => slash.removeChip("mission")}
                  onClick={() => slash.setMissionDialogOpen(true)}
                />
              )}
              {chips.paused && (
                <Chip label="/pause — queue paused" onRemove={() => slash.removeChip("paused")} />
              )}
              {chips.closeAfter && (
                <Chip label="/close — closes after reply" onRemove={() => slash.removeChip("closeAfter")} />
              )}
            </div>
          ) : undefined
        }
        className="mx-auto max-w-[1000px]"
      />
    </div>
  );
}

function Chip({ label, onRemove, onClick }: { label: string; onRemove: () => void; onClick?: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted py-1 pl-2.5 pr-1 text-xs font-medium text-foreground">
      {onClick ? (
        <button type="button" onClick={onClick} className="hover:underline">
          {label}
        </button>
      ) : (
        label
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label}`}
        className="flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}
