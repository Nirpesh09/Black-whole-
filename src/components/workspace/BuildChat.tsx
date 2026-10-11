import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { WEBSITE_TEMPLATES } from "@/lib/website-templates/catalog";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Globe, Paperclip, X } from "lucide-react";
import { AgentOrb } from "@/components/ui/ThinkingOrb";
import { supabase } from "@/integrations/supabase/client";
import { AgentBot, avatarForProject } from "@/components/agent/AgentBot";
import { ComposerPlusMenu, UrlHighlightOverlay, detectUrls } from "@/components/agent/ComposerPlus";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { BuildRunOrb, BuildRunSummary } from "@/components/workspace/BuildRun";
import { IntentFrame } from "@/components/workspace/IntentFrame";
import { ThinkingStream } from "@/components/workspace/ThinkingStream";
import { restorePreviewHtml } from "@/lib/agent-feedback.functions";
import { reportWatcherError } from "@/lib/watcher.functions";
import { ClarificationCard, clarificationFromParts } from "@/components/agent/ClarificationCard";
import { PromptScoreCard, promptScoreFromParts } from "@/components/agent/PromptScoreCard";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Button } from "@/components/ui/button";
import {
  CONNECT_OWN_MODEL_ID,
  ModelPicker,
  useModelChoice,
  usePremiumStatus,
} from "@/components/agent/ModelPicker";
import { PremiumModal, type PremiumReason } from "@/components/premium/PremiumModal";
import { collectActivity, type Activity } from "@/components/agent/activity";
import {
  CopyMessageButton,
  InlineDiffs,
  LiveStatusLine,
  RunDuration,
} from "@/components/workspace/AgentUx";
import { PHASE_HUE } from "@/lib/agent-phase";
import { useBuildPreferences } from "@/hooks/use-build-preferences";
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

/**
 * A run that was interrupted leaves a tool call with no result behind. Sending
 * that back to the model fails every later message with "An error occurred",
 * so unfinished tool calls are dropped before the conversation is reused.
 */
