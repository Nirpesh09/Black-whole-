import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { AnimatePresence } from "framer-motion";
import ReactMarkdown from "react-markdown";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUp, User, Square, X, Globe } from "lucide-react";
import { ComposerPlusMenu, UrlHighlightOverlay, detectUrls } from "./ComposerPlus";
import { supabase } from "@/integrations/supabase/client";
import { getThreadMessages } from "@/lib/agent-threads.functions";
import { renameThread } from "@/lib/agent-threads.functions";
import { MentionDropdown, type MentionProject } from "./MentionDropdown";
import { LivePreviewPanel, type ActiveSite } from "./LivePreviewPanel";
import { toolKind } from "./ExecutionLog";
import { AgentOrb } from "./AgentOrb";
import { ThinkingSequence, taskStatusLabel } from "./ThinkingSequence";
import { useAgentContext } from "./agent-context";
import { PlanCard, plansFromParts, approvalMessage, editMessage } from "./PlanCard";


// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

// Hidden seed used to trigger a REAL backend-streamed welcome on a fresh thread.
const GREETING_SEED = "__superagent_welcome__";

const PATH_META: Record<string, { icon: string; label: string; color: string }> = {
  conversation: { icon: "💬", label: "conversation", color: "#6B6B6B" },
  real_action: { icon: "⚡", label: "action taken", color: "#D97706" },
  code_generation: { icon: "🛠️", label: "code generated", color: "#6366F1" },
};

