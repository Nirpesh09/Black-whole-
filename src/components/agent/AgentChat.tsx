import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { motion, AnimatePresence } from "framer-motion";
import ReactMarkdown from "react-markdown";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowUp,
  Bot,
  User,
  Loader2,
  Search,
  Globe,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Wrench,
  Square,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAgentMessages } from "@/lib/agent-chat.functions";
import { MentionDropdown, type MentionProject } from "./MentionDropdown";
import { LivePreviewPanel, type ActiveSite } from "./LivePreviewPanel";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

const TOOL_LABELS: Record<string, { label: string; icon: typeof Wrench }> = {
  web_search: { label: "Searching the web", icon: Search },
  generate_website: { label: "Generating website", icon: Sparkles },
  query_project_data: { label: "Reading project data", icon: Globe },
  create_automation: { label: "Creating automation", icon: Wrench },
  run_automation: { label: "Running automation", icon: Wrench },
};

function toolName(type: string) {
  return type.startsWith("tool-") ? type.slice(5) : type;
}

export function AgentChat({
  agentId,
  prefill,
  onPrefillConsumed,
}: {
  agentId: string;
  prefill?: string;
  onPrefillConsumed?: () => void;
}) {
  const getMessagesFn = useServerFn(getAgentMessages);
  const [input, setInput] = useState("");
  const [token, setToken] = useState<string>("");
  const [projects, setProjects] = useState<MentionProject[]>([]);
  const [mention, setMention] = useState<MentionProject | null>(null);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [activeSite, setActiveSite] = useState<ActiveSite | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [openReasoning, setOpenReasoning] = useState<Record<string, boolean>>({});
  const [historyLoaded, setHistoryLoaded] = useState(false);

  const tokenRef = useRef("");
  const mentionRef = useRef<string | null>(null);
  const agentIdRef = useRef(agentId);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastSiteId = useRef<string | null>(null);

  useEffect(() => {
    agentIdRef.current = agentId;
  }, [agentId]);
  useEffect(() => {
    mentionRef.current = mention?.id ?? null;
  }, [mention]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/agent-chat",
        prepareSendMessagesRequest: ({ messages }) => ({
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokenRef.current}`,
          },
          body: {
            messages,
            agentId: agentIdRef.current,
            mentionedProjectId: mentionRef.current,
          },
        }),
      }),
    [],
  );

  const { messages, sendMessage, status, setMessages, stop, error } = useChat({
    id: agentId,
    transport,
  });

  // Auth token + projects for @mentions + prior history.
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const t = data.session?.access_token ?? "";
      if (!alive) return;
      setToken(t);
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
        const history = await getMessagesFn({ data: { agentId } });
        if (alive && history.length) {
          setMessages(history as unknown as UIMessage[]);
        }
      } catch {
        /* no history yet */
      }
      if (alive) setHistoryLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, [agentId, getMessagesFn, setMessages]);

  // Auto-scroll on new content.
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
            p.type === "tool-generate_website" &&
            p.state === "output-available" &&
            p.output?.code,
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

  // Prefill from automation cards.
  useEffect(() => {
    if (prefill) {
      setInput(prefill);
      inputRef.current?.focus();
      onPrefillConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const busy = status === "submitted" || status === "streaming";

  const handleInput = useCallback((value: string) => {
    setInput(value);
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
    // Strip the "@fragment" being typed.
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
    sendMessage({ text });
    setInput("");
    setShowMentions(false);
  }

  return (
    <div className="flex h-[calc(100vh-13rem)] min-h-[520px] overflow-hidden rounded-2xl border" style={{ borderColor: "rgba(129,140,248,0.18)", background: "#141428" }}>
      {/* Chat column */}
      <div className={`flex min-w-0 flex-1 flex-col ${showPreview ? "hidden md:flex md:max-w-[52%]" : ""}`}>
        {/* Messages */}
        <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto p-5">
          {historyLoaded && messages.length === 0 && (
            <div className="mx-auto mt-10 max-w-md text-center">
              <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl" style={{ background: "rgba(99,102,241,0.15)" }}>
                <Bot className="h-7 w-7 text-[#818cf8]" />
              </div>
              <h3 className="text-lg font-semibold">Chat with your Warp Superagent</h3>
              <p className="mt-2 text-sm opacity-60">
                Ask it to build a site, research something live, or mention a project with{" "}
                <span className="rounded bg-[#6366f1]/20 px-1.5 py-0.5 text-[#a5b4fc]">@</span> for grounded answers.
              </p>
            </div>
          )}

          {messages.map((m) => (
            <MessageBubble
              key={m.id}
              message={m}
              streaming={busy}
              open={!!openReasoning[m.id]}
              onToggle={() => setOpenReasoning((s) => ({ ...s, [m.id]: !s[m.id] }))}
            />
          ))}

          {status === "submitted" && (
            <div className="flex items-center gap-2 text-sm opacity-60">
              <Loader2 className="h-4 w-4 animate-spin text-[#818cf8]" /> Thinking…
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error.message || "Something went wrong. Try again."}
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t p-3" style={{ borderColor: "rgba(129,140,248,0.15)" }}>
          {mention && (
            <div className="mb-2 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#6366f1]/20 px-2.5 py-1 text-xs font-medium text-[#a5b4fc]">
                @{mention.name}
                <button onClick={() => setMention(null)} aria-label="Remove mention">
                  <X className="h-3 w-3" />
                </button>
              </span>
              <span className="text-[11px] opacity-40">Answers grounded in this project</span>
            </div>
          )}
          <div className="relative flex items-end gap-2 rounded-xl border p-2" style={{ borderColor: "rgba(129,140,248,0.25)", background: "#0f0f1a" }}>
            {showMentions && (
              <MentionDropdown
                query={mentionQuery}
                projects={projects}
                onPick={pickProject}
                onClose={() => setShowMentions(false)}
              />
            )}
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
              placeholder="Message your agent…  type @ to mention a project"
              className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none"
              style={{ height: "auto" }}
            />
            {busy ? (
              <button
                onClick={stop}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 transition hover:bg-white/15"
                aria-label="Stop"
              >
                <Square className="h-4 w-4" />
              </button>
            ) : (
              <button
                onClick={submit}
                disabled={!input.trim()}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#6366f1] transition hover:bg-[#5457e5] disabled:opacity-40"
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
  open,
  onToggle,
}: {
  message: UIMessage;
  streaming: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const isUser = message.role === "user";
  const parts = (message.parts ?? []) as AnyPart[];
  const text = parts.filter((p) => p.type === "text").map((p) => p.text).join("");
  const toolParts = parts.filter((p) => typeof p.type === "string" && p.type.startsWith("tool-"));
  const searching = toolParts.some(
    (p) => toolName(p.type) === "web_search" && p.state !== "output-available",
  );

  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      <div
        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
        style={{ background: isUser ? "rgba(255,255,255,0.08)" : "rgba(99,102,241,0.18)" }}
      >
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4 text-[#818cf8]" />}
      </div>
      <div className={`min-w-0 max-w-[85%] ${isUser ? "text-right" : ""}`}>
        {/* Live web-search status */}
        {!isUser && searching && streaming && (
          <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#6366f1]/15 px-2.5 py-1 text-xs text-[#a5b4fc]">
            <Search className="h-3 w-3 animate-pulse" /> Searching the web…
          </div>
        )}

        {/* Reasoning transparency */}
        {!isUser && toolParts.length > 0 && (
          <div className="mb-1.5">
            <button
              onClick={onToggle}
              className="inline-flex items-center gap-1 text-[11px] font-medium opacity-60 transition hover:opacity-100"
            >
              {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              Show reasoning ({toolParts.length} step{toolParts.length > 1 ? "s" : ""})
            </button>
            {open && (
              <ol className="mt-1.5 space-y-1.5 rounded-lg border p-2.5 text-left text-xs" style={{ borderColor: "rgba(129,140,248,0.18)", background: "rgba(15,15,26,0.6)" }}>
                {toolParts.map((p, i) => {
                  const n = toolName(p.type);
                  const meta = TOOL_LABELS[n] ?? { label: n, icon: Wrench };
                  const Icon = meta.icon;
                  return (
                    <li key={i} className="flex items-start gap-2">
                      <Icon className="mt-0.5 h-3 w-3 shrink-0 text-[#818cf8]" />
                      <div className="min-w-0">
                        <div className="font-medium">
                          {i + 1}. {meta.label}
                          <span className="ml-1.5 opacity-50">
                            {p.state === "output-available" ? "· done" : "· running"}
                          </span>
                        </div>
                        {p.input && (
                          <div className="truncate opacity-50">
                            {JSON.stringify(p.input).slice(0, 120)}
                          </div>
                        )}
                        {p.output?.summary && (
                          <div className="opacity-60">{p.output.summary}</div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        )}

        <div
          className={`inline-block rounded-2xl px-4 py-2.5 text-left text-sm ${
            isUser ? "bg-[#6366f1] text-white" : ""
          }`}
          style={isUser ? {} : { background: "rgba(255,255,255,0.04)" }}
        >
          {isUser ? (
            <span className="whitespace-pre-wrap">{text}</span>
          ) : (
            <div className="markdown-body space-y-2 [&_a]:text-[#a5b4fc] [&_a]:underline [&_code]:rounded [&_code]:bg-black/30 [&_code]:px-1 [&_li]:ml-4 [&_li]:list-disc [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-black/40 [&_pre]:p-3">
              <ReactMarkdown>{text || (streaming ? "…" : "")}</ReactMarkdown>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
