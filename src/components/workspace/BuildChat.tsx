import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import ReactMarkdown from "react-markdown";
import { ArrowUp, Square, Globe, FileCode2, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CosmicLogo } from "@/components/cosmic/cosmic-logo";
import { ComposerPlusMenu, UrlHighlightOverlay, detectUrls } from "@/components/agent/ComposerPlus";
import { ThinkingSequence, taskStatusLabel } from "@/components/agent/ThinkingSequence";
import {
  PlanCard,
  plansFromParts,
  approvalMessage,
  editMessage,
} from "@/components/agent/PlanCard";


// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

export type BuiltSite = { html: string; files: { path: string; content: string }[] };

type HistoryRow = {
  id: string;
  role: string;
  content: string | null;
  parts: unknown;
};

function toUIMessages(rows: HistoryRow[]): UIMessage[] {
  return rows.map((r) => {
    const p = (r.parts ?? {}) as { ui?: AnyPart[] };
    const parts =
      Array.isArray(p.ui) && p.ui.length ? p.ui : [{ type: "text", text: r.content ?? "" }];
    return { id: r.id, role: r.role === "user" ? "user" : "assistant", parts } as UIMessage;
  });
}

/** Persistent list of every file the agent really wrote in this turn. */
function CreatedFiles({ parts }: { parts: AnyPart[] }) {
  const files: { path: string; bytes: number }[] = [];
  for (const p of parts) {
    if (typeof p?.type !== "string" || !p.type.startsWith("tool-")) continue;
    const out = p.output;
    if (Array.isArray(out?.files)) {
      for (const f of out.files) {
        if (f?.path) files.push({ path: f.path, bytes: f.bytes ?? 0 });
      }
    }
  }
  if (files.length === 0) return null;
  return (
    <div className="rounded-xl border border-border/60 bg-card/50 p-3">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Created {files.length} file{files.length === 1 ? "" : "s"}
      </p>
      <ul className="space-y-1">
        {files.map((f, i) => (
          <li key={f.path + i} className="flex items-center gap-2 text-xs">
            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="truncate font-mono">{f.path}</span>
            {f.bytes > 0 && (
              <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">
                {(f.bytes / 1024).toFixed(1)} KB
              </span>
            )}
            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          </li>
        ))}
      </ul>
    </div>
  );
}

function SearchResults({ parts }: { parts: AnyPart[] }) {
  const results: { title: string; url: string }[] = [];
  for (const p of parts) {
    if (p?.type === "tool-web_search" && Array.isArray(p.output?.results)) {
      for (const r of p.output.results) if (r?.url) results.push({ title: r.title, url: r.url });
    }
  }
  if (!results.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {results.slice(0, 6).map((r, i) => (
        <a
          key={r.url + i}
          href={r.url}
          target="_blank"
          rel="noreferrer"
          className="max-w-[220px] truncate rounded-full border border-border/60 bg-card/60 px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
        >
          {r.title || r.url}
        </a>
      ))}
    </div>
  );
}

