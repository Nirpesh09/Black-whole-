import type { MissionRunOutcome } from "@/lib/mission-run-state";
import { useProjectDraft } from "./use-project-draft";
import { RunSummaryCard } from "./RunSummaryCard";
import { summaryFromParts } from "@/lib/agent-run-summary";
import { WorkspaceActions } from "./WorkspaceActions";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./normal-agent-motion.css";
import { activeNormalTool, missionWaitLabel, type NormalToolAction } from "./studio-motion";
import { StudioSignal } from "./StudioSignal";
import { NormalRunTimeline } from "./NormalRunTimeline";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useNavigate } from "@tanstack/react-router";
import { WEBSITE_TEMPLATES } from "@/lib/website-templates/catalog";
import type { UIMessage } from "ai";
import { BG_MSG_ID, useBackgroundChat } from "./use-background-chat";
import { canRevealNormalPreview } from "@/lib/normal-preview-state";
import { ChevronDown, ChevronUp, Globe, Paperclip, X, Gamepad2 } from "lucide-react";
import { BotAvatar, BOT_AVATAR_TYPES } from "@/components/brand/BotAvatar";
import { ThinkingIndicator } from "@/components/agent/ThinkingIndicator";
import { AgentBot, avatarForProject } from "@/components/agent/AgentBot";
import { ComposerPlusMenu, UrlHighlightOverlay, detectUrls } from "@/components/agent/ComposerPlus";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { BuildRunIntro, BuildRunSummary } from "@/components/workspace/BuildRun";
import { AgentMarkdown } from "@/components/workspace/AgentMarkdown";
import { MessageActions } from "@/components/workspace/MessageActions";
import { PreviewErrorCard } from "@/components/workspace/PreviewErrorCard";
import { listAgentRatings } from "@/lib/agent-feedback.functions";
import { runDurationMs } from "@/lib/agent-answer";
import { previewFixPrompt, type PreviewError } from "@/lib/preview-error-bridge";
import { useQuery } from "@tanstack/react-query";
import { LiveRun } from "@/components/agent/run/LiveRun";
import { IntentFrame } from "@/components/workspace/IntentFrame";
import { ThinkingStream } from "@/components/workspace/ThinkingStream";
import { restorePreviewHtml } from "@/lib/agent-feedback.functions";
import { trackBehavior } from "@/lib/checkpoints.functions";
import { ClarificationCard, clarificationFromParts } from "@/components/agent/ClarificationCard";
import { Message, MessageContent } from "@/components/ai-elements/message";
import { UserMessageHeader, UserMessageMeta } from "@/components/identity/user-identity";
import { RectanglePromptBar } from "@/components/ui/RectanglePromptBar";
import { useIdentity } from "@/components/identity/user-identity";
import type { OwnModelSelection } from "@/lib/own-model";
import { useFableAccess } from "@/components/agent/FablePicker";
import { FableModelBar, useFableSelection } from "@/components/agent/FableModelBar";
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
  normalMotion,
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
  rating,
}: {
  normalMotion: boolean;
  message: UIMessage;
  isLatest?: boolean;
  monochrome?: boolean;
  rating?: 1 | -1;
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
  const botAvatarType = BOT_AVATAR_TYPES[Math.floor(avatar.seed * BOT_AVATAR_TYPES.length) % BOT_AVATAR_TYPES.length];
  const text = parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("");

  // The live run card starts open while the agent works and folds to its
  // summary row when the run settles — unless the user toggled it
  // themselves, in which case their choice wins for this message.
  const [cardOpen, setCardOpen] = useState(true);
  const [userToggledCard, setUserToggledCard] = useState(false);
  useEffect(() => {
    if (!userToggledCard) setCardOpen(streaming);
  }, [streaming, userToggledCard]);

  if (message.role === "user") {
    // Game briefs are huge folded plans; the chat shows the short "Build this
    // game" line instead. The full text is still what the server receives.
    const displayPart = parts.find((p) => p.type === "data-display-text") as
      { type: "data-display-text"; data?: { text?: string } } | undefined;
    const shown = displayPart?.data?.text ?? text;
    // What the user attached travels with their message, so show it there.
    const attached = parts.filter(
      (p) => p.type === "file" && typeof p.url === "string",
    ) as { url: string; mediaType?: string; filename?: string }[];
    return (
      <Message from="user">
        {/* Who is talking: their provider profile and name, then the message,
            then their current plan. */}
        <UserMessageHeader />
        {attached.length > 0 && (
          <div className="flex max-w-[85%] flex-wrap justify-end gap-1.5">
            {attached.map((f, i) =>
              f.mediaType?.startsWith("image/") ? (
                <img
                  key={`${f.url.slice(0, 40)}-${i}`}
                  src={f.url}
                  alt={f.filename ?? "Attached image"}
                  loading="lazy"
                  className="h-20 w-20 rounded-xl border border-border object-cover"
                />
              ) : (
                <span
                  key={`${f.filename}-${i}`}
                  className="inline-flex max-w-48 items-center gap-1.5 rounded-xl border border-border bg-background px-2.5 py-1.5 text-[11.5px] text-foreground"
                >
                  <Paperclip className="h-3 w-3 shrink-0 text-muted-foreground" />
                  <span className="truncate">{f.filename ?? "Attachment"}</span>
                </span>
              ),
            )}
          </div>
        )}
        {shown.trim() && (
          <MessageContent className="max-w-[85%] bg-primary text-primary-foreground">
            {shown}
          </MessageContent>
        )}
        <UserMessageMeta />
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
  // Owner-only own-model answer: a small monochrome label above the text.
  // Only the owner can ever produce such a message (server-gated), so the
  // label is owner-only visible by construction.
  const runSummary = summaryFromParts(parts);
  const ownModelPart = parts.find((p) => p.type === "data-own-model") as
    | { data?: { label?: string } }
    | undefined;
  const ownModelLabel =
    typeof ownModelPart?.data?.label === "string" ? ownModelPart.data.label : null;

  return (
    <div className="flex gap-2.5">
      <div className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center">
        {normalMotion ? <span className="bw-message-signature"><StudioSignal /></span> :
          <BotAvatar type={botAvatarType} state={streaming ? "working" : "default"} size={24} />}
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        {/* What the agent understood, and its real reasoning stream — both
            honest, both streamed from the server, never fabricated. */}
        {normalMotion ? (
          <NormalRunTimeline parts={parts} activity={liveActivity} live={streaming} />
        ) : <>
        <IntentFrame parts={parts} />
        {/* The skillbook: the professional methods this run armed, streamed
            from the server as each one is picked up. */}
        <SkillsArmed parts={parts} streaming={streaming} />
        <ThinkingStream
          parts={parts}
          streaming={streaming}
          hasActions={liveActivity.steps.length > 0}
        />
        </>}
        {/* Once settled: what the agent said before it started, then the
            run's steps pulled up into one collapsible row — and no
            suggestion banners or buttons under a response. */}
        {!normalMotion && !streaming && !awaiting && <BuildRunIntro parts={parts} />}
        {!normalMotion && !streaming && !awaiting && <SettledStepsSummary parts={parts} />}
        {/* Inline file diffs, rendered from the real streamed parts. */}
        <InlineDiffs parts={parts} />
        {normalMotion && !streaming && runSummary && (
          <details className="rounded-xl border border-border p-3">
            <summary className="cursor-pointer text-sm font-medium">Verification report</summary>
            <div className="mt-3"><RunSummaryCard summary={runSummary} /></div>
          </details>
        )}
        {/* Real generated images, shown the moment they are ready. */}
        <ImageArtifacts parts={parts} />
        {/* The card-free flow: a breathing glowing live stream while the agent
            works, and ONE full summary message when it finishes. */}
        <AnimatePresence mode="wait" initial={false}>
        {streaming && normalMotion ? null : streaming ? (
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
            {/* Expand/collapse the live run card. The status line inside
                LiveRun stays visible when collapsed, so the run is never
                hidden entirely — only the thought + step rail folds away. */}
            <button
              type="button"
              aria-expanded={cardOpen}
              aria-label={cardOpen ? "Collapse agent work" : "Expand agent work"}
              onClick={() => {
                setUserToggledCard(true);
                setCardOpen((v) => !v);
              }}
              className="mb-1 flex w-full items-center gap-2 border border-border bg-background px-2.5 py-1.5 text-left text-[12.5px] font-semibold text-foreground transition-colors hover:bg-muted"
            >
              {cardOpen ? (
                <ChevronUp className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{cardOpen ? "Hide agent work" : "Show agent work"}</span>
              <span className="agent-live-chip" data-live="false">
                {liveActivity.steps.length} step{liveActivity.steps.length === 1 ? "" : "s"}
              </span>
            </button>
            <LiveRun parts={parts} streaming={streaming} startedAt={startedAt} timelineFallback reasoningShownElsewhere avatarType={botAvatarType} collapsed={!cardOpen} />
          </motion.div>
        ) : awaiting ? (
          <motion.div
            key="awaiting"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
          >
            <AgentMarkdown text={plainText} />
          </motion.div>
        ) : (
          <motion.div
            key="settled"
            initial={normalMotion && !isLatest ? false : { opacity: 0, y: normalMotion ? 4 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={normalMotion ? { duration: 0.2, ease: "easeOut" } : { type: "spring", stiffness: 320, damping: 30, mass: 0.7 }}
          >
            {ownModelLabel && (
              <div className="text-[11px] font-medium tracking-wide text-muted-foreground">
                {ownModelLabel}
              </div>
            )}
            <BuildRunSummary parts={parts} />
            {message.id.startsWith("__bg") ? (
              <div className="flex items-center gap-1.5 pt-0.5">
                <CopyMessageButton text={plainText} />
                <RunDuration startedAt={startedAt} />
              </div>
            ) : (
              <MessageActions
                projectId={projectId}
                messageId={message.id}
                text={plainText}
                rating={rating}
                durationMs={runDurationMs(parts)}
                onUndo={onUndo}
              />
            )}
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
  onStepChange,
  onToolActionChange,
  onOutcomeChange,
  onVerifiedEdit,
  onActivityChange,
  isGame,
  isOs,
  previewErrors,
  onDismissPreviewErrors,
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
  onStepChange?: (step: string | undefined) => void;
  onToolActionChange?: (action: NormalToolAction | undefined) => void;
  onOutcomeChange?: (outcome: MissionRunOutcome | null) => void;
  onVerifiedEdit?: () => void;
  onActivityChange?: (activity: Activity, parts: AnyPart[]) => void;
  isGame?: boolean;
  /** OS project: the run carries buildKind "os" so build-chat loads the OS spec. */
  isOs?: boolean;
  /** Errors the live preview reported since it last loaded. */
  previewErrors?: PreviewError[];
  onDismissPreviewErrors?: () => void;
}) {
  const [input, setInput] = useProjectDraft(projectId);
  const [attachments, setAttachments] = useState<File[]>([]);
  // Owner-only model picker: the selector renders only for the owner
  // (identity.tier === "owner" — the same tier that drives the verified
  // owner tick). Everyone else sees the bar exactly as before, and the
  // model field below is only ever sent for the owner.
  const identity = useIdentity();
  const isOwner = identity.tier === "owner";
  const [ownModel, setOwnModel] = useState<OwnModelSelection>("auto");
  // Ultra-only Fable: the section selector (workspace header) renders
  // only for Ultra users (Premium plan, plus the owner) and only while
  // the Coarena key is configured. Everyone else sees the workspace
  // exactly as before, and the model field below is only ever sent for
  // a shown pick. The pick persists per workspace (localStorage), so
  // switching projects no longer resets it to Auto.
  const fableAccess = useFableAccess();
  const [fableModel, setFableModel] = useFableSelection("code");
  const navigate = useNavigate();
  const heroAvatar = useMemo(() => avatarForProject(projectId), [projectId]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [followingLive, setFollowingLive] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const seededRef = useRef(false);
  const resumedRef = useRef(false);
  const [runStart, setRunStart] = useState<number | undefined>(undefined);
  const {
    mode: buildMode,
    setMode: setBuildMode,
    reasoning,
    setReasoning,
  } = useBuildPreferences();

  const [agentTeam, setAgentTeam] = useState(false);
  const modeRef = useRef(buildMode);
  modeRef.current = buildMode;
  const lastSiteRef = useRef<string>("");

  // Background-first chat: the agent runs server-side even if the tab closes.
  // getBody mirrors the old DefaultChatTransport payload for /api/build-chat.
  // The preview's current errors ride along with every message, so the
  // agent sees what the user sees (as untrusted page data, server-side).
  const previewErrorsRef = useRef<PreviewError[]>([]);
  previewErrorsRef.current = previewErrors ?? [];
  const getBody = useCallback(
    (msgs: UIMessage[]) => ({
      messages: msgs,
      previewErrors: previewErrorsRef.current.length ? previewErrorsRef.current.slice(0, 12) : undefined,
      projectId,
      mode: modeRef.current,
      reasoning,
      agentTeam: !isGame && !isOs && modeRef.current === "build" && agentTeam && ownModel === "auto",
      normalBuilder: !isGame && !isOs && modeRef.current === "build",
      normalWorkspace: !isGame && !isOs,
      isGame: isGame ? true : undefined,
      // OS project: the server loads the OS Builder spec for this run.
      buildKind: isOs ? "os" : undefined,
      // Owner-only: when the owner picked one of his own models, the
      // server answers with that model directly (build-chat short-circuit).
      // Ultra-only Fable: when an Ultra user picked a Fable model, the
      // server routes that run through Coarena with that model. The owner
      // pick wins when both are set. "auto" sends nothing — today's
      // behaviour, backend auto-selects. A disabled pick (cap reached /
      // daily allowance used up) also sends nothing, so the run goes on
      // Auto exactly as the note next to the selector says. Game projects
      // never send a Fable model: the NVIDIA game brain serves them, and
      // the section control does not render there.
      model:
        isOwner && ownModel !== "auto"
          ? ownModel
          : !isGame && fableAccess.show && !fableAccess.disabled && fableModel !== "auto"
            ? fableModel
            : undefined,
    }),
    [projectId, reasoning, isGame, isOs, isOwner, ownModel, agentTeam, fableAccess.show, fableAccess.disabled, fableModel],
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
    loadingReply,
    outcome,
    executionLog,
    connectionIssue,
    busy,
    queuedPrompt,
    clearQueuedPrompt,
  } = useBackgroundChat({ projectId, getBody, showMissionControl: !isGame && !isOs });
  const normalWait = missionWaitLabel(
    loadingReply ? "Loading reply" : status === "submitted" ? "Sending request…" :
      connectionIssue && activeRun ? "Reconnecting" : activeRun?.currentStep,
  );
  const toolAction = useMemo(
    () => !isGame && !isOs && busy && !normalWait ? activeNormalTool(executionLog) : undefined,
    [busy, executionLog, isGame, isOs, normalWait],
  );
  const watchedRunId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (isGame || isOs || !activeRun || watchedRunId.current === activeRun.runId) return;
    watchedRunId.current = activeRun.runId;
    if (Number.isFinite(activeRun.startedAt) && activeRun.startedAt > 0) setRunStart(activeRun.startedAt);
  }, [activeRun, isGame, isOs]);

  // Saved thumbs for this project, so ratings stay lit after a reload.
  const listRatings = useServerFn(listAgentRatings);
  const ratingsQuery = useQuery({
    queryKey: ["agent-ratings", projectId],
    queryFn: () => listRatings({ data: { projectId } }),
    enabled: historyLoaded && !isGame,
    staleTime: 60_000,
  });
  const ratings = ratingsQuery.data?.ratings ?? {};

  // One place every attachment path goes through (picker, paste, drop):
  // size-capped so a huge file can never stall the send.
  const addAttachments = useCallback((incoming: File[]) => {
    const MAX_IMAGE = 10 * 1024 * 1024;
    const MAX_OTHER = 2 * 1024 * 1024;
    const ok: File[] = [];
    const skipped: string[] = [];
    for (const f of incoming) {
      const limit = f.type.startsWith("image/") ? MAX_IMAGE : MAX_OTHER;
      if (f.size > limit) skipped.push(f.name || "file");
      else ok.push(f);
    }
    if (skipped.length) {
      toast.error(
        `${skipped.length === 1 ? skipped[0] : `${skipped.length} files`} too large — images up to 10 MB, other files up to 2 MB.`,
      );
    }
    if (ok.length) setAttachments((current) => [...current, ...ok].slice(0, 8));
  }, []);
  const [dragging, setDragging] = useState(false);

  // Paste a screenshot or file straight into the prompt box.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (!files.length) return;
      e.preventDefault();
      addAttachments(files);
    };
    el.addEventListener("paste", onPaste);
    return () => el.removeEventListener("paste", onPaste);
  }, [addAttachments, historyLoaded]);

  // The agent's REAL task list: the latest data-tasks part across all
  // assistant messages (live synthetic message during a background run,
  // persisted messages after it). Drives the floating card above the bar.
  const latestTasks = useMemo<AgentTask[]>(() => {
    if (!isGame && !isOs) {
      const latest = messages[messages.length - 1];
      if (latest?.role !== "assistant") return [];
      const snapshot = [...(latest.parts ?? [])].reverse().find(
        (p) => p.type === "data-tasks" && Array.isArray((p as AnyPart).data?.tasks),
      ) as AnyPart | undefined;
      return snapshot?.data.tasks ?? [];
    }
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role !== "assistant") continue;
      const part = (m.parts ?? []).find(
        (p) => p?.type === "data-tasks" && Array.isArray((p as AnyPart).data?.tasks),
      ) as AnyPart | undefined;
      if (part?.data?.tasks?.length) return part.data.tasks as AgentTask[];
    }
    return [];
  }, [messages, isGame, isOs]);
  const hasOpenTasks = latestTasks.some((t) => t.status === "pending" || t.status === "running");
  // Show while the run works, or while something is still open; hide once
  // everything is genuinely closed and the run has settled.
  const showTasks = latestTasks.length > 0 && (busy || hasOpenTasks);
  // Base44-style contextual follow-up suggestions: derived from the agent's
  // real last message, offered as chips + a Tab-to-accept ghost when idle.
  // Real run signals, so the chips describe what THIS run actually produced
  // instead of offering the same three generic moves every time.
  const runSignals = useMemo(() => {
    let files = 0;
    let error = false;
    for (const m of messages) {
      const parts = (m.parts ?? []) as unknown as { type?: string }[];
      for (const p of parts) {
        if (p.type === "data-file-edit" || p.type === "data-diff") files += 1;
        if (p.type === "data-run-error") error = true;
      }
    }
    return { files, error };
  }, [messages]);

  const followUps = useFollowUps({
    messages,
    tasks: latestTasks,
    busy,
    projectFresh: messages.length === 0,
    filesWritten: runSignals.files,
    hadError: runSignals.error,
  });

  const activityChangeRef = useRef(onActivityChange);
  activityChangeRef.current = onActivityChange;
  const verifiedEditRef = useRef(onVerifiedEdit);
  verifiedEditRef.current = onVerifiedEdit;
  const lastEditRef = useRef("");

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => {
    onStepChange?.(normalWait ?? activeRun?.currentStep);
  }, [activeRun?.currentStep, normalWait, onStepChange]);
  useEffect(() => {
    onToolActionChange?.(toolAction);
  }, [onToolActionChange, toolAction]);

  useEffect(() => {
    onOutcomeChange?.(outcome);
  }, [outcome, onOutcomeChange]);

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

  // A brand-new project runs its brief automatically. This has to be
  // self-healing: a discarded first mount can leave the brief posted but never
  // actually sent, which looked like "the agent ignored my first prompt".
  useEffect(() => {
    if (!historyLoaded || !initialPrompt || busy || connectionIssue) return;
    if (messages.some((message) => message.role === "assistant")) return;

    const last = messages[messages.length - 1];
    const brief = initialPrompt.trim();

    if (messages.length === 0 && !seededRef.current) {
      seededRef.current = true;
      resumedRef.current = true;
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
  }, [historyLoaded, initialPrompt, busy, messages.length, connectionIssue]);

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
    if (isGame || isOs ? !nearBottom : !followingLive) return;
    const followLive = !isGame && !isOs;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: followLive || reduced ? "instant" : "smooth" });
  }, [messages, status, busy, isGame, isOs, followingLive, executionLog]);

  // Keep the separate Activity view in sync with the same streamed parts as chat.
  useEffect(() => {
    if (!isGame && !isOs && messages[messages.length - 1]?.role !== "assistant") {
      activityChangeRef.current?.(collectActivity([], busy), []);
      return;
    }
    const latest = [...messages].reverse().find((m) => m.role === "assistant");
    if (latest) {
      const parts = (latest.parts ?? []) as AnyPart[];
      activityChangeRef.current?.(collectActivity(parts, busy), parts);
    }
  }, [messages, busy, isGame, isOs]);

  // Push every real build into the live preview panel.
  useEffect(() => {
    if (busy || !historyLoaded || !runStart) return;
    const latest = messages[messages.length - 1];
    if (latest?.role === "assistant") {
      const parts = (latest.parts ?? []) as AnyPart[];
      if (!isGame && !isOs && !canRevealNormalPreview(outcome, summaryFromParts(parts)?.checksOk)) return;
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
  }, [messages, onSite, busy, historyLoaded, runStart, outcome, isGame, isOs]);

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

  const progressParts = useMemo(() =>
    (messages.find(message => message.id === BG_MSG_ID)?.parts ?? []) as AnyPart[], [messages]);
  const runActivity = useMemo(() => collectActivity(progressParts, busy), [progressParts, busy]);
  const normal = !isGame && !isOs;

  return (
    <>
      <MotionConfig reducedMotion={!isGame && !isOs ? "user" : undefined}>
      <div data-normal-motion={!isGame && !isOs ? "" : undefined} className={`${isGame ? "contents" : "normal-agent-pane flex min-h-0 flex-1 flex-col"}`}>
      {/* Section-level Fable control — always visible in the workspace
          header for Ultra/staff, never in the prompt bar. Game projects
          don't get it: the NVIDIA game brain serves them. Renders
          nothing for everyone else. */}
      {!isGame && (
        <FableModelBar
          label="Code"
          fableAccess={fableAccess}
          fableModel={fableModel}
          onFableModelChange={setFableModel}
        />
      )}
      {normal && !busy && connectionIssue && <div className="px-4 py-2 text-sm" role="status">
        Could not load the latest project state.
        <button type="button" className="ml-2 underline" onClick={() => window.location.reload()}>Reconnect</button>
      </div>}
      <div
        ref={scrollRef}
        onScroll={normal ? (event) => {
          const el = event.currentTarget;
          setFollowingLive(el.scrollHeight - el.scrollTop - el.clientHeight <= 72);
        } : undefined}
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
                {isOs ? <AgentBot
                  state={busy ? "working" : "idle"}
                  size={96}
                  type={heroAvatar.type}
                  seed={heroAvatar.seed}
                /> : <div className="mission-welcome-art" aria-hidden="true"><StudioSignal /></div>}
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
                      {isOs ? "What will you create?" : "What are we building?"}
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Describe your idea or the next improvement. Work with your agent to plan,
                      build, and verify it, with files and progress available as it works.
                    </p>
                    {!isOs && <div className="mission-starters">
                      {[
                        ["Plan a feature", "Help me plan a feature for this project: "],
                        ["Inspect this project", "Inspect this project and summarize how its main user flow works."],
                        ["Check the build", "Run the available build checks and report the results."],
                      ].map(([label, draft]) => <button type="button" key={label} onClick={() => {
                        setInput((previous) => previous.trim() ? previous + "\n\n" + draft : draft);
                        inputRef.current?.focus();
                      }}>{label}</button>)}
                    </div>}
                  </>
                )}
              </>
            )}
          </div>
        )}

        {messages.filter(m => !normal || m.id !== BG_MSG_ID).map((m) => (
          <Bubble
            key={m.id}
            normalMotion={!isGame && !isOs}
            message={m}
            streaming={!normal && busy && m.id === messages[messages.length - 1]?.id}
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
            rating={ratings[m.id]}
            // Only the latest run gets a "Worked for …" duration — older
            // messages keep no stale timer.
            startedAt={m.id === messages[messages.length - 1]?.id ? runStart : undefined}
            isLatest={m.id === messages[messages.length - 1]?.id}
            onStop={busy ? stop : undefined}
          />
        ))}

        {normal && (activeRun || normalWait || outcome || executionLog.length > 0) && (
          <NormalRunTimeline
            parts={progressParts}
            activity={runActivity}
            live={Boolean(activeRun)}
            startedAt={activeRun?.startedAt}
            log={status === "submitted" ? [] : executionLog}
            toolAction={toolAction}
            waiting={normalWait}
            outcome={busy || normalWait ? null : outcome}
          />
        )}
        {!normal && busy && messages.at(-1)?.role !== "assistant" && <ThinkingIndicator />}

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

      <div className="workspace-composer relative shrink-0 border-t border-border bg-card px-3 pb-3 pt-2 text-foreground">
        {normal && busy && !followingLive && <button type="button" className="bw-jump-live" onClick={() => {
          const el = scrollRef.current;
          el?.scrollTo({ top: el.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }}>↓ Jump to live</button>}
        {/* Status rail — fixed height, so the prompt bar never moves as the
            agent starts, stops, or suggests something. */}
        <div className="mb-1 flex h-7 min-w-0 items-center justify-between gap-2">
          {!normal && <LiveStatusLine parts={liveParts} busy={busy} />}
          {!isGame && !isOs && activeRun && <span className="shrink-0 text-xs text-muted-foreground"
            title={activeRun.serverWorker ? "This job continues after you close the workspace." : "This run uses the existing session transport."}>
            {activeRun.serverWorker ? "Server worker" : "Session run"}
          </span>}
          {!busy && followUps.length > 0 && (
            <div className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap text-right [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <FollowUpChips
                items={followUps}
                inline
                onPick={(t) => {
                  setInput(t);
                  inputRef.current?.focus();
                }}
              />
            </div>
          )}
        </div>
        {/* The task card floats above the composer instead of sitting in its
            flow — expanding it can no longer push the prompt bar around. */}
        {showTasks && !(normal && busy) && (
          <div className="pointer-events-none absolute inset-x-3 bottom-full z-20 mb-1 flex max-h-[45vh] flex-col overflow-y-auto">
            <div className="pointer-events-auto bg-card">
              <FloatingTasksCard tasks={latestTasks} busy={busy} projectId={projectId} />
            </div>
          </div>
        )}
        {/* One-slot queued prompt: sent while a run was busy, it goes out
            when that run finishes (or on "Send now" once idle). */}
        {!isGame && !busy && previewErrors && previewErrors.length > 0 && (
          <PreviewErrorCard
            errors={previewErrors}
            disabled={busy}
            onDismiss={() => onDismissPreviewErrors?.()}
            onFix={() => {
              setRunStart(Date.now());
              void sendMessage({
                text: previewFixPrompt(previewErrors),
                displayText: "Fix the errors in my preview",
              });
              onDismissPreviewErrors?.();
            }}
          />
        )}
        <div
          className="relative"
          onDragOver={(e) => {
            if (!Array.from(e.dataTransfer.types).includes("Files")) return;
            e.preventDefault();
            if (!dragging) setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return;
            e.preventDefault();
            setDragging(false);
            addAttachments(Array.from(e.dataTransfer.files));
          }}
        >
          {dragging && (
            <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center border-2 border-dashed border-foreground/40 bg-background/90 text-[12.5px] font-medium text-foreground">
              Drop files to attach
            </div>
          )}
        {!isGame && !isOs && <WorkspaceActions busy={busy} onDraft={(text) => setInput((current) => current.trim() ? `${current}\n\n${text}` : text)} onExport={() => {
          const transcript = messages.map((message) => {
            const text = (message.parts ?? []).filter((part) => part.type === "text").map((part) => (part as { text: string }).text).join("\n\n");
            return `## ${message.role === "user" ? "You" : "Black Whole"}\n\n${text}`;
          }).join("\n\n---\n\n");
          const url = URL.createObjectURL(new Blob([transcript], { type: "text/markdown;charset=utf-8" }));
          const anchor = document.createElement("a");
          anchor.href = url;
          anchor.download = `black-whole-${projectId}-conversation.md`;
          anchor.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }} />}
        <RectanglePromptBar
          value={input}
          onChange={setInput}
          onSubmit={() => submit()}
          busy={busy}
          sending={status === "submitted"}
          onStop={stop}
          placeholder="Ask Black Whole to build or change anything…"
          busyPlaceholder="Anything else while you wait?"
          externalTextareaRef={inputRef}
          mode={buildMode}
          onModeChange={setBuildMode}
          reasoning={reasoning}
          onReasoningChange={setReasoning}
          showModelPicker={isOwner}
          model={ownModel}
          onModelChange={setOwnModel}
          dropUp
          footerExtra={
            <>
              {!isGame && !isOs && buildMode === "build" && ownModel === "auto" && (
                <button
                  type="button"
                  aria-pressed={agentTeam}
                  title="Get parallel specialist reviews before the lead agent builds"
                  onClick={() => setAgentTeam((enabled) => !enabled)}
                  className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent aria-pressed:bg-primary/15 aria-pressed:text-primary"
                >
                  Agent Team
                </button>
              )}
              <CreditPill />
            </>
          }
          plusMenu={
            <ComposerPlusMenu
              onPrompt={(t) => {
                setInput(t);
                inputRef.current?.focus();
              }}
              onFiles={(files) => addAttachments(files)}
            />
          }
          urlHighlight={<UrlHighlightOverlay value={input} />}
          tabAcceptText={!busy && !input.trim() ? followUps[0] ?? null : null}
          onTabAccept={() => {
            if (followUps[0]) setInput(followUps[0]);
          }}
          headerContent={
            <>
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
            </>
          }
        />
        </div>

      </div>
      </div>
      </MotionConfig>
    </>
  );
}
