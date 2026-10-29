import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "@tanstack/react-router";
import { WEBSITE_TEMPLATES } from "@/lib/website-templates/catalog";
import type { UIMessage } from "ai";
import { useBackgroundChat } from "./use-background-chat";
import { Globe, Paperclip, X, Gamepad2, Orbit } from "lucide-react";
import { VoiceOrb } from "@/components/voice/VoiceOrb";
import { WorkingMark } from "@/components/agent/WorkingMark";
import { ThinkingIndicator } from "@/components/agent/ThinkingIndicator";
import { AgentBot, avatarForProject } from "@/components/agent/AgentBot";
import { ComposerPlusMenu, UrlHighlightOverlay, detectUrls } from "@/components/agent/ComposerPlus";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { BuildRunSummary } from "@/components/workspace/BuildRun";
import { LiveRun } from "@/components/agent/run/LiveRun";
import { MemoryUsed } from "@/components/agent/run/MemoryUsed";
import { PlanEvidence } from "@/components/agent/run/PlanEvidence";
import { IntentFrame } from "@/components/workspace/IntentFrame";
import { ThinkingStream } from "@/components/workspace/ThinkingStream";
import { restorePreviewHtml } from "@/lib/agent-feedback.functions";
import { trackBehavior } from "@/lib/checkpoints.functions";
import { ClarificationCard, clarificationFromParts } from "@/components/agent/ClarificationCard";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Button } from "@/components/ui/button";
import { CreditPill } from "@/components/agent/CreditPill";
import { collectActivity, type Activity } from "@/components/agent/activity";
import {
  CopyMessageButton,
  InlineDiffs,
  ImageArtifacts,
  LiveStatusLine,
  RunDuration,
  SettledStepsSummary,
  SkillsArmed,
  FloatingTasksCard,
  type AgentTask,
} from "@/components/workspace/AgentUx";
import {
  FollowUpChips,
  GhostSuggestion,
  useFollowUps,
} from "@/components/workspace/FollowUpSuggestions";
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
  isLatest,
  monochrome,
}: {
  message: UIMessage;
  isLatest?: boolean;
  monochrome?: boolean;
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
  const avatar = useMemo(() => avatarForProject(projectId), [projectId]);
  const text = parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("");

  if (message.role === "user") {
    // Game briefs are huge folded plans; the chat shows the short "Build this
    // game" line instead. The full text is still what the server receives.
    const displayPart = parts.find((p) => p.type === "data-display-text") as
      { type: "data-display-text"; data?: { text?: string } } | undefined;
    const shown = displayPart?.data?.text ?? text;
    return (
      <Message from="user">
        <MessageContent className="max-w-[85%] bg-primary text-primary-foreground">
          {shown}
        </MessageContent>
      </Message>
    );
  }

  const clarify = clarificationFromParts(parts);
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
      <div className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center">
        {monochrome ? <WorkingMark active={streaming} /> : (
          <AgentBot state={streaming ? "working" : "idle"} size={24} type={avatar.type} seed={avatar.seed} showLabel={false} />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        {/* What the agent understood, and its real reasoning stream — both
            honest, both streamed from the server, never fabricated. */}
        <IntentFrame parts={parts} />
        {/* What the agent already knew before this request — the durable
            memories recalled for this run (real saved facts from the server). */}
        <MemoryUsed parts={parts} />
        {/* Build-mode transparency: the plan it actually set out to follow.
            An approval-gated plan (Plan mode) keeps its own card below. */}
        <PlanEvidence parts={parts} streaming={streaming} />
        {/* The skillbook: the professional methods this run armed, streamed
            from the server as each one is picked up. */}
        <SkillsArmed parts={parts} streaming={streaming} />
        <ThinkingStream
          parts={parts}
          streaming={streaming}
          hasActions={liveActivity.steps.length > 0}
        />
        {/* Once settled, the run's steps pull up into one collapsible row
            at the top — and no suggestion banners or buttons are ever
            rendered under a response. */}
        {!streaming && !awaiting && <SettledStepsSummary parts={parts} />}
        {/* Inline file diffs, rendered from the real streamed parts. */}
        <InlineDiffs parts={parts} />
        {/* Real generated images, shown the moment they are ready. */}
        <ImageArtifacts parts={parts} />
        {/* The card-free flow: a breathing glowing live stream while the agent
            works, and ONE full summary message when it finishes. */}
        <AnimatePresence mode="wait" initial={false}>
        {streaming ? (
          <motion.div
            key="live"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -5 }}
            transition={{ type: "spring", stiffness: 300, damping: 32, mass: 0.7 }}
          >
            {/* ONE live surface per running message: the LiveRun step
                rows + thought accordion. The stacked LiveRunCards block
                used to render the same run a second time below it; it is
                gone on purpose — LiveRun now also covers the background
                run's data-timeline lines (timelineFallback) so no step
                visibility is lost. */}
            <LiveRun parts={parts} streaming={streaming} startedAt={startedAt} timelineFallback />
          </motion.div>
        ) : awaiting ? (
          <motion.div
            key="awaiting"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="whitespace-pre-wrap text-[13.5px] leading-6 text-[color:var(--run-ink,#0A0A0A)]"
          >
            {plainText}
          </motion.div>
        ) : (
          <motion.div
            key="settled"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 30, mass: 0.7 }}
          >
            <BuildRunSummary parts={parts} />
            <div className="flex items-center gap-1.5 pt-0.5">
              <CopyMessageButton text={plainText} />
              <RunDuration startedAt={startedAt} />
            </div>
          </motion.div>
        )}
        </AnimatePresence>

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
  isGame,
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
  isGame?: boolean;
}) {
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const navigate = useNavigate();
  const heroAvatar = useMemo(() => avatarForProject(projectId), [projectId]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const seededRef = useRef(false);
  const resumedRef = useRef(false);
  const [runStart, setRunStart] = useState<number | undefined>(undefined);
  const { mode: buildMode, setMode: setBuildMode, reasoning } = useBuildPreferences();

  /* Voice agent (orb): opened from the composer button, or carried over
     from the dashboard/another workspace when a voice command lands here.
     A stashed "bw.orb.prompt" is a voice edit for THIS project — it is
     auto-sent through the normal sendMessage pipeline (same credits and
     checks as typing) as soon as history is loaded and no run is busy. */
  const [orbOpen, setOrbOpen] = useState(false);
  const [pendingOrbPrompt, setPendingOrbPrompt] = useState<string | null>(null);
  const orbPromptSentRef = useRef<string | null>(null);
  useEffect(() => {
    try {
      if (sessionStorage.getItem("bw.orb.open") === "1") {
        sessionStorage.removeItem("bw.orb.open");
        setOrbOpen(true);
      }
      const stashed = sessionStorage.getItem("bw.orb.prompt");
      if (stashed) {
        sessionStorage.removeItem("bw.orb.prompt");
        setPendingOrbPrompt(stashed);
      }
    } catch {
      /* storage unavailable */
    }
  }, [projectId]);
  const modeRef = useRef(buildMode);
  modeRef.current = buildMode;
  const lastSiteRef = useRef<string>("");

  // Background-first chat: the agent runs server-side even if the tab closes.
  // getBody mirrors the old DefaultChatTransport payload for /api/build-chat.
  const getBody = useCallback(
    (msgs: UIMessage[]) => ({
      messages: msgs,
      projectId,
      mode: modeRef.current,
      reasoning,
      isGame: isGame ? true : undefined,
    }),
    [projectId, reasoning, isGame],
  );

  const {
    messages,
    sendMessage,
    regenerate,
    status,
    setMessages,
    stop,
    error,
    historyLoaded,
    activeRun,
    busy,
    queuedPrompt,
    clearQueuedPrompt,
  } = useBackgroundChat({ projectId, getBody });

  // The agent's REAL task list: the latest data-tasks part across all
  // assistant messages (live synthetic message during a background run,
  // persisted messages after it). Drives the floating card above the bar.
  const latestTasks = useMemo<AgentTask[]>(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role !== "assistant") continue;
      const part = (m.parts ?? []).find(
        (p) => p?.type === "data-tasks" && Array.isArray((p as AnyPart).data?.tasks),
      ) as AnyPart | undefined;
      if (part?.data?.tasks?.length) return part.data.tasks as AgentTask[];
    }
    return [];
  }, [messages]);
  const hasOpenTasks = latestTasks.some((t) => t.status === "pending" || t.status === "running");
  // Show while the run works, or while something is still open; hide once
  // everything is genuinely closed and the run has settled.
  const showTasks = latestTasks.length > 0 && (busy || hasOpenTasks);
  // Base44-style contextual follow-up suggestions: derived from the agent's
  // real last message, offered as chips + a Tab-to-accept ghost when idle.
  const followUps = useFollowUps({
    messages,
    tasks: latestTasks,
    busy,
    projectFresh: messages.length === 0,
  });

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

  // Voice edit handed over for this project: send it once, through the same
  // pipeline as a typed message, as soon as the chat is ready and idle.
  useEffect(() => {
    if (!pendingOrbPrompt || !historyLoaded || busy) return;
    const key = `${projectId}:${pendingOrbPrompt}`;
    if (orbPromptSentRef.current === key) return;
    orbPromptSentRef.current = key;
    setPendingOrbPrompt(null);
    setRunStart(Date.now());
    void sendMessage({ text: pendingOrbPrompt });
  }, [pendingOrbPrompt, historyLoaded, busy, projectId, sendMessage]);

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
      void sendMessage({
        text: initialPrompt,
        displayText: isGame ? "Build this game" : undefined,
      });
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

  // Template usage — record ONE real "template_use" event when a fresh
  // template workspace opens (no history yet). The gallery reads these back
  // as its "Used N times" counts, so the numbers are genuine starts, never
  // fabricated. Revisits with history do not recount.
  const trackBehaviorFn = useServerFn(trackBehavior);
  const templateRecordedRef = useRef(false);
  useEffect(() => {
    if (!templateId || !historyLoaded || templateRecordedRef.current) return;
    if (messages.length > 0) return;
    templateRecordedRef.current = true;
    void trackBehaviorFn({
      data: { eventType: "template_use", eventTarget: templateId, projectId },
    }).catch(() => {});
  }, [templateId, historyLoaded, messages.length, projectId, trackBehaviorFn]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // Only follow the stream when the reader is already at the bottom, so a
    // manual scroll up is never yanked back down.
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    if (!nearBottom) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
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
    if (!text) return;
    // While a run is busy, sendMessage queues this prompt (one slot) and
    // it goes out when the current run finishes — the composer no longer
    // silently drops what the user typed mid-run.
    if (!busy) setRunStart(Date.now());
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
  }, [input, attachments, busy, sendMessage]);

  /** Parts for the live status line pinned above the composer. */
  const liveParts = useMemo(() => {
    const last = messages[messages.length - 1];
    return last?.role === "assistant" ? ((last.parts ?? []) as AnyPart[]) : [];
  }, [messages]);

  return (
    <>
      <div className={`${isGame ? "contents" : "normal-agent-pane flex min-h-0 flex-1 flex-col"}`}>
      <div
        ref={scrollRef}
        className="workspace-scroll flex-1 space-y-6 overflow-y-auto bg-workspace-rail px-4 py-5 text-foreground"
      >
        {isGame && (
          <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-zinc-200">
            <Gamepad2 className="h-4 w-4 shrink-0 text-zinc-300" />
            <div className="min-w-0">
              <span className="font-semibold text-white">Game Builder Agent</span>
              <span className="text-zinc-300">
                {" "}
                — Specialized in Canvas 2D, physics, mobile controls, and procedural audio.
              </span>
            </div>
          </div>
        )}

        {historyLoaded && messages.length === 0 && (
          <div className="mx-auto mt-10 max-w-md text-center">
            {isGame ? (
              <>
                <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-zinc-200">
                  <Gamepad2 className="h-8 w-8" />
                </div>
                <h3 className="font-display text-base font-semibold text-white">
                  Game Builder Agent
                </h3>
                <p className="mt-2 text-sm text-zinc-400">
                  I'm your game development specialist. I build responsive, 60fps browser games with
                  custom controls, procedural audio, particle effects, and difficulty progression.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-1.5 text-xs">
                  {[
                    "Add levels & progression",
                    "Tune difficulty & physics",
                    "Add particles & screen shake",
                    "Add procedural WebAudio sound",
                    "Fix mobile touch controls",
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setInput(chip)}
                      className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-zinc-200 transition hover:bg-white/10"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <AgentBot
                  state={busy ? "working" : "idle"}
                  size={96}
                  type={heroAvatar.type}
                  seed={heroAvatar.seed}
                />
                {templateId ? (
                  <>
                    <h3 className="mt-4 font-display text-base font-semibold">
                      {WEBSITE_TEMPLATES.find((x) => x.id === templateId)?.name ?? "Template"} is
                      loaded
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      I’ve set up the “
                      {WEBSITE_TEMPLATES.find((x) => x.id === templateId)?.name ?? "template"}”
                      template as your starting point. Tell me what you’d like to change — colors,
                      sections, content, layout — or just say “build it” and I’ll create the full
                      site.
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="mt-4 font-display text-base font-semibold">
                      Your workspace is ready
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Ask it to build or change your site, research something live, or paste a
                      website URL — it will open the page, screenshot it, read your files and write
                      real code.
                    </p>
                  </>
                )}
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
            monochrome={!isGame}
            onUndo={undoFor(m.id)}
            // Only the latest run gets a "Worked for …" duration — older
            // messages keep no stale timer.
            startedAt={m.id === messages[messages.length - 1]?.id ? runStart : undefined}
            isLatest={m.id === messages[messages.length - 1]?.id}
            onStop={busy ? stop : undefined}
          />
        ))}

        {busy &&
          !messages.some(
            (m) => m.role === "assistant" && m.id === messages[messages.length - 1]?.id,
          ) && (
            <div className="flex items-center gap-2.5 py-1 pl-8">
              <ThinkingIndicator />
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
        {/* One-slot queued prompt: sent while a run was busy, it goes out
            when that run finishes (or on "Send now" once idle). */}
        {queuedPrompt && (
          <div className="mb-2 flex items-center gap-2 rounded-md border border-border bg-muted/50 px-2.5 py-1.5">
            <span className="rounded bg-background px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-muted-foreground">
              QUEUED
            </span>
            <span className="min-w-0 flex-1 truncate text-[12px] text-muted-foreground">
              {busy
                ? "Will send when this run finishes — "
                : "Ready to send — "}
              {queuedPrompt}
            </span>
            {!busy && (
              <button
                type="button"
                onClick={() => {
                  setRunStart(Date.now());
                  void sendMessage({ text: queuedPrompt });
                  clearQueuedPrompt();
                }}
                className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium text-foreground hover:bg-background"
              >
                Send now
              </button>
            )}
            <button
              type="button"
              onClick={clearQueuedPrompt}
              aria-label="Discard queued prompt"
              className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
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
        {showTasks && (
          <div className="mb-2">
            <FloatingTasksCard tasks={latestTasks} busy={busy} projectId={projectId} />
          </div>
        )}
        {followUps.length > 0 && !busy && (
          <FollowUpChips
            items={followUps}
            onPick={(t) => {
              setInput(t);
              inputRef.current?.focus();
            }}
          />
        )}
        <div className="prompt-bar-glow rounded-[24px] p-[2px]">
          <PromptInput
            onSubmit={() => submit()}
            className={`rounded-[22px] border bg-background shadow-sm transition-colors ${busy ? "agent-breathe" : ""} ${
              detectedUrls.length > 0 ? "border-success" : "border-input"
            }`}
          >
            <div className="relative">
              <GhostSuggestion
                text={followUps[0] ?? ""}
                active={!busy && messages.length > 0}
                input={input}
                onAccept={() => {
                  setInput(followUps[0] ?? "");
                }}
              />
              <UrlHighlightOverlay value={input} />
              <PromptInputTextarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Tab" &&
                    !e.shiftKey &&
                    !busy &&
                    !input.trim() &&
                    followUps[0]
                  ) {
                    e.preventDefault();
                    setInput(followUps[0]);
                  }
                }}
                placeholder={busy ? "Anything else while you wait?" : "Ask Black Whole to build or change anything…"}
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
                <CreditPill />
                <ComposerPlusMenu
                  onPrompt={(t) => {
                    setInput(t);
                    inputRef.current?.focus();
                  }}
                  onFiles={(files) =>
                    setAttachments((current) => [...current, ...files].slice(0, 8))
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setOrbOpen(true)}
                  aria-label="Talk with the voice agent"
                  title="Talk with the voice agent"
                  className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                >
                  <Orbit className="h-4 w-4" />
                </Button>
              </PromptInputTools>
              <PromptInputSubmit status={status} onStop={stop} disabled={!busy && !input.trim()} />
            </PromptInputFooter>
          </PromptInput>
        </div>

      </div>
      </div>
      <VoiceOrb
        open={orbOpen}
        onClose={() => setOrbOpen(false)}
        projectId={projectId}
        contextLabel="Voice agent · this project"
        busy={busy}
        runError={error ? error.message || String(error) : null}
        steps={latestTasks.map((t) => ({
          label: t.title,
          state:
            t.status === "done"
              ? ("done" as const)
              : t.status === "running"
                ? ("active" as const)
                : ("pending" as const),
        }))}
        onAction={(action) => {
          // Voice commands execute through the normal agent pipeline —
          // edits to this project go straight in as a chat message; edits
          // to another project and new builds hand over via the same
          // session flags the dashboard uses. Nothing bypasses credits.
          if (action.type === "edit" && action.projectId === projectId) {
            setRunStart(Date.now());
            void sendMessage({ text: action.prompt });
          } else if (action.type === "edit") {
            try {
              sessionStorage.setItem("bw.orb.open", "1");
              sessionStorage.setItem("bw.orb.prompt", action.prompt);
            } catch {
              /* storage blocked */
            }
            navigate({
              to: "/workspace/$projectId",
              params: { projectId: action.projectId },
            });
          } else if (action.type === "build") {
            try {
              sessionStorage.setItem("bw.orb.open", "1");
              sessionStorage.setItem("bw.orb.build", action.prompt);
            } catch {
              /* storage blocked */
            }
            navigate({ to: "/dashboard" });
          } else if (action.projectId !== projectId) {
            try {
              sessionStorage.setItem("bw.orb.open", "1");
            } catch {
              /* storage blocked */
            }
            navigate({
              to: "/workspace/$projectId",
              params: { projectId: action.projectId },
            });
          }
        }}
      />
    </>
  );
}