function withoutDanglingToolCalls(messages: UIMessage[]): UIMessage[] {
  return (
    messages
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
      )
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
  onApprovePlan,
  onOpenActivity,
  activityOpen,
  projectId,
  onUndo,
  startedAt,
  onStop,
}: {
  message: UIMessage;
  streaming: boolean;
  onSend: (text: string) => void;
  onApprovePlan: (plan: import("@/components/agent/PlanCard").AgentPlan) => void;
  onOpenActivity: (activity: Activity, parts: AnyPart[]) => void;
  activityOpen: boolean;
  projectId: string;
  onUndo?: () => void;
  startedAt?: number;
  onStop?: () => void;
}) {
  // Memoised so the `?? []` fallback does not create a new array identity on every
  // render and invalidate every effect and memo below it.
  const parts = useMemo(() => (message.parts ?? []) as AnyPart[], [message.parts]);
  const liveActivity = useMemo(() => collectActivity(parts, streaming), [parts, streaming]);
  const liveHue = liveActivity.phase ? PHASE_HUE[liveActivity.phase.phase] : undefined;
  const text = parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("");

  if (message.role === "user") {
    return (
      <Message from="user">
        <MessageContent className="max-w-[85%] bg-primary text-primary-foreground">
          {text}
        </MessageContent>
      </Message>
    );
  }

  const avatar = useMemo(() => avatarForProject(projectId), [projectId]);

  const clarify = clarificationFromParts(parts);
  const promptScore = promptScoreFromParts(parts);
  const plans = plansFromParts(parts);
  // Plan mode is the only interactive surface left: an awaiting-approval plan
  // must keep its approve/edit UI or the run would stall with no way forward.
  const awaiting = plans.some(({ plan }) => plan.awaiting_approval === true);
  // The model's own closing text — shown as a plain message in plan mode.
  const plainText = parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("")
    .trim();

  return (
    <div className="flex gap-2.5">
      <div
        className={`mt-0.5 h-6 w-6 shrink-0 ${streaming ? "run-chip-breathe" : ""}`}
        style={streaming ? ({ "--run-accent": liveHue } as React.CSSProperties) : undefined}
      >
        <AgentBot
          state={streaming ? "working" : "idle"}
          size={24}
          type={avatar.type}
          seed={avatar.seed}
          showLabel={false}
        />
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        {/* What the agent understood, and its real reasoning stream — both
            honest, both streamed from the server, never fabricated. */}
        <IntentFrame parts={parts} />
        <ThinkingStream parts={parts} streaming={streaming} />
        {/* Inline file diffs, rendered from the real streamed parts. */}
        <InlineDiffs parts={parts} />
        {/* The card-free flow: a breathing glowing live stream while the agent
            works, and ONE full summary message when it finishes. */}
        {streaming ? (
          <BuildRunOrb parts={parts} streaming={streaming} startedAt={startedAt} onStop={onStop} />
        ) : awaiting ? (
          plainText && (
            <div className="whitespace-pre-wrap text-[13.5px] leading-6 text-[color:var(--run-ink,#0A0A0A)]">
              {plainText}
            </div>
          )
        ) : (
          <>
            <BuildRunSummary parts={parts} />
            <div className="flex items-center gap-1.5 pt-0.5">
              <CopyMessageButton text={plainText} />
              <RunDuration startedAt={startedAt} />
            </div>
          </>
        )}

        {promptScore && !promptScore.score.ready && (
          <PromptScoreCard
            key={promptScore.key}
            score={promptScore.score}
            disabled={streaming}
            onSubmit={(answer) => onSend(answer)}
          />
        )}

        {plans
          .filter(({ plan }) => plan.awaiting_approval === true)
          .map(({ key, plan }) => (
            <PlanCard
              key={key}
              plan={plan}
              disabled={streaming}
              interactive
              onApprove={(approved) => onApprovePlan(approved)}
              onEdit={(current, change) => onSend(editMessage(current, change))}
            />
          ))}

        {clarify && (
          <ClarificationCard
            key={clarify.key}
            clarification={clarify.clarification}
            disabled={streaming}
            onSubmit={(answer) => onSend(answer)}
          />
        )}
      </div>
    </div>
  );
}

