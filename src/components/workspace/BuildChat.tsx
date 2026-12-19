import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./studio-workspace.css";
import { useConnectionGate } from "./ConnectionGate";
import { useQuietEffects } from "@/components/global/useQuietEffects";
import { NormalRunTimeline, StartingRun } from "./NormalRunTimeline";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useNavigate } from "@tanstack/react-router";
import { WEBSITE_TEMPLATES } from "@/lib/website-templates/catalog";
import type { UIMessage } from "ai";
import { useBackgroundChat } from "./use-background-chat";
import { ArrowUpRight, ChevronDown, ChevronUp, Globe, Paperclip, X, Gamepad2 } from "lucide-react";
import { BotAvatar, BOT_AVATAR_TYPES } from "@/components/brand/BotAvatar";
import { ThinkingIndicator } from "@/components/agent/ThinkingIndicator";
import { useLiveScroll } from "@/components/agent/anim/AgentMotion";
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
import { ResearchBlock } from "@/components/workspace/ResearchBlock";
import { latestWrittenFileKey } from "@/lib/agent-message-parts";
import { readDiagFlag } from "@/lib/diag-flag";
import { restorePreviewHtml } from "@/lib/agent-feedback.functions";
import { trackBehavior } from "@/lib/checkpoints.functions";
import { ClarificationCard, clarificationFromParts } from "@/components/agent/ClarificationCard";
import { Message, MessageContent } from "@/components/ai-elements/message";
import { UserMessageHeader, UserMessageMeta } from "@/components/identity/user-identity";
import { RectanglePromptBar } from "@/components/ui/RectanglePromptBar";
import { useMe } from "@/hooks/use-me";
import { useIdentity } from "@/components/identity/user-identity";
import type { OwnModelSelection } from "@/lib/own-model";
import { useFableAccess } from "@/components/agent/FablePicker";
import { FableModelBar, useFableSelection } from "@/components/agent/FableModelBar";
import { CreditPill } from "@/components/agent/CreditPill";
import { collectActivity, collectFiles, latestTasksFromMessages, type Activity } from "@/components/agent/activity";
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
  latestPendingPlanEntry,
  loadPlanDecisions,
  writePlanDecision,
  type AgentPlan,
  type PlanDecision,
} from "@/components/agent/PlanCard";
import { PlanApprovalBar } from "@/components/workspace/PlanApprovalBar";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

export type BuiltSite = { html: string; files: { path: string; content: string }[] };