export function AgentChat({
  agentId,
  threadId,
  prefill,
  onPrefillConsumed,
}: {
  agentId: string;
  threadId: string;
  prefill?: string;
  onPrefillConsumed?: () => void;
}) {
  const { refreshThreads, setPresence } = useAgentContext();
  const [keystroke, setKeystroke] = useState(0);
  const getMessagesFn = useServerFn(getThreadMessages);
  const renameFn = useServerFn(renameThread);
  const [input, setInput] = useState("");
  const [projects, setProjects] = useState<MentionProject[]>([]);
  const [mention, setMention] = useState<MentionProject | null>(null);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [activeSite, setActiveSite] = useState<ActiveSite | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);

  const tokenRef = useRef("");
  const mentionRef = useRef<string | null>(null);
  const agentIdRef = useRef(agentId);
  const threadIdRef = useRef(threadId);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastSiteId = useRef<string | null>(null);
  const titledRef = useRef(false);
  const greetedRef = useRef(false);

  useEffect(() => {
    agentIdRef.current = agentId;
  }, [agentId]);
  useEffect(() => {
    threadIdRef.current = threadId;
  }, [threadId]);
  useEffect(() => {
    mentionRef.current = mention?.id ?? null;
  }, [mention]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/agent-chat",
        prepareSendMessagesRequest: ({ messages }) => {
          const last = messages[messages.length - 1] as AnyPart | undefined;
          const lastText = (last?.parts ?? [])
            .map((p: AnyPart) => (p.type === "text" ? p.text : ""))
            .join("");
          const greeting = last?.role === "user" && lastText === GREETING_SEED;
          return {
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokenRef.current}`,
            },
            body: {
              messages,
              agentId: agentIdRef.current,
              threadId: threadIdRef.current,
              mentionedProjectId: mentionRef.current,
              greeting,
            },
          };
        },
      }),
    [],
  );

  const { messages, sendMessage, status, setMessages, stop, error } = useChat({
    id: threadId,
    transport,
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const t = data.session?.access_token ?? "";
      if (!alive) return;
      tokenRef.current = t;

      const { data: user } = await supabase.auth.getUser();
      const uid = user.user?.id;
      if (uid) {
        const { data: rows } = await supabase
          .from("projects")
          .select("id, name, slug, status, published, updated_at")
          .eq("user_id", uid)
          .order("updated_at", { ascending: false })
          .limit(50);
        if (alive) setProjects((rows as MentionProject[]) ?? []);
      }

      try {
        setHistoryLoaded(false);
        const history = await getMessagesFn({ data: { threadId } });
        if (alive) {
          setMessages((history as unknown as UIMessage[]) ?? []);
          titledRef.current = (history?.length ?? 0) > 0;
        }
      } catch {
        /* no history yet */
      }
      if (alive) setHistoryLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, [threadId, getMessagesFn, setMessages]);

  // Auto-greet: on a brand-new empty thread, ask the REAL backend to stream a welcome.
  useEffect(() => {
    if (!historyLoaded || greetedRef.current) return;
    if (messages.length === 0 && !titledRef.current) {
      greetedRef.current = true;
      sendMessage({ text: GREETING_SEED });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyLoaded, threadId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  // Detect newest generated site → open live preview.
  useEffect(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const parts = (messages[i].parts ?? []) as AnyPart[];
      const sitePart = [...parts]
        .reverse()
        .find(
          (p) =>
            p.type === "tool-generate_website" && p.state === "output-available" && p.output?.code,
        );
      if (sitePart) {
        const out = sitePart.output;
        if (out.site_id !== lastSiteId.current) {
          lastSiteId.current = out.site_id ?? String(Math.random());
          setActiveSite({
            siteId: out.site_id ?? null,
            code: out.code,
            version: out.version ?? 1,
            projectId: out.project_id ?? null,
          });
          setShowPreview(true);
        }
        break;
      }
    }
  }, [messages]);

  useEffect(() => {
    if (prefill) {
      setInput(prefill);
      inputRef.current?.focus();
      onPrefillConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const busy = status === "submitted" || status === "streaming";




  // Hide the hidden greeting-seed user message from the transcript.
  const visibleMessages = useMemo(
    () =>
      messages.filter((m) => {
        if (m.role !== "user") return true;
        const t = (m.parts ?? [])
          .map((p) => ((p as AnyPart).type === "text" ? (p as AnyPart).text : ""))
          .join("");
        return t !== GREETING_SEED;
      }),
    [messages],
  );

  // Task-aware status verb: "Researching", "Building", "Analyzing", "Thinking"…
  const lastUserText = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role !== "user") continue;
      const t = (messages[i].parts ?? [])
        .map((p) => ((p as AnyPart).type === "text" ? (p as AnyPart).text : ""))
        .join("");
      if (t && t !== GREETING_SEED) return t;
    }
    return "";
  }, [messages]);

  const detectedUrls = useMemo(() => detectUrls(input), [input]);

  // ---- Live orb presence, DERIVED FROM THE REAL SSE STREAM (never scripted). ----
  const prevBusy = useRef(false);
  useEffect(() => {
    const last = messages[messages.length - 1];
    const parts = (last?.parts ?? []) as AnyPart[];
    if (busy) {
      prevBusy.current = true;
      const runningParts = parts.filter(
        (p) =>
          typeof p.type === "string" &&
          p.type.startsWith("tool-") &&
          p.state !== "output-available" &&
          p.state !== "output-error",
      );
      if (runningParts.length > 0) {
        // Tint the orb to the kind of the most-recent real running tool.
        const kind = toolKind(runningParts[runningParts.length - 1].type);
        setPresence("working", runningParts.length, kind);
      } else {
        setPresence("thinking");
      }
    } else if (prevBusy.current) {
      prevBusy.current = false;
      const errored = parts.some(
        (p) => p.state === "output-error" || p.output?.error || p.output?.online === false,
      );
      setPresence(errored ? "error" : "success");
      const t = setTimeout(() => setPresence("idle"), 620);
      return () => clearTimeout(t);
    }
  }, [busy, messages, setPresence]);

  // Listening state while the user is actively typing (loosely per-keystroke).
  useEffect(() => {
    if (busy || keystroke === 0) return;
    setPresence("listening");
    const t = setTimeout(() => {
      if (!busy) setPresence("idle");
    }, 1400);
    return () => clearTimeout(t);
  }, [keystroke, busy, setPresence]);

  const handleInput = useCallback((value: string) => {
    setInput(value);
    setKeystroke((k) => k + 1);
    const caret = inputRef.current?.selectionStart ?? value.length;
    const upto = value.slice(0, caret);
    const at = upto.lastIndexOf("@");
    if (at >= 0) {
      const frag = upto.slice(at + 1);
      if (!/\s/.test(frag)) {
        setMentionQuery(frag);
        setShowMentions(true);
        return;
      }
    }
    setShowMentions(false);
  }, []);

  function pickProject(p: MentionProject) {
    setMention(p);
    setShowMentions(false);
    const caret = inputRef.current?.selectionStart ?? input.length;
    const upto = input.slice(0, caret);
    const at = upto.lastIndexOf("@");
    if (at >= 0) {
      setInput(input.slice(0, at) + input.slice(caret));
    }
    inputRef.current?.focus();
  }

  function submit() {
    const text = input.trim();
    if (!text || busy) return;
    // Auto-title a brand-new thread from its first message.
    if (!titledRef.current) {
      titledRef.current = true;
      const title = text.replace(/\s+/g, " ").slice(0, 48);
      renameFn({ data: { threadId, title } })
        .then(() => refreshThreads())
        .catch(() => {});
    }
    sendMessage({ text });
    setInput("");
    setShowMentions(false);
  }

  return (
    <div
      className="flex h-[calc(100vh-13rem)] min-h-[520px] overflow-hidden rounded-2xl border"
      style={{ borderColor: "#E5E5E0", background: "#FAFAF8" }}
    >
      {/* Chat column */}
      <div
        className={`flex min-w-0 flex-1 flex-col ${showPreview ? "hidden md:flex md:max-w-[52%]" : ""}`}
      >
        <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto p-5">
          {historyLoaded && messages.length === 0 && (
            <div className="mx-auto mt-10 max-w-md animate-fade-in text-center">
              <div
                className="mx-auto mb-5 grid place-items-center"
                style={{ width: 120, height: 120 }}
              >
                <AgentOrb
                  size={120}
                  state={busy ? "thinking" : keystroke > 0 ? "listening" : "idle"}
                  keystrokeSignal={keystroke}
                />
              </div>
              <h3 className="text-lg font-semibold" style={{ color: "#1A1A1A" }}>
                Chat with your Superagent
              </h3>
              <p className="mt-2 text-sm" style={{ color: "#6B6B6B" }}>
                Ask it to build a site, research something live, or mention a project with{" "}
                <span
                  className="rounded px-1.5 py-0.5"
                  style={{ background: "rgba(99,102,241,0.12)", color: "#6366F1" }}
                >
                  @
                </span>{" "}
                for grounded answers.
              </p>
            </div>
          )}

          {visibleMessages.map((m) => (
            <MessageBubble
              key={m.id}
              message={m}
              streaming={busy}
              lastUserText={lastUserText}
              onSend={(text) => sendMessage({ text })}
            />
          ))}


          {status === "submitted" && (
            <div className="flex gap-3">
              <div className="grid h-8 w-8 shrink-0 place-items-center">
                <AgentOrb size={32} state="thinking" />
              </div>
              <ThinkingSequence
                parts={[]}
                streaming
                hasText={false}
                taskLabel={taskStatusLabel(lastUserText, [])}
              />
            </div>
          )}
          {error && (
            <div
              className="rounded-lg border px-3 py-2 text-sm"
              style={{ borderColor: "#DC2626", background: "#FEF2F2", color: "#DC2626" }}
            >
              {error.message || "Something went wrong. Try again."}
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t p-3" style={{ borderColor: "#E5E5E0", background: "#FAFAF8" }}>
          {mention && (
            <div className="mb-2 flex items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
                style={{ background: "rgba(99,102,241,0.12)", color: "#6366F1" }}
              >
                @{mention.name}
                <button onClick={() => setMention(null)} aria-label="Remove mention">
                  <X className="h-3 w-3" />
                </button>
              </span>
              <span className="text-[11px]" style={{ color: "#6B6B6B" }}>
                Answers grounded in this project
              </span>
            </div>
          )}
          {detectedUrls.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              {detectedUrls.map((u) => (
                <span
                  key={u}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium"
                  style={{ background: "rgba(22,163,74,0.12)", color: "#15803D" }}
                >
                  <Globe className="h-3 w-3" />
                  {u}
                </span>
              ))}
              <span className="text-[11px]" style={{ color: "#6B6B6B" }}>
                Superagent will open this in a real browser and screenshot it
              </span>
            </div>
          )}
          <div
            className="relative flex items-end gap-2 rounded-xl border p-2"
            style={{
              borderColor: detectedUrls.length > 0 ? "#16A34A" : "#E5E5E0",
              background: "#FFFFFF",
            }}
          >
            {showMentions && (
              <MentionDropdown
                query={mentionQuery}
                projects={projects}
                onPick={pickProject}
                onClose={() => setShowMentions(false)}
              />
            )}
            <ComposerPlusMenu
              onPrompt={(t) => {
                handleInput(t);
                inputRef.current?.focus();
              }}
            />
            <div className="relative min-w-0 flex-1">
              <UrlHighlightOverlay value={input} />
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => handleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !showMentions) {
                    e.preventDefault();
                    submit();
                  }
                }}
                rows={1}
                placeholder="Message Superagent…  type @ to mention a project, or paste a website URL"
                className="relative max-h-40 min-h-[40px] w-full resize-none bg-transparent px-2 py-2 text-sm outline-none"
                style={{ color: "#1A1A1A", height: "auto" }}
              />
            </div>
            {busy ? (
              <button
                onClick={stop}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg transition"
                style={{ background: "#F3F3F1", color: "#1A1A1A" }}
                aria-label="Stop"
              >
                <Square className="h-4 w-4" />
              </button>
            ) : (
              <button
                onClick={submit}
                disabled={!input.trim()}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg transition hover:bg-[#4F46E5] disabled:opacity-40"
                style={{ background: "#6366F1" }}
                aria-label="Send"
              >
                <ArrowUp className="h-4 w-4 text-white" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live preview */}
      <AnimatePresence>
        {showPreview && activeSite && (
          <div className="flex min-w-0 flex-1 md:max-w-[48%]">
            <LivePreviewPanel
              agentId={agentId}
              site={activeSite}
              onClose={() => setShowPreview(false)}
              onAskChanges={() => {
                setShowPreview(false);
                inputRef.current?.focus();
              }}
              onLoadVersion={(s) => setActiveSite(s)}
            />
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MessageBubble({
  message,
  streaming,
  lastUserText = "",
  onSend,
}: {
  message: UIMessage;
  streaming: boolean;
  lastUserText?: string;
  onSend: (text: string) => void;
}) {

  const isUser = message.role === "user";
  const parts = (message.parts ?? []) as AnyPart[];
  const text = parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("");

  const classify = parts.find((p) => p.type === "data-classify");
  const intent: string | undefined = classify?.data?.intent;
  const confidence: number | undefined = classify?.data?.confidence;
  const pathMeta = intent ? PATH_META[intent] : undefined;

  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      {isUser ? (
        <div
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
          style={{ background: "#F3F3F1" }}
        >
          <User className="h-4 w-4" style={{ color: "#6B6B6B" }} />
        </div>
      ) : (
        <div className="grid h-8 w-8 shrink-0 place-items-center">
          <AgentOrb size={32} state={streaming ? "thinking" : "idle"} />
        </div>
      )}
      <div className={`min-w-0 max-w-[85%] ${isUser ? "text-right" : ""}`}>
        {/* Path icon + confidence badge (9A) */}
        {!isUser && pathMeta && (
          <div className="mb-1.5 flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1 text-[11px] font-medium"
              style={{ color: pathMeta.color }}
            >
              {pathMeta.icon} {pathMeta.label}
            </span>
            {typeof confidence === "number" && intent !== "conversation" && (
              <span
                className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  background: confidence >= 0.6 ? "rgba(22,163,74,0.1)" : "rgba(217,119,6,0.12)",
                  color: confidence >= 0.6 ? "#16A34A" : "#D97706",
                }}
              >
                {Math.round(confidence * 100)}% confident
              </span>
            )}
          </div>
        )}

        {/* STEP 1 (glow) + STEP 3 (live-typing action boxes) — real SSE only */}
        {!isUser && (
          <ThinkingSequence
            parts={parts}
            streaming={streaming}
            hasText={!!text}
            taskLabel={taskStatusLabel(lastUserText, parts)}
          />
        )}

        {/* Plan cards — nothing is built until the user approves one. */}
        {!isUser &&
          plansFromParts(parts).map(({ key, plan }) => (
            <PlanCard
              key={key}
              plan={plan}
              disabled={streaming}
              onApprove={(p) => onSend(approvalMessage(p))}
              onEdit={(p, change) => onSend(editMessage(p, change))}
            />
          ))}

        {/* Persistent list of the files the agent really created this turn. */}
        {!isUser && <CreatedFiles parts={parts} />}


        {(isUser || text || streaming) &&
          (isUser ? (
            // STEP 2 for the agent is plain, box-less streaming text; only the
            // user's own message keeps a chat bubble.
            <div
              className="inline-block rounded-2xl px-4 py-2.5 text-left text-sm"
              style={{ background: "#6366F1", color: "#FFFFFF" }}
            >
              <span className="whitespace-pre-wrap">{text}</span>
            </div>
          ) : streaming && text ? (
            <div className="text-sm" style={{ color: "#1A1A1A" }}>
              <StreamingWords text={text} />
            </div>
          ) : (
            <div className="markdown-body space-y-2 text-sm [&_a]:text-[#4F46E5] [&_a]:underline [&_code]:rounded [&_code]:bg-black/5 [&_code]:px-1 [&_li]:ml-4 [&_li]:list-disc [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-[#1A1A1A]/90 [&_pre]:p-3 [&_pre]:text-white">
              <ReactMarkdown>{text || (streaming ? "" : "")}</ReactMarkdown>
            </div>
          ))}
      </div>
    </div>
  );
}

/** Files the agent really wrote this turn, listed from the tool output. */
function CreatedFiles({ parts }: { parts: AnyPart[] }) {
  const files: { path: string; bytes?: number }[] = [];
  for (const p of parts) {
    const out = p?.output?.files;
    if (!Array.isArray(out)) continue;
    for (const f of out) {
      const path = typeof f === "string" ? f : f?.path;
      if (path) files.push({ path, bytes: typeof f === "object" ? f?.bytes : undefined });
    }
  }
  if (files.length === 0) return null;
  return (
    <div
      className="my-2 overflow-hidden rounded-xl border text-sm"
      style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}
    >
      <div
        className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wide"
        style={{ background: "#F7F7F5", color: "#6B6B6B" }}
      >
        Created {files.length} file{files.length === 1 ? "" : "s"}
      </div>
      <ul>
        {files.map((f) => (
          <li
            key={f.path}
            className="flex items-center justify-between gap-3 px-3 py-1.5 font-mono text-xs"
            style={{ color: "#1A1A1A", borderTop: "1px solid #F1F1EE" }}
          >
            <span className="truncate">{f.path}</span>
            <span className="shrink-0" style={{ color: "#16A34A" }}>
              ✓{f.bytes ? ` ${(f.bytes / 1024).toFixed(1)} KB` : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}



/**
 * StreamingWords — conversational reply words fade in individually as they
 * stream in from the real backend, with a blinking cursor at the caret.
 * React reuses same-index nodes, so only newly-arrived words animate on mount.
 */
function StreamingWords({ text }: { text: string }) {
  const tokens = text.split(/(\s+)/);
  return (
    <span className="whitespace-pre-wrap">

      {tokens.map((t, i) =>
        t.trim() === "" ? (
          <span key={i}>{t}</span>
        ) : (
          <span
            key={i}
            className="inline-block animate-fade-in"
            style={{ animationDuration: "0.28s" }}
          >
            {t}
          </span>
        ),
      )}
      <span
        className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse"
        style={{ background: "#38BDF8", boxShadow: "0 0 6px #38BDF8" }}
      />
    </span>
  );
}
