import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import ReactMarkdown from "react-markdown";
import { ArrowUp, Square, Globe } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CosmicLogo } from "@/components/cosmic/cosmic-logo";
import { ComposerPlusMenu, UrlHighlightOverlay, detectUrls } from "@/components/agent/ComposerPlus";
import { ActivityBox, BreathingGlow } from "@/components/agent/ActivityBox";
import { ModelPicker, useModelChoice } from "@/components/agent/ModelPicker";
import type { Activity } from "@/components/agent/activity";
import {
  PlanCard,
  plansFromParts,
  latestPendingPlan,
  approvalMessage,
  editMessage,
  type AgentPlan,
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

function Bubble({
  message,
  streaming,
  onSend,
  onOpenActivity,
  activityOpen,
}: {
  message: UIMessage;
  streaming: boolean;
  onSend: (text: string) => void;
  onOpenActivity: (activity: Activity) => void;
  activityOpen: boolean;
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

  const hasActivity = parts.some(
    (p: AnyPart) =>
      p?.type === "data-step" || (typeof p?.type === "string" && p.type.startsWith("tool-")),
  );

  return (
    <div className="flex gap-3">
      <div className="mt-0.5 shrink-0">
        {streaming && !text && !hasActivity ? (
          <BreathingGlow size={26} />
        ) : (
          <CosmicLogo size={26} animated={false} />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <ActivityBox
          parts={parts}
          streaming={streaming}
          onOpen={onOpenActivity}
          expanded={activityOpen}
        />
        {plansFromParts(parts)
          .filter(({ plan }) => !plan.awaiting_approval)
          .map(({ key, plan }) => (
            <PlanCard
              key={key}
              plan={plan}
              disabled={streaming}
              onApprove={(p) => onSend(approvalMessage(p))}
              onEdit={(p, change) => onSend(editMessage(p, change))}
            />
          ))}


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
  onOpenActivity,
  activityOpen,
  onBusyChange,
  onPlan,
  planOpen,
}: {
  projectId: string;
  /** Sent automatically once for a brand-new project. */
  initialPrompt?: string | null;
  onSite: (site: BuiltSite) => void;
  /** Clicking the activity box opens the full timeline in the preview pane. */
  onOpenActivity?: (activity: Activity) => void;
  activityOpen?: boolean;
  onBusyChange?: (busy: boolean) => void;
  /** Pending plan changes — the preview pane shows the full plan. */
  onPlan?: (plan: AgentPlan | null, opts?: { open?: boolean; approve?: () => void }) => void;
  planOpen?: boolean;
}) {
  const [input, setInput] = useState("");
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const tokenRef = useRef("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const seededRef = useRef(false);
  const { modelId, choose } = useModelChoice();
  const modelRef = useRef(modelId);
  modelRef.current = modelId;
  // Max mode also runs the second refinement pass.
  const powerRef = useRef(modelId === "max");
  powerRef.current = modelId === "max";

  const [buildMode, setBuildMode] = useState<"build" | "plan">("build");
  const modeRef = useRef(buildMode);
  modeRef.current = buildMode;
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
          body: {
            messages,
            projectId,
            model: modelRef.current,
            powerMode: powerRef.current,
            mode: modeRef.current,
          },
        }),
      }),
    [projectId],
  );



  const { messages, sendMessage, status, setMessages, stop, error } = useChat({
    id: projectId,
    transport,
  });

  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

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
    const hasAssistantReply = messages.some((message) => message.role === "assistant");
    if (initialPrompt && !hasAssistantReply) {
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

  const detectedUrls = useMemo(() => detectUrls(input), [input]);

  const submit = useCallback(() => {
    const text = input.trim();
    if (!text || busy) return;
    sendMessage({ text });
    setInput("");
  }, [input, busy, sendMessage]);

  // The plan produced in Plan mode never fills the chat: it lives in a compact
  // bar above the composer, and its full text opens in the preview pane.
  const pendingPlan = useMemo(() => latestPendingPlan(messages as { parts?: AnyPart[] }[]), [
    messages,
  ]);

  const approvePlan = useCallback(() => {
    if (!pendingPlan || busy) return;
    setBuildMode("build");
    onPlan?.(null);
    sendMessage({ text: approvalMessage(pendingPlan) });
  }, [pendingPlan, busy, sendMessage, onPlan]);

  useEffect(() => {
    onPlan?.(pendingPlan, { approve: approvePlan });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPlan]);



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
            streaming={busy && m.id === messages[messages.length - 1]?.id}
            onSend={(text) => sendMessage({ text })}
            onOpenActivity={(a) => onOpenActivity?.(a)}
            activityOpen={!!activityOpen}
          />
        ))}

        {status === "submitted" && (
          <div className="flex items-center gap-3">
            <BreathingGlow size={26} />
            <span className="warp-shimmer text-sm font-medium text-muted-foreground">Thinking…</span>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error.message || "Something went wrong. Try again."}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border/60 p-3">
        {/* Pending plan — compact, above the composer, never inside the chat. */}
        {pendingPlan && (
          <div className="mb-2 rounded-xl border border-primary/30 bg-primary/5 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
              Plan ready — approve to build
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
              {pendingPlan.title || "Proposed build"}
            </p>
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
              {[
                pendingPlan.pages?.length ? `${pendingPlan.pages.length} pages` : null,
                pendingPlan.files?.length ? `${pendingPlan.files.length} files` : null,
                pendingPlan.steps?.length ? `${pendingPlan.steps.length} steps` : null,
                pendingPlan.design_direction,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="mt-2.5 flex gap-2">
              <button
                onClick={approvePlan}
                disabled={busy}
                className="rounded-lg bg-gradient-cosmic px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
              >
                Approve &amp; build
              </button>
              <button
                onClick={() => onPlan?.(pendingPlan, { open: true, approve: approvePlan })}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  planOpen
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border/70 text-foreground"
                }`}
              >
                See full plan
              </button>
            </div>
          </div>
        )}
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
          <div className="flex h-9 shrink-0 items-center rounded-lg border border-border/70 bg-muted/50 p-0.5">
            {(["build", "plan"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setBuildMode(m)}
                aria-pressed={buildMode === m}
                title={
                  m === "plan"
                    ? "Plan mode: research and design a full plan first (costs 2 credits)"
                    : "Build mode: build straight away"
                }
                className={`h-8 rounded-md px-2.5 text-xs font-medium capitalize transition ${
                  buildMode === m
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <ModelPicker value={modelId} onChange={choose} />

          <button
            type="button"
            onClick={() => setPowerMode((p) => !p)}
            aria-pressed={powerMode}
            title="Power Mode: draft with your model, then refine with Codestral"
            className={`h-9 shrink-0 rounded-lg border px-2.5 text-xs font-medium transition ${
              powerMode
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border/70 bg-muted/50 text-muted-foreground hover:bg-muted"
            }`}
          >
            ⚡ Power
          </button>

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