export function BuildChat({
  projectId,
  initialPrompt,
  templateId,
  xrayRequest,
  onSite,
  onOpenActivity,
  activityOpen,
  onBusyChange,
  onVerifiedEdit,
  onActivityChange,
}: {
  projectId: string;
  /** Sent automatically once for a brand-new project. */
  initialPrompt?: string | null;
  /** Template ID — when set, the agent greets and asks for changes instead of auto-building. */
  templateId?: string | null;
  /** X-Ray edit: prompt sent whenever the user points at an element on the preview. */
  xrayRequest?: { text: string; nonce: number } | null;
  onSite: (site: BuiltSite) => void;
  /** Clicking the activity box opens the full timeline in the preview pane. */
  onOpenActivity?: (activity: Activity, parts: AnyPart[]) => void;
  activityOpen?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onVerifiedEdit?: () => void;
  onActivityChange?: (activity: Activity) => void;
}) {
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const heroAvatar = useMemo(() => avatarForProject(projectId), [projectId]);
  const tokenRef = useRef("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const seededRef = useRef(false);
  const resumedRef = useRef(false);
  const { modelId, choose } = useModelChoice();
  const modelRef = useRef(modelId);
  modelRef.current = modelId;
  // Max and Ultra also run the second refinement pass.
  const powerRef = useRef(modelId === "max" || modelId.startsWith("ultra"));
  powerRef.current = modelId === "max" || modelId.startsWith("ultra");
  const { data: premiumStatus, refetch: refetchPremium } = usePremiumStatus();
  const [premiumReason, setPremiumReason] = useState<PremiumReason | null>(null);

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

  // ── Stall watchdog ──────────────────────────────────────────────────────
  // A run whose stream died (gateway 402/timeout/dead key) used to spin
  // "Thinking/Solving" forever with no way out. Track the last real stream
  // update; if the stream goes truly silent for 90s, retry once, then stop.
  //
  // ROOT-CAUSE FIX (Oct 2026): the old signature hashed only CONTENT LENGTHS.
  // The server's data-ping heartbeat ({ts: Date.now()}, every 20s) serializes
  // to the SAME length every time (all 13-digit timestamps), so pings never
  // changed the signature and healthy long runs were killed at 90s. The
  // signature now hashes actual content values, so every ping proves the
  // stream is alive and resets the watchdog.
  const lastStreamSigRef = useRef("");
  const lastStreamAtRef = useRef(Date.now());
  const lastPingAtRef = useRef(Date.now());
  const stallRetriedRef = useRef(false);
  const wasBusyRef = useRef(false);

  // Reset stall tracking whenever a new run starts.
  useEffect(() => {
    if (busy && !wasBusyRef.current) {
      stallRetriedRef.current = false;
      lastStreamAtRef.current = Date.now();
      lastPingAtRef.current = Date.now();
      lastStreamSigRef.current = "";
    }
    wasBusyRef.current = busy;
  }, [busy]);

  // Tiny string hash for the progress signature — cheap, no crypto needed.
  const hashStr = (s: string): string => {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
    return h.toString(36);
  };

  useEffect(() => {
    if (!busy) return;
    const last = messages[messages.length - 1];
    // Track REAL progress: hash actual content values, not just lengths.
    // data-ping heartbeats carry a fresh timestamp each time — the hash
    // changes, proving the stream is alive even during long silent tool runs.
    let sig = `${messages.length}|`;
    let sawPing = false;
    for (const p of (last?.parts ?? []) as AnyPart[]) {
      const t = (p as { type?: string })?.type ?? "";
      if (t === "text") sig += `t${hashStr((p as { text?: string }).text ?? "")};`;
      else if (t.startsWith("data-")) {
        sig += `${t}${hashStr(JSON.stringify((p as { data?: unknown }).data ?? ""))};`;
        if (t === "data-ping") sawPing = true;
      } else sig += `${t};`;
    }
    if (sig !== lastStreamSigRef.current) {
      lastStreamSigRef.current = sig;
      lastStreamAtRef.current = Date.now();
    }
    if (sawPing) lastPingAtRef.current = Date.now();
  }, [messages, busy]);
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => {
      const now = Date.now();
      // Truly dead only when BOTH content and heartbeats stop for 90s.
      // Pings arriving = server alive during a long tool run — never kill those.
      if (now - lastStreamAtRef.current <= 90_000 || now - lastPingAtRef.current <= 90_000) return;

      // Report to the Watcher so Nirpesh and the agent both see it and it
      // gets queued for investigation — stalls are server-side, the browser
      // error hooks would never catch them.
      void reportWatcherError({
        errorType: "agent_stall",
        message: `Agent run stalled: no stream activity or heartbeat for 90s (model: ${modelId}, project: ${projectId})`,
        url: typeof window !== "undefined" ? window.location.href : "",
      }).catch(() => {
        /* watcher reporting must never break chat */
      });

      if (!stallRetriedRef.current) {
        // First stall: one automatic retry instead of giving up on the user.
        stallRetriedRef.current = true;
        lastStreamAtRef.current = Date.now();
        lastPingAtRef.current = Date.now();
        toast.info("The run went quiet — retrying automatically…");
        try {
          void regenerate();
        } catch {
          /* regenerate threw; the next tick will stop the run honestly */
        }
      } else {
        // The retry stalled too — the stream is genuinely dead.
        stop();
        toast.error("The run stalled with no response after a retry — stopped it.", {
          description: "Your prompt is saved. Please send it again, or check your AI provider connection in Settings.",
        });
      }
    }, 5_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, stop, regenerate, projectId]);
  const activityChangeRef = useRef(onActivityChange);
  activityChangeRef.current = onActivityChange;
  const verifiedEditRef = useRef(onVerifiedEdit);
  verifiedEditRef.current = onVerifiedEdit;
  const lastEditRef = useRef("");

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  // X-Ray pick: the user described a change on a preview element and pressed
  // send — post it as the next chat message right away.
  const xrayNonceRef = useRef(0);
  useEffect(() => {
    if (!xrayRequest || busy) return;
    if (xrayRequest.nonce === xrayNonceRef.current) return;
    xrayNonceRef.current = xrayRequest.nonce;
    setRunStart(Date.now());
    void sendMessage({ text: xrayRequest.text });
  }, [xrayRequest, busy, sendMessage]);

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

  // Keep the separate Activity view in sync with the same streamed parts as chat.
  useEffect(() => {
    const latest = [...messages].reverse().find((m) => m.role === "assistant");
    if (latest)
      activityChangeRef.current?.(collectActivity((latest.parts ?? []) as AnyPart[], busy));
  }, [messages, busy]);

  // Push every real build into the live preview panel.
  useEffect(() => {
    if (busy || !historyLoaded || !runStart) return;
    const latest = messages[messages.length - 1];
    if (latest?.role === "assistant") {
      const parts = (latest.parts ?? []) as AnyPart[];
      const edited = [...parts]
        .reverse()
        .find(
          (p) =>
            p.type === "tool-apply_patch" &&
            p.state === "output-available" &&
            p.output?.applied === true &&
            p.output?.checks?.ok === true,
        );
      if (edited) {
        const editKey = `${latest.id}:${edited.toolCallId ?? ""}`;
        if (editKey !== lastEditRef.current) {
          lastEditRef.current = editKey;
          verifiedEditRef.current?.();
        }
      }
      const built = [...parts]
        .reverse()
        .find(
          (p) =>
            p.type === "tool-build_website" &&
            p.state === "output-available" &&
            p.output?.code &&
            true,
        );
      if (built) {
        const key = `${latest.id}:${built.toolCallId ?? ""}`;
        if (key !== lastSiteRef.current) {
          lastSiteRef.current = key;
          onSite({
            html: built.output.code as string,
            files: (built.output.allFiles ?? []) as { path: string; content: string }[],
          });
        }
      }
    }
  }, [messages, onSite, busy, historyLoaded, runStart]);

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
    if (modelId.startsWith("ultra") && !premiumStatus?.isOwner) {
      if (!premiumStatus?.isPremium) {
        setPremiumReason("plan");
        return;
      }
      if ((premiumStatus?.ultraBalance ?? 0) <= 0) {
        setPremiumReason("credits");
        return;
      }
    }
    setRunStart(Date.now());
    const fileList = attachments.length
      ? (() => {
          const transfer = new DataTransfer();
          for (const file of attachments) transfer.items.add(file);
          return transfer.files;
        })()
      : undefined;
    sendMessage({ text, files: fileList });
    setInput("");
    setAttachments([]);
    if (modelId.startsWith("ultra")) void refetchPremium();
  }, [input, attachments, busy, modelId, sendMessage, premiumStatus, refetchPremium]);

  const glowStyle = useMemo(() => {
    const last = messages[messages.length - 1];
    const activity =
      last?.role === "assistant" ? collectActivity((last.parts ?? []) as AnyPart[], busy) : null;
    return {
      "--agent-glow": activity?.phase ? PHASE_HUE[activity.phase.phase] : undefined,
    } as React.CSSProperties;
  }, [messages, busy]);

  /** Parts for the live status line pinned above the composer. */
  const liveParts = useMemo(() => {
    const last = messages[messages.length - 1];
    return last?.role === "assistant" ? ((last.parts ?? []) as AnyPart[]) : [];
  }, [messages]);

  return (
    <>
      <div
        ref={scrollRef}
        className="workspace-scroll flex-1 space-y-6 overflow-y-auto bg-workspace-rail px-4 py-5 text-foreground"
        style={glowStyle}
      >
        {historyLoaded && messages.length === 0 && (
          <div className="mx-auto mt-10 max-w-md text-center">
            <AgentBot
              state={busy ? "working" : "idle"}
              size={96}
              type={heroAvatar.type}
              seed={heroAvatar.seed}
            />
            {templateId ? (
              <>
                <h3 className="mt-4 font-display text-base font-semibold">
                  {WEBSITE_TEMPLATES.find((x) => x.id === templateId)?.name ?? "Template"} is loaded
                </h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  I’ve set up the “{WEBSITE_TEMPLATES.find((x) => x.id === templateId)?.name ?? "template"}” template
                  as your starting point. Tell me what you’d like to change — colors, sections, content,
                  layout — or just say “build it” and I’ll create the full site.
                </p>
              </>
            ) : (
              <>
                <h3 className="mt-4 font-display text-base font-semibold">Your workspace is ready</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  Ask it to build or change your site, research something live, or paste a website URL —
                  it will open the page, screenshot it, read your files and write real code.
                </p>
              </>
            )}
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
            onApprovePlan={(plan) => {
              // The approval action is the explicit boundary from read-only
              // planning to a real build. Update the ref before sending so the
              // same request is unambiguously treated as build mode.
              modeRef.current = "build";
              setBuildMode("build");
              setRunStart(Date.now());
              void sendMessage({ text: approvalMessage(plan) });
            }}
            onOpenActivity={(a, p) => onOpenActivity?.(a, p)}
            activityOpen={!!activityOpen}
            projectId={projectId}
            onUndo={undoFor(m.id)}
            // Only the latest run gets a "Worked for …" duration — older
            // messages keep no stale timer.
            startedAt={
              m.id === messages[messages.length - 1]?.id ? runStart : undefined
            }
            onStop={busy ? stop : undefined}
          />
        ))}

        {status === "submitted" && (
          <div className="flex items-center gap-2.5 py-1 pl-8">
            <AgentOrb state="solving" size={32} />
            <span className="text-[13px] font-medium text-[color:var(--run-ink-meta,#9aa5ad)]">
              Thinking…
            </span>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <span className="min-w-0 flex-1">
              {error.message || "Something went wrong. Try again."}
            </span>
            <button
              type="button"
              className="shrink-0 rounded-md border border-destructive/30 px-2 py-1 text-xs font-medium hover:bg-destructive/10"
              onClick={() => {
                setRunStart(Date.now());
                void regenerate();
              }}
            >
              Retry run
            </button>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border bg-card p-3 text-foreground">
        {/* Replit-style live status above the composer while the agent works. */}
        <LiveStatusLine parts={liveParts} busy={busy} />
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
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {attachments.map((file, index) => (
              <span
                key={`${file.name}-${file.lastModified}-${index}`}
                className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-primary/20 bg-primary/5 px-2 py-1 text-[11px] text-foreground"
              >
                <Paperclip className="h-3 w-3 shrink-0 text-primary" />
                <span className="max-w-48 truncate">{file.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachments((current) => current.filter((_, i) => i !== index))}
                  aria-label={`Remove ${file.name}`}
                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="prompt-bar-glow rounded-[24px] p-[2px]">
        <PromptInput
          onSubmit={() => submit()}
          className={`rounded-[22px] border bg-background shadow-sm transition-colors ${busy ? "agent-breathe" : ""} ${
            detectedUrls.length > 0 ? "border-success" : "border-input"
          }`}
        >
          <div className="relative">
            <UrlHighlightOverlay value={input} />
            <PromptInputTextarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Black Whole to build or change anything…"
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
                        ? "Plan mode: research and return recommendations without changing files"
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
                onFiles={(files) => setAttachments((current) => [...current, ...files].slice(0, 8))}
              />
            </PromptInputTools>
            <PromptInputSubmit status={status} onStop={stop} disabled={!busy && !input.trim()} />
          </PromptInputFooter>
        </PromptInput>
        </div>

        {modelId.startsWith("ultra") && (
          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            Ultra uses noticeably more credits per build · {premiumStatus?.ultraBalance ?? 0} Ultra
            run
            {(premiumStatus?.ultraBalance ?? 0) === 1 ? "" : "s"} left
          </p>
        )}
      </div>

      <PremiumModal
        open={premiumReason !== null}
        reason={premiumReason ?? "plan"}
        onClose={() => setPremiumReason(null)}
      />
    </>
  );
}
