import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Bot, Globe } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CosmicLogo } from "@/components/cosmic/cosmic-logo";
import { ComposerPlusMenu, UrlHighlightOverlay, detectUrls } from "@/components/agent/ComposerPlus";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { AgentRun, ThinkingLine } from "@/components/agent/RunTimeline";
import { restorePreviewHtml } from "@/lib/agent-feedback.functions";
import { ClarificationCard, clarificationFromParts } from "@/components/agent/ClarificationCard";
import { collectActivity } from "@/components/agent/activity";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Button } from "@/components/ui/button";
import { CONNECT_OWN_MODEL_ID, ModelPicker, useModelChoice } from "@/components/agent/ModelPicker";
import type { Activity } from "@/components/agent/activity";
import { useBuildPreferences } from "@/hooks/use-build-preferences";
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

/**
 * A run that was interrupted leaves a tool call with no result behind. Sending
 * that back to the model fails every later message with "An error occurred",
 * so unfinished tool calls are dropped before the conversation is reused.
 */
function withoutDanglingToolCalls(messages: UIMessage[]): UIMessage[] {
  return messages
    .map((message) => ({
    ...message,
    parts: (message.parts ?? []).filter((part) => {
      if (!part.type?.startsWith("tool-")) return true;
      const state = (part as { state?: string }).state;
      return state === "output-available" || state === "output-error";
      }),
    }))
    // A turn with no text or tool result (activity events only) is rejected.
    .filter((message) =>
      (message.parts ?? []).some(
        (part) =>
          (part.type === "text" && part.text.trim().length > 0) ||
          part.type === "reasoning" ||
          part.type === "file" ||
          part.type.startsWith("tool-"),
      ),
    );
}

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
  projectId,
  onUndo,
  startedAt,
}: {
  message: UIMessage;
  streaming: boolean;
  onSend: (text: string) => void;
  onOpenActivity: (activity: Activity) => void;
  activityOpen: boolean;
  projectId: string;
  onUndo?: () => void;
  startedAt?: number;
}) {
  const parts = (message.parts ?? []) as AnyPart[];
  const text = parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("");

  if (message.role === "user") {
    return (
      <Message from="user">
        <MessageContent className="max-w-[85%] bg-primary text-primary-foreground">{text}</MessageContent>
      </Message>
    );
  }

  const clarify = clarificationFromParts(parts);
  const hasActivity = parts.some(
    (p: AnyPart) =>
      p?.type === "data-step" || (typeof p?.type === "string" && p.type.startsWith("tool-")),
  );

  return (
    <div className="flex gap-2.5">
      <div className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border border-border bg-card text-primary">
        <Bot className="h-3.5 w-3.5" />
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <AgentRun
          parts={parts}
          streaming={streaming}
          projectId={projectId}
          messageId={message.id}
          onSend={onSend}
          onUndo={onUndo}
          startedAt={startedAt}
        />
        {hasActivity && !streaming && (
          <button
            type="button"
            onClick={() => onOpenActivity(collectActivity(parts, false))}
            className="text-[11px] font-medium text-primary hover:underline"
          >
            Full activity
          </button>
        )}

        {clarify && (
          <ClarificationCard
            key={clarify.key}
            clarification={clarify.clarification}
            disabled={streaming}
            onSubmit={(answer) => onSend(answer)}
          />
        )}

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
  const resumedRef = useRef(false);
  const { modelId, choose } = useModelChoice();
  const modelRef = useRef(modelId);
  modelRef.current = modelId;
  // Max mode also runs the second refinement pass.
  const powerRef = useRef(modelId === "max");
  powerRef.current = modelId === "max";

  const [runStart, setRunStart] = useState<number | undefined>(undefined);
  const { mode: buildMode, setMode: setBuildMode, reasoning } = useBuildPreferences();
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
            messages: withoutDanglingToolCalls(messages as UIMessage[]),
            projectId,
            model: modelRef.current,
            powerMode: powerRef.current,
            mode: modeRef.current,
            reasoning,
          },
        }),
      }),
    [projectId, reasoning],
  );



  const { messages, sendMessage, regenerate, status, setMessages, stop, error } = useChat({
    id: projectId,
    transport,
    onError: (e) => console.error("[build-chat] stream failed", e),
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

  // A brand-new project runs its brief automatically. This has to be
  // self-healing: a discarded first mount can leave the brief posted but never
  // actually sent, which looked like "the agent ignored my first prompt".
  useEffect(() => {
    if (!historyLoaded || !initialPrompt || busy) return;
    if (messages.some((message) => message.role === "assistant")) return;

    const last = messages[messages.length - 1];
    const brief = initialPrompt.trim();

    if (messages.length === 0 && !seededRef.current) {
      seededRef.current = true;
      setRunStart(Date.now());
      void sendMessage({ text: initialPrompt });
      return;
    }

    // The brief is sitting there unanswered — run it instead of posting it again.
    const stalled =
      last?.role === "user" &&
      (last.parts ?? []).some((part) => part.type === "text" && part.text.trim() === brief);
    if (stalled && !resumedRef.current) {
      resumedRef.current = true;
      setRunStart(Date.now());
      void regenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyLoaded, initialPrompt, busy, messages.length]);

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

  const restore = useServerFn(restorePreviewHtml);

  /** Every real build this conversation produced, oldest first. */
  const builds = useMemo(() => {
    const out: { id: string; html: string; files: { path: string; content: string }[] }[] = [];
    for (const m of messages) {
      const built = [...((m.parts ?? []) as AnyPart[])]
        .reverse()
        .find((p) => p.type === "tool-build_website" && p.output?.code);
      if (built) {
        out.push({
          id: m.id,
          html: built.output.code as string,
          files: (built.output.allFiles ?? []) as { path: string; content: string }[],
        });
      }
    }
    return out;
  }, [messages]);

  /** Undo is offered only when an earlier real build exists to go back to. */
  const undoFor = useCallback(
    (messageId: string) => {
      const index = builds.findIndex((b) => b.id === messageId);
      if (index <= 0) return undefined;
      const previous = builds[index - 1];
      return async () => {
        const result = await restore({ data: { projectId, html: previous.html } });
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        lastSiteRef.current = `undo:${previous.id}`;
        onSite({ html: previous.html, files: previous.files });
        toast.success("Reverted to the previous version");
      };
    },
    [builds, projectId, restore, onSite],
  );

  const detectedUrls = useMemo(() => detectUrls(input), [input]);

  const submit = useCallback(() => {
    const text = input.trim();
    if (!text || busy) return;
    if (modelId === CONNECT_OWN_MODEL_ID) {
      toast.error("Connect your own AI provider before building on the free plan.");
      return;
    }
    setRunStart(Date.now());
    sendMessage({ text });
    setInput("");
  }, [input, busy, modelId, sendMessage]);

  // The plan produced in Plan mode never fills the chat: it floats above the
  // composer as an inspectable task list, and opens full size in the pane.
  const pendingPlan = useMemo(() => latestPendingPlan(messages as { parts?: AnyPart[] }[]), [
    messages,
  ]);

  /** The plan the user approved — kept so its tasks can track real progress. */
  const [approvedPlan, setApprovedPlan] = useState<AgentPlan | null>(null);
  const [planDismissed, setPlanDismissed] = useState(false);

  useEffect(() => {
    if (pendingPlan) {
      setApprovedPlan(null);
      setPlanDismissed(false);
    }
  }, [pendingPlan]);

  /** Real streamed steps of the newest run, used for live task progress. */
  const liveSteps = useMemo(() => {
    const last = messages[messages.length - 1];
    if (!last) return [];
    return collectActivity((last.parts ?? []) as AnyPart[], busy).steps;
  }, [messages, busy]);

  const approvePlan = useCallback(
    (plan?: AgentPlan) => {
      const target = plan ?? pendingPlan;
      if (!target || busy) return;
      setApprovedPlan(target);
      setBuildMode("build");
      onPlan?.(null);
      sendMessage({ text: approvalMessage(target) });
    },
    [pendingPlan, busy, sendMessage, onPlan, setBuildMode],
  );

  const requestPlanChanges = useCallback(
    (plan: AgentPlan, change: string) => {
      if (busy) return;
      onPlan?.(null);
      sendMessage({ text: editMessage(plan, change) });
    },
    [busy, sendMessage, onPlan],
  );

  useEffect(() => {
    onPlan?.(pendingPlan, { approve: () => approvePlan() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPlan]);

  const floatingPlan = approvedPlan ?? (buildMode === "plan" ? pendingPlan : null);





  return (
    <>
      <div ref={scrollRef} className="workspace-scroll flex-1 space-y-6 overflow-y-auto bg-workspace-rail px-4 py-5 text-foreground">
        {historyLoaded && messages.length === 0 && (
          <div className="mx-auto mt-10 max-w-md text-center">
            <CosmicLogo size={56} />
            <h3 className="mt-4 font-display text-base font-semibold">Your workspace is ready</h3>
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
            onSend={(text) => {
              setRunStart(Date.now());
              void sendMessage({ text });
            }}
            onOpenActivity={(a) => onOpenActivity?.(a)}
            activityOpen={!!activityOpen}
            projectId={projectId}
            onUndo={undoFor(m.id)}
            startedAt={runStart}
          />
        ))}

        {status === "submitted" && (
          <ThinkingLine hasFirstEvent={false} streaming startedAt={runStart} />
        )}


        {error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error.message || "Something went wrong. Try again."}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border bg-card p-3 text-foreground">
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
              <Button
                onClick={approvePlan}
                disabled={busy}
                size="sm"
              >
                Approve &amp; build
              </Button>
              <Button
                onClick={() => onPlan?.(pendingPlan, { open: true, approve: approvePlan })}
                variant="outline"
                size="sm"
              >
                See full plan
              </Button>
            </div>
          </div>
        )}
        {detectedUrls.length > 0 && (

          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {detectedUrls.map((u) => (
              <span
                key={u}
                className="inline-flex items-center gap-1 rounded-md border border-success/20 bg-success/10 px-2.5 py-1 text-[11px] font-medium text-success"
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
        <PromptInput
          onSubmit={() => submit()}
          className={`rounded-lg border bg-background shadow-sm transition-colors ${
            detectedUrls.length > 0 ? "border-success" : "border-input"
          }`}
        >
          <div className="relative">
            <UrlHighlightOverlay value={input} />
            <PromptInputTextarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Warp to build or change anything…"
              className="relative max-h-52 min-h-[72px] px-3 text-sm leading-6"
            />
          </div>

          <PromptInputFooter>
            <PromptInputTools>
            <div className="flex h-8 shrink-0 items-center rounded-lg border border-border/70 bg-muted/60 p-0.5">
              {(["build", "plan"] as const).map((m) => (
                <Button
                  key={m}
                  type="button"
                  onClick={() => setBuildMode(m)}
                  aria-pressed={buildMode === m}
                  title={
                    m === "plan"
                      ? "Plan mode: research and design a full plan first (costs 2 credits)"
                      : "Build mode: build straight away"
                  }
                  variant="ghost"
                  size="sm"
                  className={`h-7 px-2.5 capitalize ${
                    buildMode === m
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m}
                </Button>
              ))}
            </div>
            <ModelPicker value={modelId} onChange={choose} />
            <ComposerPlusMenu
              onPrompt={(t) => {
                setInput(t);
                inputRef.current?.focus();
              }}
            />
            </PromptInputTools>
            <PromptInputSubmit status={status} onStop={stop} disabled={!busy && !input.trim()} />
          </PromptInputFooter>
        </PromptInput>

      </div>
    </>
  );
}