function Bubble({
  message,
  streaming,
  lastUserText,
  onSend,
}: {
  message: UIMessage;
  streaming: boolean;
  lastUserText: string;
  onSend: (text: string) => void;
}) {

  const parts = (message.parts ?? []) as AnyPart[];
  const text = parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("");

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">
          {text}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <div className="mt-0.5 shrink-0">
        <CosmicLogo size={26} animated={streaming && !text} />
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <ThinkingSequence
          parts={parts}
          streaming={streaming}
          hasText={text.length > 0}
          taskLabel={taskStatusLabel(lastUserText, parts)}
        />
        <SearchResults parts={parts} />
        {plansFromParts(parts).map(({ key, plan }) => (
          <PlanCard
            key={key}
            plan={plan}
            disabled={streaming}
            onApprove={(p) => onSend(approvalMessage(p))}
            onEdit={(p, change) => onSend(editMessage(p, change))}
          />
        ))}
        <CreatedFiles parts={parts} />

        {text && (
          <div className="prose prose-sm max-w-none text-sm leading-relaxed prose-headings:text-foreground prose-p:text-foreground prose-strong:text-foreground prose-a:text-primary prose-li:text-foreground prose-code:text-foreground">
            <ReactMarkdown>{text}</ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
}

export function BuildChat({
  projectId,
  initialPrompt,
  onSite,
}: {
  projectId: string;
  /** Sent automatically once for a brand-new project. */
  initialPrompt?: string | null;
  onSite: (site: BuiltSite) => void;
}) {
  const [input, setInput] = useState("");
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const tokenRef = useRef("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const seededRef = useRef(false);
  const lastSiteRef = useRef<string>("");

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/build-chat",
        prepareSendMessagesRequest: ({ messages }) => ({
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokenRef.current}`,
          },
          body: { messages, projectId },
        }),
      }),
    [projectId],
  );

  const { messages, sendMessage, status, setMessages, stop, error } = useChat({
    id: projectId,
    transport,
  });

  const busy = status === "submitted" || status === "streaming";

  // Auth token + prior conversation for this project.
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      tokenRef.current = data.session?.access_token ?? "";

      const { data: rows } = await supabase
        .from("messages")
        .select("id, role, content, parts")
        .eq("project_id", projectId)
        .in("role", ["user", "assistant"])
        .order("created_at", { ascending: true });
      if (!alive) return;
      const history = toUIMessages((rows as HistoryRow[]) ?? []);
      if (history.length) setMessages(history);
      setHistoryLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, [projectId, setMessages]);

  // Kick off the very first build automatically from the project brief.
  useEffect(() => {
    if (!historyLoaded || seededRef.current) return;
    if (initialPrompt && messages.length === 0) {
      seededRef.current = true;
      sendMessage({ text: initialPrompt });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyLoaded, initialPrompt]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  // Push every real build into the live preview panel.
  useEffect(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const parts = (messages[i].parts ?? []) as AnyPart[];
      const built = [...parts]
        .reverse()
        .find(
          (p) =>
            p.type === "tool-build_website" && p.state === "output-available" && p.output?.code,
        );
      if (built) {
        const key = `${messages[i].id}:${built.toolCallId ?? ""}`;
        if (key !== lastSiteRef.current) {
          lastSiteRef.current = key;
          onSite({
            html: built.output.code as string,
            files: (built.output.allFiles ?? []) as { path: string; content: string }[],
          });
        }
        break;
      }
    }
  }, [messages, onSite]);

  const lastUserText = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role !== "user") continue;
      return ((messages[i].parts ?? []) as AnyPart[])
        .filter((p) => p.type === "text")
        .map((p) => p.text)
        .join("");
    }
    return "";
  }, [messages]);

  const detectedUrls = useMemo(() => detectUrls(input), [input]);

  const submit = useCallback(() => {
    const text = input.trim();
    if (!text || busy) return;
    sendMessage({ text });
    setInput("");
  }, [input, busy, sendMessage]);

  return (
    <>
      <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto p-4 cosmic-scroll">
        {historyLoaded && messages.length === 0 && (
          <div className="mx-auto mt-10 max-w-md text-center">
            <CosmicLogo size={56} />
            <h3 className="mt-4 text-base font-semibold">Your agent is ready</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Ask it to build or change your site, research something live, or paste a website URL —
              it will open the page, screenshot it, read your files and write real code.
            </p>
          </div>
        )}

        {messages.map((m) => (
          <Bubble
            key={m.id}
            message={m}
            streaming={busy}
            lastUserText={lastUserText}
            onSend={(text) => sendMessage({ text })}
          />

        ))}

        {status === "submitted" && (
          <div className="flex gap-3">
            <div className="mt-0.5 shrink-0">
              <CosmicLogo size={26} animated />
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
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error.message || "Something went wrong. Try again."}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border/60 p-3">
        {detectedUrls.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {detectedUrls.map((u) => (
              <span
                key={u}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium"
                style={{ background: "rgba(22,163,74,0.14)", color: "#15803D" }}
              >
                <Globe className="h-3 w-3" />
                {u}
              </span>
            ))}
            <span className="text-[11px] text-muted-foreground">
              The agent will open this site and screenshot it
            </span>
          </div>
        )}
        <div
          className="relative flex items-end gap-2 rounded-xl border bg-card/60 p-2"
          style={{ borderColor: detectedUrls.length > 0 ? "#16A34A" : undefined }}
        >
          <ComposerPlusMenu
            onPrompt={(t) => {
              setInput(t);
              inputRef.current?.focus();
            }}
          />
          <div className="relative min-w-0 flex-1">
            <UrlHighlightOverlay value={input} />
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
              rows={1}
              placeholder="Ask Warp to build or change anything… or paste a website URL"
              className="relative max-h-40 min-h-[40px] w-full resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          {busy ? (
            <button
              onClick={stop}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-secondary text-foreground"
              aria-label="Stop"
            >
              <Square className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={!input.trim()}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gradient-cosmic text-white transition-transform hover:scale-105 disabled:scale-100 disabled:opacity-40"
              aria-label="Send"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </>
  );
}