function Bubble({
  normalMotion,
  message,
  streaming,
  onSend,
  onApprovePlan,
  onDenyPlan,
  planDecisions,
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
  onDenyPlan: (plan: AgentPlan, key?: string) => void;
  onApprovePlan: (plan: import("@/components/agent/PlanCard").AgentPlan, key?: string) => void;
  /** Decisions already recorded about plans in this project (approved/denied, keyed by plan key). A decided plan's inline card goes quiet — it shares its state with the approval pop-up above the prompt bar. */
  planDecisions?: Readonly<Record<string, PlanDecision>>;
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
        {!normalMotion && <UserMessageHeader />}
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
          <MessageContent className={normalMotion ? "ink-request" : "max-w-[85%] bg-primary text-primary-foreground"}>
            {shown}
          </MessageContent>
        )}
        {!normalMotion && <UserMessageMeta />}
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
  const ownModelPart = parts.find((p) => p.type === "data-own-model") as
    | { data?: { label?: string } }
    | undefined;
  const ownModelLabel =
    typeof ownModelPart?.data?.label === "string" ? ownModelPart.data.label : null;

  return (
    <div className={normalMotion ? "ink-reply" : "flex gap-2.5"}>
      {!normalMotion && <div className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center">
        <BotAvatar type={botAvatarType} state={streaming ? "working" : "default"} size={24} />
      </div>}
      <div className="min-w-0 flex-1 space-y-3">
        {/* What the agent understood, and its real reasoning stream — both
            honest, both streamed from the server, never fabricated. */}
        {normalMotion ? (
          <NormalRunTimeline parts={parts} activity={liveActivity} live={streaming} startedAt={startedAt} onStop={onStop} />
        ) : <>
        <IntentFrame parts={parts} />
        {/* The skillbook: the professional methods this run armed, streamed
            from the server as each one is picked up. */}
        <SkillsArmed parts={parts} streaming={streaming} />
        <ThinkingStream
          parts={parts}
          streaming={streaming}
          hasActions={liveActivity.steps.length > 0 || liveActivity.timelineEntries.length > 0}
        />
        {/* The run's real web research (High/Max): its own block with the
            source URLs, or the honest no-sources note — never merged into
            the thinking block, never invented. */}
        <ResearchBlock parts={parts} streaming={streaming} />
        </>}
        {/* Once settled: what the agent said before it started, then the
            run's steps pulled up into one collapsible row — and no
            suggestion banners or buttons under a response. */}
        {!normalMotion && !streaming && !awaiting && <BuildRunIntro parts={parts} />}
        {!normalMotion && !streaming && !awaiting && <SettledStepsSummary parts={parts} />}
        {/* Inline file diffs, rendered from the real streamed parts. */}
        {(!normalMotion || !streaming) && <InlineDiffs parts={parts} />}
        {/* Real generated images, shown the moment they are ready. */}
        {(!normalMotion || !streaming) && <ImageArtifacts parts={parts} />}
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
                {liveActivity.steps.length || liveActivity.timelineEntries.length} step{(liveActivity.steps.length || liveActivity.timelineEntries.length) === 1 ? "" : "s"}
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
            <BuildRunSummary parts={parts} showHeadline={!normalMotion} />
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
          .filter(({ plan }) => (!streaming || !normalMotion) && plan.awaiting_approval === true)
          .map(({ key, plan }) => normalMotion && !planDecisions?.[key] ? (
            <div key={key} className="ink-decision">
              <PlanApprovalBar plan={plan} disabled={streaming}
                onApprove={(approved) => onApprovePlan(approved,key)}
                onDeny={(denied) => onDenyPlan(denied,key)}
                onEdit={(current,change) => onSend(editMessage(current,change))} />
            </div>
          ) : (
            <PlanCard
              key={key}
              plan={plan}
              disabled={streaming}
              interactive={!planDecisions?.[key]}
              decision={planDecisions?.[key] ?? null}
              onApprove={(approved) => onApprovePlan(approved, key)}
              onEdit={(current, change) => onSend(editMessage(current, change))}
            />
          ))}

        <AnimatePresence initial={false}>
          {clarify && (!streaming || !normalMotion) && (
            <motion.div
              key={clarify.key}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.25, ease: "easeOut" } }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.18, ease: "easeIn" } }}
            >
              <ClarificationCard
                clarification={clarify.clarification}
                disabled={streaming}
                onSubmit={(answer) => onSend(answer)}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function BuildChat({
  projectId,
  initialPrompt,
  gameBrief,
  templateId,
  xrayRequest,
  onSite,
  onOpenActivity,
  activityOpen,
  onBusyChange,
  onVerifiedEdit,
  onFilesSaved,
  onActivityChange,
  isGame,
  isOs,
  previewErrors,
  onDismissPreviewErrors,
}: {
  projectId: string;
  /** Sent automatically once for a brand-new project. */
  initialPrompt?: string | null;
  gameBrief?:string|null;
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
  /** A file was just written mid-run: refresh the saved preview (no view change). */
  onFilesSaved?: () => void;
  onActivityChange?: (activity: Activity, parts?: AnyPart[]) => void;
  isGame?: boolean;
  /** OS project: the run carries buildKind "os" so build-chat loads the OS spec. */
  isOs?: boolean;
  /** Errors the live preview reported since it last loaded. */
  previewErrors?: PreviewError[];
  onDismissPreviewErrors?: () => void;
}) {
  const normal = !isGame && !isOs;
  const quiet = useQuietEffects();
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  // Owner-only model picker: the selector renders only for the owner
  // (identity.tier === "owner" — the same tier that drives the verified
  // owner tick). Everyone else sees the bar exactly as before, and the
  // model field below is only ever sent for the owner.
  const identity = useIdentity();
  // Two owner signals exist (the identity tier that drives the verified tick,
  // and the server's /me flag the dashboard uses). Honour either, so the CLI
  // connect never silently disappears from the normal agent bar because one
  // of them is still loading.
  const { data: me } = useMe();
  const isOwner = identity.tier === "owner" || !!me?.isOwner;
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
  const scrollRef = useRef<HTMLDivElement>(null);
  const restoreDraft = useCallback(({ text, files }: { text: string; files?: FileList }) => {
    setInput(current => current ? text + "\n" + current : text);
    if (files) setAttachments(current => [...Array.from(files), ...current]);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);
  const gate = useConnectionGate(normal ? projectId : "", restoreDraft);
  const seededRef = useRef(false);
  const resumedRef = useRef(false);
  const [runStart, setRunStart] = useState<number | undefined>(undefined);
  const {
    mode: buildMode,
    setMode: setBuildMode,
    reasoning,
    setReasoning,
  } = useBuildPreferences();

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
      mode: isGame && initialPrompt && msgs.at(-1)?.parts.some(p=>p.type==="text" && p.text===initialPrompt) ? "build" : modeRef.current,
      reasoning,
      normalBuilder: !isGame && !isOs && modeRef.current === "build",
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
      // Diagnostics, opt-in only: opening the workspace with ?diag=1
      // sends diag with the run, so a failed run carries its raw failure
      // text (sanitized) in the run record and timeline. The drain passes
      // the body straight through to build-chat. Use readDiagFlag, not an
      // exact "1" check and not the URL alone: TanStack Router carries the
      // flag as the boolean `true`, serialized as diag=true, and the old
      // exact check silently sent diag: undefined for the whole run — which
      // is why the 2026-12-05 Max live test showed no provider/status/raw
      // error anywhere despite diag=true being in the URL the entire run.
      // readDiagFlag also falls back to the session-remembered flag, so a
      // run still records raw failure detail when the workspace URL lost
      // the query string on the way in (2026-12-07 Max live test: the
      // workspace URL came back `?fresh=true` with no diag param at all).
      diag:
        typeof window !== "undefined" && readDiagFlag(window.location.search)
          ? true
          : undefined,
    }),
    [projectId, initialPrompt, reasoning, isGame, isOs, isOwner, ownModel, fableAccess.show, fableAccess.disabled, fableModel],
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
    recovery,
    activeRun,
    busy,
    queuedPrompt,
    clearQueuedPrompt,
  } = useBackgroundChat({
    projectId,
    beforeSend: normal && modeRef.current === "build" ? gate.beforeSend : undefined,
    onAccepted: normal ? () => {
      setRunStart(Date.now());
      if (!quiet && !document.hidden) {
        try { navigator.vibrate?.([12, 32, 8]); } catch { /* Optional device feedback. */ }
      }
    } : undefined,
    getBody,
    // Mid-run preview refresh via the drain's progress.filesTouched (see
    // use-background-chat): the write_file scan effect below cannot fire
    // for a background run, so this is what actually renders the preview
    // while the run is still live.
    onFilesTouched: onFilesSaved,
  });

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

  // The agent's REAL task list: the newest data-tasks part across ALL
  // assistant messages (live synthetic message during a background run,
  // persisted messages after it). Drives the floating card above the bar.
  // The old normal branch read only the latest message — which after a
  // failed run is a text-only summary or an error message with no
  // data-tasks — so the card showed a stale or empty list (2026-12-06 Max
  // live test: all 5 tasks done, counter read 0/5).
  const latestTasks = useMemo<AgentTask[]>(
    () => latestTasksFromMessages(messages) as AgentTask[],
    [messages],
  );
  const hasOpenTasks = latestTasks.some((t) => t.status === "pending" || t.status === "running");
  // Show while the run works, or while something is still open; hide once
  // everything is genuinely closed and the run has settled.
  const showTasks = latestTasks.length > 0 && (busy || hasOpenTasks);

  // Plan approval: the newest plan still waiting for the user, and the
  // decisions already recorded about plans in this project (approved /
  // denied — loaded from localStorage so a reload never resurrects a
  // decided plan's pop-up). The inline card under the plan message and
  // the pop-up above the prompt bar both read this same state, so they
  // can never disagree. A decision is recorded, not sent as a message:
  // Deny must not start a new run — the plan run already finished
  // cleanly — and Approve sends the approval text itself.
  const pendingPlanEntry = useMemo(
    () => latestPendingPlanEntry(messages as { parts?: unknown[] }[]),
    [messages],
  );
  const [planDecisions, setPlanDecisions] = useState<Record<string, PlanDecision>>(() =>
    loadPlanDecisions(projectId),
  );
  const pendingPlan =
    pendingPlanEntry && !planDecisions[pendingPlanEntry.key] ? pendingPlanEntry : null;
  const showPlanPopup = !!pendingPlan && !busy;
  const recordPlanDecision = useCallback(
    (key: string, decision: PlanDecision) => {
      writePlanDecision(projectId, key, decision);
      setPlanDecisions((current) => ({ ...current, [key]: decision }));
    },
    [projectId],
  );
  const handleApprovePlan = useCallback(
    (plan: AgentPlan, key?: string) => {
      // The approval action is the explicit boundary from read-only
      // planning to a real build. Update the ref before sending so the
      // same request is unambiguously treated as build mode.
      if (key) recordPlanDecision(key, "approved");
      modeRef.current = "build";
      setBuildMode("build");
      setRunStart(Date.now());
      void sendMessage({ text: approvalMessage(plan) });
    },
    [recordPlanDecision, sendMessage, setBuildMode],
  );
  const handleDenyPlan = useCallback(
    (plan: AgentPlan, key?: string) => {
      // Deny ends the plan cleanly: no run starts, no error. The
      // decision is recorded so the pop-up and the inline card both go
      // quiet, and the composer takes focus for a new direction.
      if (key) recordPlanDecision(key, "denied");
      inputRef.current?.focus();
    },
    [recordPlanDecision],
  );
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
  const filesSavedRef = useRef(onFilesSaved);
  filesSavedRef.current = onFilesSaved;
  const lastEditRef = useRef("");
  const lastWrittenRef = useRef("");

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  // X-Ray pick: the user described a change on a preview element and pressed
  // send. The preview frame runs project code that could forge this message,
  // so it only fills the composer; the user must press Send themselves.
  const xrayNonceRef = useRef(0);
  useEffect(() => {
    if (!xrayRequest) return;
    if (xrayRequest.nonce === xrayNonceRef.current) return;
    xrayNonceRef.current = xrayRequest.nonce;
    setInput(xrayRequest.text.slice(0, 4000));
  }, [xrayRequest]);

  // A brand-new project runs its brief automatically. This has to be
  // self-healing: a discarded first mount can leave the brief posted but never
  // actually sent, which looked like "the agent ignored my first prompt".
  useEffect(() => {
    if (!historyLoaded || !initialPrompt || busy || (isGame && recovery!=="empty")) return;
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
    // Only when THIS session did not just send it: after the seed send above,
    // the effect re-runs while the run is still starting (busy is not set
    // yet) and the just-sent brief looks "stalled" — the old code then
    // regenerated it, sending the same brief a second time. A brief left
    // by a previous mount (seededRef false here) still recovers.
    const stalled =
      !seededRef.current &&
      last?.role === "user" &&
      (last.parts ?? []).some((part) => part.type === "text" && part.text.trim() === brief);
    if (stalled && !resumedRef.current) {
      resumedRef.current = true;
      setRunStart(Date.now());
      void regenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyLoaded, initialPrompt, busy, messages.length,isGame,recovery]);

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

  // Intelligent scrolling: follow at the live edge with instant anchoring,
  // hold position the moment the reader scrolls away, and expose an explicit
  // return instead of yanking the viewport.
  const { following, jumpToLive } = useLiveScroll(scrollRef, [messages, status]);

  // Keep the separate Activity view in sync with the same streamed parts as chat.
  // Steps come from the latest assistant message only (Mission Control
  // shows the current run). Files are cumulative project state — the Files
  // panel reads the server list — so the header count must include files
  // written in earlier messages too, or a retry message that writes
  // nothing resets the count to zero even though the project has files
  // (2026-12-06 Max live test: header "3 files" vs 4 in the panel).
  useEffect(() => {
    if (!isGame && !isOs && messages[messages.length - 1]?.role !== "assistant") {
      activityChangeRef.current?.({ ...collectActivity([], busy), running: busy }, []);
      return;
    }
    const latest = [...messages].reverse().find((m) => m.role === "assistant");
    if (latest) {
      const activity = collectActivity((latest.parts ?? []) as AnyPart[], busy);
      const byPath = new Map(activity.files.map((f) => [f.path, f]));
      for (const m of messages) {
        if (m.role !== "assistant") continue;
        for (const f of collectFiles((m.parts ?? []) as AnyPart[])) byPath.set(f.path, f);
      }
      activity.files = [...byPath.values()];
      if (!isGame && !isOs) activity.running = busy;
      activityChangeRef.current?.(activity, latest.parts as AnyPart[]);
    }
  }, [messages, busy, isGame, isOs]);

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
            ((p.type === "tool-apply_patch" && p.output?.applied === true) ||
              (p.type === "tool-write_file" && p.output?.written === true)) &&
            p.state === "output-available" &&
            p.output?.checks?.ok === true,
        );
      if (edited) {
        const editKey = `${latest.id}:${edited.toolCallId ?? ""}`;
        if (editKey !== lastEditRef.current) {
          lastEditRef.current = editKey;
          verifiedEditRef.current?.();
        }
      }
      // Scan every assistant message, not just the last one: a resumed or
      // auto-retried run appends summary/status messages after the build, so
      // the build_website output is often no longer in the latest message —
      // and the preview stayed empty because of it.
      const built = (() => {
        for (const m of [...messages].reverse()) {
          if (m.role === "user") break;
          if (m.role !== "assistant") continue;
          const found = [...((m.parts ?? []) as AnyPart[])]
            .reverse()
            .find(
              (p) =>
                p.type === "tool-build_website" &&
                p.state === "output-available" &&
                p.output?.code &&
                p.output?.checks?.ok !== false,
            );
          if (found) return { message: m, part: found };
        }
        return null;
      })();
      if (built) {
        const key = `${built.message.id}:${built.part.toolCallId ?? ""}`;
        if (key !== lastSiteRef.current) {
          lastSiteRef.current = key;
          onSite({
            html: built.part.output.code as string,
            files: (built.part.output.allFiles ?? []) as { path: string; content: string }[],
          });
        }
      }
    }
  }, [messages, onSite, busy, historyLoaded, runStart]);

  // write_file is the Normal Agent's primary write path — but the effect
  // above only ever watched build_website outputs (and only after the run
  // ends: it returns early while busy), so a write_file run saved
  // preview_html to the database while the Preview tab stayed on its
  // loading screen until the run ended. NOTE: for a background run this
  // scan still cannot fire — the live message carries no tool parts — so
  // the live mid-run refresh is the progress.filesTouched poll in
  // use-background-chat (onFilesTouched above). This effect stays as a
  // fallback for runs whose history reloads with real tool parts.
  useEffect(() => {
    if (!historyLoaded || !runStart) return;
    const writtenKey = latestWrittenFileKey(messages as AnyPart[]);
    if (writtenKey && writtenKey !== lastWrittenRef.current) {
      lastWrittenRef.current = writtenKey;
      filesSavedRef.current?.();
    }
  }, [messages, historyLoaded, runStart]);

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
    if(queuedPrompt){toast.info("A prompt is already queued. Your draft is still here.");return;}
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
  }, [input, attachments, busy, sendMessage,queuedPrompt]);

  /** Parts for the live status line pinned above the composer. */
  const liveParts = useMemo(() => {
    const last = messages[messages.length - 1];
    return last?.role === "assistant" ? ((last.parts ?? []) as AnyPart[]) : [];
  }, [messages]);

  return (
    <>
      <MotionConfig reducedMotion={normal ? (quiet ? "always" : "user") : undefined}>
      {normal && gate.dialog}
      <div data-quiet={normal && quiet} className={normal ? "ink-thread" : isGame ? "game-thread" : "normal-agent-pane flex min-h-0 flex-1 flex-col"}>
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
      {!following && busy && (
        <button
          type="button"
          onClick={jumpToLive}
          aria-label="Jump to the live activity"
          className="fixed bottom-32 right-5 z-30 flex items-center gap-1.5 rounded-full border border-border bg-background/95 px-3 py-1.5 text-[12px] font-semibold text-foreground shadow-lg backdrop-blur transition-transform hover:scale-[1.03]"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
            <path d="M12 5v14M6 13l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Jump to live
        </button>
      )}
      <div
        ref={scrollRef}
        className={normal ? "ink-scroll" : "workspace-scroll relative flex-1 space-y-6 overflow-y-auto bg-workspace-rail px-4 py-5 text-foreground"}
      >
        {isGame && (!historyLoaded || recovery==="checking" || recovery==="offline") && (
          <div className="gs-recovery" role="status">
            {recovery==="offline" || error ? <>Could not reconnect to your game. <button onClick={()=>window.location.reload()}>Reconnect</button></> : "Connecting to your project…"}
          </div>
        )}
        {isGame && gameBrief && historyLoaded && !busy && recovery!=="checking" &&
          (!initialPrompt || recovery!=="empty" || !!error || messages.some(m=>m.role==="assistant")) && (
            <button className="gs-rebuild" onClick={()=>{
              if(recovery==="offline"){window.location.reload();return}
              setBuildMode("build");modeRef.current="build";setRunStart(Date.now());
              void sendMessage({text:gameBrief,displayText:"Build this game"});
            }}>{recovery==="offline"?"Reconnect to build":"Build from saved brief"}</button>
        )}

        {normal && historyLoaded && messages.length === 0 && !busy && !initialPrompt && (
          <section className="ink-intro">
            <h2>{templateId ? WEBSITE_TEMPLATES.find(x=>x.id===templateId)?.name ?? "Your template" : <>What are we <em>building?</em></>}</h2>
            {templateId && <p>Describe the changes you’d like to make.</p>}
            <div>{[["Landing page","Build a responsive landing page for "],["Dashboard","Create an interactive dashboard for "],["Review code","Review my project and suggest improvements to "]].map(([label,prompt])=><button type="button" key={label} onClick={()=>{setInput(prompt);inputRef.current?.focus()}}>{label}<ArrowUpRight size={14}/></button>)}</div>
          </section>
        )}
        {!normal && historyLoaded && messages.length === 0 && !(isGame && gameBrief) && (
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
            normalMotion={!isGame && !isOs}
            message={m}
            streaming={busy && m.id === messages[messages.length - 1]?.id}
            onSend={(text) => {
              setRunStart(Date.now());
              void sendMessage({ text });
            }}
            onDenyPlan={handleDenyPlan}
            onApprovePlan={(plan, key) => handleApprovePlan(plan, key)}
            planDecisions={planDecisions}
            onOpenActivity={(a, p) => onOpenActivity?.(a, p)}
            activityOpen={!!activityOpen}
            projectId={projectId}
            monochrome={!isGame}
            onUndo={undoFor(m.id)}
            rating={ratings[m.id]}
            // Only the latest run gets a "Worked for …" duration — older
            // messages keep no stale timer.
            startedAt={m.id === messages[messages.length - 1]?.id ? activeRun?.startedAt ?? runStart : undefined}
            isLatest={m.id === messages[messages.length - 1]?.id}
            onStop={busy ? stop : undefined}
          />
        ))}

        {busy &&
          !messages.some(
            (m) => m.role === "assistant" && m.id === messages[messages.length - 1]?.id,
          ) && (
            <div className={normal ? "" : "flex items-center gap-2.5 py-1 pl-8"}>
              {!isGame && !isOs ? (
                <StartingRun startedAt={runStart} />
              ) : <ThinkingIndicator />}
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

      <div className={normal ? "ink-composer" : "relative shrink-0 border-t border-border bg-card px-3 pb-3 pt-2 text-foreground"}>
        {/* Status rail — fixed height, so the prompt bar never moves as the
            agent starts, stops, or suggests something. */}
        <div className="mb-1 flex h-7 min-w-0 items-center justify-between gap-2">
          {!normal && <LiveStatusLine parts={liveParts} busy={busy} />}
          {!busy && (!normal || messages.length > 0) && followUps.length > 0 && (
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
        {!normal && showTasks && !showPlanPopup && (
          <div className="pointer-events-none absolute inset-x-3 bottom-full z-20 mb-1 flex max-h-[45vh] flex-col overflow-y-auto">
            <div className="pointer-events-auto bg-card">
              <FloatingTasksCard tasks={latestTasks} busy={busy} projectId={projectId} />
            </div>
          </div>
        )}
        {/* Plan approval pop-up — same floating slot above the prompt bar.
            Shown once the plan run has finished (not while it works) and
            the newest plan is still undecided. Approve builds it, Deny
            ends it cleanly with no run, Review shows the full plan, Edit
            revises it before approving. The task card yields this slot
            while the pop-up is up: the decision outranks the task list. */}
        {!normal && showPlanPopup && pendingPlan && (
          <div className="pointer-events-none absolute inset-x-3 bottom-full z-20 mb-1 flex max-h-[45vh] flex-col overflow-y-auto">
            <div className="pointer-events-auto">
              <PlanApprovalBar
                plan={pendingPlan.plan}
                disabled={busy}
                onApprove={(plan) => handleApprovePlan(plan, pendingPlan.key)}
                onDeny={(plan) => handleDenyPlan(plan, pendingPlan.key)}
                onEdit={(plan, change) => {
                  setRunStart(Date.now());
                  void sendMessage({ text: editMessage(plan, change) });
                }}
              />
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
        <RectanglePromptBar
          className={normal ? "ink-prompt" : undefined}
          value={input}
          onChange={setInput}
          onSubmit={() => submit()}
          busy={busy}
          onStop={stop}
          placeholder={normal ? "Describe a change or ask a question…" : isGame ? "Describe your game or change a mechanic…" : "Ask Black Whole to build or change anything…"}
          busyPlaceholder="Anything else while you wait?"
          externalTextareaRef={inputRef}
          mode={buildMode}
          onModeChange={setBuildMode}
          reasoning={reasoning}
          onReasoningChange={setReasoning}
          showModelPicker={isOwner}
          showCliConnect={isOwner}
          model={ownModel}
          onModelChange={setOwnModel}
          dropUp
          footerExtra={<CreditPill />}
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
          tabAcceptText={!busy && (!normal || messages.length > 0) && !input.trim() ? followUps[0] ?? null : null}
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
