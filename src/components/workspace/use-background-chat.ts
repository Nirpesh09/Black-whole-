import { readExecutionLog, type ExecutionEvent } from "@/lib/execution-log";
import { missionRunOutcome, type MissionRunOutcome } from "@/lib/mission-run-state";
import { missionPhaseLabel, readAgentPhase, type AgentPhaseSnapshot } from "@/lib/agent-phase";
import type { TeamReview } from "@/lib/normal-agent-team";
import { getSkill, CATEGORY_LABEL, NORMAL_SKILLBOOK } from "@/lib/agent-skillbook";
// Background-first chat hook: replaces useChat's SSE transport.
//
// The agent runs server-side inside the POST /api/agent-background SSE
// response (the request context is the only thing that keeps the drain
// alive — Lovable kills void-ed work once a handler returns). This hook:
//   - sends prompts to /api/agent-background and polls the run record
//   - shows live progress as a synthetic assistant message (timeline text +
//     the model's real reasoning, so the thinking pull-down renders live)
//   - reloads the persisted history when the run completes
//   - on mount, resumes a stalled run by attaching a FRESH drain to the SAME
//     run record (drain lease) — the agent continues where it stopped, the
//     work is never restarted from scratch
//   - surfaces the latest failed run's error honestly instead of hiding it
import { useCallback, useEffect, useRef, useState } from "react";
import type { UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { reportWatcherError } from "@/lib/watcher.functions";
import { sanitizeUserText } from "@/lib/ai-errors";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

type HistoryRow = {
  id: string;
  role: string;
  content: string | null;
  parts: unknown;
};

/**
 * A run that was interrupted leaves a tool call with no result behind. Sending
 * that back to the model fails every later message, so unfinished tool calls
 * are dropped before the conversation is reused.
 */
export function withoutDanglingToolCalls(messages: UIMessage[]): UIMessage[] {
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

/** History loads straight from the DB, bypassing the server-side message
 *  scrub — so legacy rows written before the sanitizer existed can still
 *  carry raw provider text ("(model: vercel)", "AI gateway", "*_API_KEY").
 *  Rewrite ONLY strings carrying those leak markers; every other string —
 *  prose, code, file content — passes through byte-identical. */
const LEAK_MARKERS = /\(model:|AI gateway|_API_KEY/;
function scrubHistoryText(s: string): string {
  return LEAK_MARKERS.test(s) ? sanitizeUserText(s, 500) : s;
}
function scrubHistoryValue(value: unknown): unknown {
  if (typeof value === "string") return scrubHistoryText(value);
  if (Array.isArray(value)) return value.map(scrubHistoryValue);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>))
      out[k] = scrubHistoryValue(v);
    return out;
  }
  return value;
}

export function toUIMessages(rows: HistoryRow[]): UIMessage[] {
  const history: UIMessage[] = [];
  const rounds = new Map<string, number>();
  for (const r of rows) {
    const p = (r.parts ?? {}) as { ui?: AnyPart[]; studioRunId?: string };
    const parts =
      Array.isArray(p.ui) && p.ui.length
        ? (scrubHistoryValue(p.ui) as AnyPart[])
        : [{ type: "text", text: scrubHistoryText(r.content ?? "") }];
    const message = { id: r.id, role: r.role === "user" ? "user" : "assistant", parts } as UIMessage;
    if (r.role === "assistant" && typeof p.studioRunId === "string") {
      const index = rounds.get(p.studioRunId);
      if (index !== undefined) {
        // Keep prior tool evidence, but only the newest round's answer and verdict.
        const evidence = history[index].parts.filter(part => part.type.startsWith("tool-") ||
          ["data-step", "data-team-review", "data-skill"].includes(part.type));
        history[index] = { ...message, parts: [...evidence, ...message.parts] };
        continue;
      }
      rounds.set(p.studioRunId, history.length);
    }
    history.push(message);
  }
  return history;
}

export type BgRunView = {
  runId: string;
  prompt: string;
  currentStep: string;
  startedAt: number;
  serverWorker?: boolean;
};

export type BgStatus = "submitted" | "streaming" | "ready" | "error";

const POLL_MS = 2000;
const STALL_AFTER_MS = 45_000; // server heartbeats every ~15s; 45s silence = dead
export const BG_MSG_ID = "__bg_run_progress__";

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

/**
 * Slice 3 — durable user assets. Upload a chat image to the project's
 * Supabase Storage bucket (project-assets) and return its stable public
 * URL, so the photo survives later edits instead of living only inside
 * one model's context window. Returns null on ANY failure (bucket not
 * created yet, network error, non-2xx) — the caller then falls back to
 * the old data-URL path and sending is never blocked.
 */
async function uploadProjectAsset(file: File, projectId: string, token: string): Promise<string | null> {
  try {
    const form = new FormData();
    form.append("file", file);
    form.append("projectId", projectId);
    const res = await fetch("/api/project-assets", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { url?: unknown };
    return typeof j.url === "string" && j.url.startsWith("http") ? j.url : null;
  } catch {
    return null;
  }
}

/**
 * Server 500s return the generic HTML error page ("This page didn't load").
 * The chat used to stuff that raw markup into Error.message, rendering HTML
 * source as chat text. Never let markup reach the user.
 */
function cleanErrorMessage(raw: string, fallback: string): string {
  const t = (raw || "").trim();
  if (!t) return fallback;
  if (t.startsWith("<") || /<html[\s>]/i.test(t)) return fallback;
  return t.replace(/<[^>]*>/g, "").trim() || fallback;
}

/** Pull a human message out of an error response body (JSON envelope or plain text). */
function extractErrorMessage(bodyText: string, status: number): string {
  const fallback = `Could not start the run (${status}). Please try again.`;
  const t = (bodyText || "").trim();
  if (!t) return fallback;
  if (t.startsWith("{")) {
    try {
      const j = JSON.parse(t) as { error?: { message?: string }; message?: string };
      const msg = j.error?.message || j.message;
      if (typeof msg === "string" && msg.trim()) return cleanErrorMessage(msg, fallback);
    } catch {
      /* not JSON — fall through to plain-text handling */
    }
  }
  return cleanErrorMessage(t, fallback);
}

/**
 * Consume the POST /api/agent-background SSE response. The first data: line
 * is the run envelope ({ runId, resumed }); the stream then stays open for
 * the whole server-side run (that open response is what keeps the drain
 * alive server-side). onEnvelope fires once, as soon as the run id is known,
 * so polling starts immediately; afterwards we just keep the stream warm
 * until the server closes it.
 */
async function consumeRunStream(
  res: Response,
  onEnvelope: (envelope: { runId: string; resumed: boolean; serverWorker: boolean }) => void,
): Promise<void> {
  if (!res.body) throw new Error("The server did not return a run id.");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let envelopeSeen = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line.startsWith("data:")) continue;
        try {
          const evt = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
          if (!envelopeSeen && typeof evt.runId === "string") {
            envelopeSeen = true;
            onEnvelope({ runId: evt.runId, resumed: evt.resumed === true, serverWorker: evt.serverWorker === true });
          }
          // Later events are ignored: the poll loop renders progress from the
          // run record, which is also what survives a tab close.
        } catch {
          /* ignore malformed lines */
        }
      }
    }
  } catch {
    // After the envelope, a dropped SSE connection must NOT read as a
    // failed start: the poll loop owns the state from there.
    if (!envelopeSeen) throw new Error("The server did not return a run id.");
  }
  if (!envelopeSeen) throw new Error("The server did not return a run id.");
}

export function useBackgroundChat(opts: {
  projectId: string;
  showMissionControl?: boolean;
  /** Build the POST body for /api/agent-background from the message list. */
  getBody: (messages: UIMessage[]) => Record<string, unknown>;
}) {
  const { projectId, getBody, showMissionControl } = opts;
  const tokenRef = useRef("");
  const startingRef = useRef(false);
  const finishingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingReply, setLoadingReply] = useState(false);
  const mounted = useRef(false);
  const [connectionIssue, setConnectionIssue] = useState(false);
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [snapshotRun, setSnapshotRun] = useState<string | null>(null);
  const lastPushAt = useRef(0);
  const [executionLog, setExecutionLog] = useState<ExecutionEvent[]>([]);
  const [outcome, setOutcome] = useState<MissionRunOutcome | null>(null);
  const [run, setRun] = useState<BgRunView | null>(null);
  const [error, setError] = useState<Error | null>(null);
  // One-slot queued prompt (slice 1): a prompt typed while a run is busy
  // waits here instead of being silently dropped, and goes out when the
  // current run completes. A second prompt while one is queued is refused
  // with a toast — never an unbounded queue. Files ride along in memory
  // only; the queued user bubble is appended when it is actually sent,
  // never twice.
  type QueuedPrompt = { text: string; files?: FileList; displayText?: string };
  const [queuedPrompt, setQueuedPrompt] = useState<QueuedPrompt | null>(null);
  const queuedPromptRef = useRef<QueuedPrompt | null>(null);
  const setQueued = useCallback((q: QueuedPrompt | null) => {
    queuedPromptRef.current = q;
    setQueuedPrompt(q);
  }, []);
  const clearQueuedPrompt = useCallback(() => setQueued(null), [setQueued]);
  // Set by finishRun once a run completes AND its history reload is done;
  // the flush effect below then sends the queued prompt. This ordering
  // matters: sending earlier would be wiped by finishRun's loadHistory
  // setMessages. Failed/stopped runs never set it — the queued prompt
  // stays visible for a manual "Send now" instead of firing blindly.
  const [flushQueued, setFlushQueued] = useState(false);

  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const runRef = useRef(run);
  runRef.current = run;

  // Leaving the page is a handoff, not a stop. Clear the run's drain lease so
  // the server keeper waiting on it takes over in seconds instead of waiting
  // for the lease to time out. keepalive lets the request outlive the page.
  useEffect(() => {
    const handOff = () => {
      const r = runRef.current;
      const token = tokenRef.current;
      if (!r || r.serverWorker || !token) return;
      void fetch("/api/agent-handoff", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ runId: r.runId }),
      }).catch(() => null);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") handOff();
    };
    window.addEventListener("pagehide", handOff);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", handOff);
      document.removeEventListener("visibilitychange", onHide);
      handOff();
    };
  }, []);
  const pollTimer = useRef<number | null>(null);
  // Stall detection watches the RECORD's freshness, not poll success: a dead
  // drain still answers polls fine, which used to mask the stall forever
  // (frozen UI, no resume, while the user was still on the page). The drain
  // heartbeats updated_at/drainClaimedAt every ~20s while alive, so a stamp
  // unchanged for STALL_AFTER_MS means the drain really died. Comparing
  // stamps (not wall clocks) keeps this immune to device clock skew.
  const recordStampRef = useRef(0);
  const recordChangeRef = useRef(0);
  const stallReportedRef = useRef(false);
  const stallResumeAttemptsRef = useRef(0);
  // Never-pause: consecutive immediate resumes for a server-"paused" run,
  // reset whenever the run record shows fresh progress.
  const pausedResumeAttemptsRef = useRef(0);
  const getBodyRef = useRef(getBody);
  getBodyRef.current = getBody;

  const status: BgStatus = error ? "error" : run ? "streaming" : submitting ? "submitted" : "ready";
  const busy = run !== null;

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenRef.current}`,
    }),
    [],
  );

  const loadHistory = useCallback(async () => {
    const { data: rows, error } = await supabase
      .from("messages")
      .select("id, role, content, parts")
      .eq("project_id", projectId)
      .in("role", ["user", "assistant"])
      .order("created_at", { ascending: true });
    if (error) throw new Error("Could not load the project conversation.");
    const history = toUIMessages((rows as HistoryRow[]) ?? []);
    setMessages(history);
    return history;
  }, [projectId]);

  const stopPolling = useCallback(() => {
    if (pollTimer.current !== null) {
      window.clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  }, []);

  /** Render the run's live timeline as a synthetic assistant message. */
  const renderProgress = useCallback(
    (timeline: string[], reasoning?: string, tasks?: AnyPart[] | null, lastServerUpdateMs?: number, opening?: string, teamReviews?: TeamReview[], phase?: AgentPhaseSnapshot, skillIds?: unknown[]) => {
    const text = timeline.join("\n");
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === BG_MSG_ID);
      // The model's real thinking rides along as a reasoning part so the
      // thinking pull-down renders it live (and after a tab-close resume).
      // The structured timeline rides along as a data part so the live
      // activity cards render every step as it happens, and the agent's real
      // task list rides along as a data-tasks part so the floating task
      // card above the prompt bar is always the live agent state.
      // The drain's record stamp rides along as a data-heartbeat part so
      // the live surface can say "last server update Ns ago" instead of
      // reading frozen during a quiet-but-alive stretch. The synthetic
      // message is cleared when the run ends, so this never lands in
      // persisted history.
      const parts: AnyPart[] = [];
      for (const id of skillIds ?? []) {
        const skill = typeof id === "string" ? getSkill(id, NORMAL_SKILLBOOK) : undefined;
        if (skill) parts.push({ type: "data-skill", data: {
          id: skill.id, name: skill.name, teaches: skill.teaches,
          category: skill.category, categoryLabel: CATEGORY_LABEL[skill.category],
        } });
      }
      if (reasoning && reasoning.trim()) parts.push({ type: "reasoning", text: reasoning });
      if (opening?.trim()) parts.push({ type: "data-public-opening", data: { text: opening } });
      if (phase) {
        parts.push({ type: "data-phase", data: { ...phase, note: missionPhaseLabel(phase.phase) } });
      }
      for (const review of teamReviews ?? []) {
        parts.push({ type: "data-team-review", id: review.id, data: review });
      }
      parts.push({ type: "data-timeline", entries: [...timeline] });
      if (lastServerUpdateMs && lastServerUpdateMs > 0)
        parts.push({ type: "data-heartbeat", data: { updatedAt: lastServerUpdateMs } });
      if (Array.isArray(tasks) && tasks.length)
        parts.push({ type: "data-tasks", data: { tasks } });
      parts.push({ type: "text", text });
      const msg = {
        id: BG_MSG_ID,
        role: "assistant",
        parts,
      } as UIMessage;
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = msg;
        return next;
      }
      return [...prev, msg];
    });
  }, []);

  const clearProgressMessage = useCallback(() => {
    setMessages((prev) => prev.filter((m) => m.id !== BG_MSG_ID));
  }, []);

  const finishRun = useCallback(
    async (finalStatus: string, serverError?: string | null, summary?: string | null, progress?: unknown) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      const replyId = (progress as {finalMessageId?: string} | null)?.finalMessageId;
      const nextOutcome = missionRunOutcome(finalStatus, progress);
      if (showMissionControl) {
        if (nextOutcome === "failed" || nextOutcome === "cancelled") setOutcome(nextOutcome);
        else setLoadingReply(true);
      }
      const previousAssistantIds = new Set(messagesRef.current
        .filter((message) => message.role === "assistant" && message.id !== BG_MSG_ID)
        .map((message) => message.id));
      runRef.current = null;
      stopPolling();
      setRun(null);
      clearProgressMessage();
      if (finalStatus === "failed") {
        const msg = cleanErrorMessage(serverError || "The run failed.", "The run failed.");
        setError(new Error(msg));
        void reportWatcherError({ data: {
          errorType: "agent_failure",
          message: `Background agent run failed: ${msg} (project: ${projectId})`,
          url: typeof window !== "undefined" ? window.location.href : "",
        } }).catch(() => {
          /* watcher reporting must never break chat */
        });
      } else {
        setError(null);
      }
      // The server persisted the real messages; reload (with a retry in case
      // onFinish's inserts land a beat after the stream closed).
      let finalMessageLoaded = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        const history = await loadHistory().catch(() => [] as UIMessage[]);
        finalMessageLoaded = history.some(m => m.role === "assistant" &&
          (!showMissionControl || (replyId ? m.id === replyId : !previousAssistantIds.has(m.id))));
        if (finalMessageLoaded || attempt === 2) break;
        await new Promise((r) => setTimeout(r, 2000));
      }
      finishingRef.current = false;
      if (showMissionControl) setLoadingReply(false);
      if (showMissionControl && finalStatus === "completed" && !finalMessageLoaded) {
        setConnectionIssue(true);
        return;
      }
      // Publish success only once this run's history is loaded, so a
      // previous passing build cannot be revealed during reconciliation.
      setOutcome(nextOutcome);
      // STOPPED / FAILED: show the done + left summary as a real message
      // instead of leaving only an error line (completed runs already carry
      // the model's own final summary in history, so they skip this).
      if ((finalStatus === "stopped" || finalStatus === "failed") && summary) {
        const text = summary.trim();
        if (text) {
          setMessages((prev) => [
            ...prev,
            {
              id: `run-summary-${Date.now()}`,
              role: "assistant",
              parts: [{ type: "text", text }],
            } as UIMessage,
          ]);
        }
      }
      // Completed run + queued prompt: hand over to the flush effect.
      if (nextOutcome === "completed" && queuedPromptRef.current) setFlushQueued(true);
    },
    [projectId, loadHistory, stopPolling, clearProgressMessage, showMissionControl],
  );

  const pollOnce = useCallback(async (snapshot?: AnyPart) => {
    // Hidden tabs do not poll: a run left running for hours would otherwise
    // hit the server every 2 s for status nobody is reading. The interval
    // keeps ticking but does no work; the visibilitychange effect below
    // fires one fresh poll the moment the tab is visible again.
    if (typeof document !== "undefined" && document.hidden) return;
    const r = runRef.current;
    if (!r) return;
    let s = snapshot;
    if (!s) {
      if (Date.now() - lastPushAt.current < 8000) return;
      try {
        const res = await fetch(`/api/agent-background?runId=${r.runId}`, {
          headers: { Authorization: `Bearer ${tokenRef.current}` },
        });
        if (!res.ok) throw new Error("Status unavailable");
        const json = await res.json();
        if (runRef.current?.runId !== r.runId) return;
        if (showMissionControl && json.liveSnapshots) setSnapshotRun(r.runId);
        s = json.run;
      } catch {
        if (mounted.current && runRef.current?.runId === r.runId) setConnectionIssue(true);
        return;
      }
    }
    if (!s || s.id !== r.runId || runRef.current?.runId !== r.runId) return;
    setConnectionIssue(false);
    const timeline: string[] = Array.isArray(s.timeline) ? s.timeline : [];
    // The drain accumulates the model's real thinking on progress.reasoning.
    const progress = (s.progress ?? {}) as Record<string, unknown>;
    // Record freshness (see recordStampRef): a changed stamp means the drain
    // is alive; an unchanged stamp for STALL_AFTER_MS means it died, even
    // though polls keep succeeding.
    const updatedMs = Date.parse((s as { updated_at?: string }).updated_at ?? "") || 0;
    const claimedMs =
      typeof progress.drainClaimedAt === "number" ? progress.drainClaimedAt : 0;
    const stamp = Math.max(updatedMs, claimedMs);
    if (stamp > 0 && stamp < recordStampRef.current) return;
    if (stamp > 0) {
      if (stamp !== recordStampRef.current) {
        recordStampRef.current = stamp;
        recordChangeRef.current = Date.now();
        // Fresh progress — the run is alive again, so the never-pause
        // resume budget resets.
        pausedResumeAttemptsRef.current = 0;
      }
    } else {
      recordChangeRef.current = Date.now();
    }
    if (showMissionControl) setExecutionLog(readExecutionLog(progress.executionLog));
    const reasoning = !showMissionControl && typeof progress.reasoning === "string" ? progress.reasoning : "";
    const runTasks = Array.isArray(progress.tasks) ? (progress.tasks as AnyPart[]) : null;
    const workerQuiet = r.serverWorker && Date.now() - recordChangeRef.current > STALL_AFTER_MS;
    setRun((prev) => prev && {
      ...prev,
      currentStep: workerQuiet ? "Waiting for worker" : String(s.current_step ?? prev.currentStep),
    });
    renderProgress(timeline, reasoning, runTasks, stamp > 0 ? stamp : undefined,
      typeof progress.publicOpening === "string" ? progress.publicOpening : undefined,
      Array.isArray(progress.teamReviews) ? (progress.teamReviews as TeamReview[]) : undefined,
      showMissionControl ? readAgentPhase(progress.agentPhase) : undefined,
      showMissionControl && Array.isArray(progress.skillIds) ? progress.skillIds : undefined);

    // Never-pause: the server never writes a "paused" status — a paused run
    // stays "running" with current_step "Paused" and a stale drain lease.
    // So a "running" run whose drain lease is stale IS the paused state:
    // reattaching a fresh drain immediately is always safe. The user never
    // sees a stuck "Paused" state and never taps anything.
    const leaseStale =
      s.status === "running" &&
      claimedMs > 0 &&
      Date.now() - claimedMs > DRAIN_LEASE_CLIENT_MS;
    if (!r.serverWorker && (s.status === "paused" || leaseStale)) {
      if (pausedResumeAttemptsRef.current < 5) {
        pausedResumeAttemptsRef.current += 1;
        recordChangeRef.current = Date.now();
        void resumeRun(s as AnyPart).catch(() => {});
      }
      return; // keep polling; the resumed drain flips the status back
    }

    if (s.status === "completed" || s.status === "failed" || s.status === "stopped") {
      await finishRun(
        s.status,
        s.error ?? null,
        (s as { result_summary?: string }).result_summary ?? null,
        progress,
      );
    }
  }, [renderProgress, finishRun, showMissionControl]);

  const startPolling = useCallback(
    (init: { runId: string; prompt: string; startedAt: number; serverWorker?: boolean }) => {
      if (!mounted.current) return;
      setConnectionIssue(false);
      setOutcome(null);
      setExecutionLog([]);
      setSnapshotRun(null);
      lastPushAt.current = 0;
      stallReportedRef.current = false;
      stallResumeAttemptsRef.current = 0;
      pausedResumeAttemptsRef.current = 0;
      recordStampRef.current = 0;
      recordChangeRef.current = Date.now();
      const next = { ...init, currentStep: init.serverWorker ? "Queued" : "Starting…" };
      runRef.current = next;
      setRun(next);
      renderProgress(init.serverWorker ? [] : ["▶ Agent started — working in background"]);
      stopPolling();
      pollTimer.current = window.setInterval(() => {
        void pollOnce();
      }, POLL_MS);
      void pollOnce();
    },
    [pollOnce, renderProgress, stopPolling],
  );

  const activeId = run?.runId;
  useEffect(() => {
    if (!activeId || snapshotRun !== activeId) return;
    let disposed = false;
    let request: AbortController | undefined;
    let timer: number | undefined;
    async function watch() {
      if (disposed || document.hidden || request) return;
      const current = new AbortController();
      request = current;
      try {
        const res = await fetch(`/api/agent-background?runId=${activeId}&watch=1`, {
          headers: authHeaders(), signal: current.signal,
        });
        if (!res.ok || !res.body || !res.headers.get("content-type")?.startsWith("text/event-stream")) return;
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        while (!disposed && !current.signal.aborted) {
          const {done,value} = await reader.read();
          if (done) break;
          buffer += value;
          let end;
          while ((end = buffer.indexOf("\n\n")) !== -1) {
            const line = buffer.slice(0,end).split("\n").find(line => line.startsWith("data: "));
            buffer = buffer.slice(end+2);
            if (!line) continue;
            const snapshot = JSON.parse(line.slice(6));
            if (snapshot.id !== activeId || runRef.current?.runId !== activeId) return;
            lastPushAt.current = Date.now();
            await pollOnce(snapshot);
          }
        }
      } catch { /* The status endpoint supplies recovery snapshots. */ }
      finally {
        current.abort();
        request = undefined;
        lastPushAt.current = 0;
        if (!disposed && !document.hidden) timer = window.setTimeout(watch, 10000);
      }
    }
    const visibility = () => {
      window.clearTimeout(timer);
      if (document.hidden) request?.abort();
      else void watch();
    };
    void watch();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      request?.abort();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [activeId, snapshotRun, authHeaders, pollOnce]);

  // Hidden tabs skip polls (see pollOnce); resume immediately on return so
  // the timeline is fresh without waiting for the next 2 s tick.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void pollOnce();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [pollOnce]);

  // Stall watchdog: the server heartbeats the run record every ~5s while the
  // drain is alive. 90s of silence means the server-side run died.
  useEffect(() => {
    if (!run || run.serverWorker) return;
    const t = window.setInterval(() => {
      if (!runRef.current) return;
      // Paused with the polls: a hidden tab must never declare a stall for
      // silence its own skipped polls caused.
      if (typeof document !== "undefined" && document.hidden) return;
      if (Date.now() - recordChangeRef.current <= STALL_AFTER_MS) return;
      if (!stallReportedRef.current) {
        stallReportedRef.current = true;
        // Self-heal first: a quiet-but-running record gets a fresh drain and
        // the agent continues where it stopped. Only a truly dead run (or a
        // second silence after self-healing) surfaces as an error.
        void (async () => {
          const healed = await selfHealQuietRun();
          if (healed) {
            toast.info("The run hiccuped — reattached and continuing where it left off.");
            return;
          }
          void reportWatcherError({ data: {
            errorType: "agent_stall",
            message: `Background agent run went quiet: no server progress for 90s (project: ${projectId})`,
            url: typeof window !== "undefined" ? window.location.href : "",
          } }).catch(() => {});
          toast.error("The run went quiet — the server may have stopped it.", {
            description: "Your prompt is saved. Send it again to continue the same run.",
          });
          stopPolling();
          setRun(null);
          clearProgressMessage();
          setError(new Error("The run went quiet with no server progress for 90s."));
        })();
      }
    }, 5000);
    return () => window.clearInterval(t);
  }, [run, projectId, stopPolling, clearProgressMessage]);

  const sendMessage = useCallback(
    async ({ text, files, displayText }: { text: string; files?: FileList; displayText?: string }) => {
      if (runRef.current || finishingRef.current) {
        // Busy run: queue (one slot) instead of silently dropping the
        // prompt. The user bubble is NOT appended yet — it is appended
        // when the queued prompt is actually sent, so it never appears
        // twice. A second prompt while one is queued is refused, not
        // stacked: the first queued prompt still goes out first.
        if (queuedPromptRef.current) {
          toast.info("One prompt is already queued — it will send first.");
          return;
        }
        setQueued({ text, files, displayText });
        toast.info("Queued — it will send when this run finishes.");
        return;
      }
      if (startingRef.current) return;
      startingRef.current = true;
      setSubmitting(true);
      setError(null);

      const parts: AnyPart[] = [{ type: "text", text }];
      if (files && files.length > 0) {
        for (const f of Array.from(files)) {
          try {
            // Images go to durable storage first: a stable URL the model
            // must use verbatim (see the USER ASSETS rule in build-chat's
            // system prompt). Anything else, or any upload failure, keeps
            // the old data-URL path — sending is never blocked.
            const durableUrl =
              f.type.startsWith("image/") ? await uploadProjectAsset(f, projectId, tokenRef.current) : null;
            parts.push({
              type: "file",
              mediaType: f.type || "application/octet-stream",
              filename: f.name,
              url: durableUrl ?? (await fileToDataUrl(f)),
            });
          } catch {
            /* skip unreadable file */
          }
        }
      }
      const userMsg = {
        id: crypto.randomUUID(),
        role: "user",
        parts: displayText
          ? [...parts, { type: "data-display-text", data: { text: displayText } } as AnyPart]
          : parts,
      } as UIMessage;
      const next = [...messagesRef.current.filter((m) => m.id !== BG_MSG_ID), userMsg];
      setMessages(next);

      try {
        const res = await fetch("/api/agent-background", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ ...getBodyRef.current(withoutDanglingToolCalls(next)), ...(showMissionControl && {turnId: userMsg.id}) }),
        });
        if (!res.ok) {
          const t = await res.text().catch(() => "");
          if (res.status === 402) {
            // Out of build credits: say it plainly, with the way out.
            toast.error(extractErrorMessage(t, res.status), {
              duration: 9000,
              action: {
                label: "See plans",
                onClick: () => {
                  window.location.href = "/pricing";
                },
              },
            });
          }
          throw new Error(extractErrorMessage(t, res.status));
        }
        // SSE: the envelope arrives immediately, polling starts right away,
        // and the response stays open (keeping the server-side drain alive)
        // until the run finishes. Network hiccups after the envelope are
        // ignored: the poll loop and its stall watchdog own the state.
        await consumeRunStream(res, (envelope) => {
          startingRef.current = false;
          setSubmitting(false);
          if (envelope.resumed) toast.info("The agent is already working — watching the live run.");
          startPolling({ runId: envelope.runId, prompt: text, startedAt: Date.now(), serverWorker: envelope.serverWorker });
        });
        return; // polling owns the UI from here
      } catch (e) {
        const msg = cleanErrorMessage(
          e instanceof Error ? e.message : "Could not start the run.",
          "Could not start the run. Please try again.",
        );
        setError(new Error(msg));
        // A failed run-start never throws a window-level error, so Watcher
        // would never see it. Report explicitly.
        void reportWatcherError({ data: {
          errorType: "agent_failure",
          message: `Could not start background agent run (project: ${projectId}): ${msg}`,
          url: typeof window !== "undefined" ? window.location.href : "",
        } }).catch(() => {
          /* watcher reporting must never break chat */
        });
        return;
      } finally {
        startingRef.current = false;
        setSubmitting(false);
      }
    },
    [authHeaders, startPolling, showMissionControl],
  );

  const stop = useCallback(async () => {
    const r = runRef.current;
    if (!r) return;
    try {
      const res = await fetch(`/api/agent-background?runId=${r.runId}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ status: "stopped" }),
      });
      if (!res.ok) throw new Error("Stop request failed");
      const result = await res.json() as { status?: string; progress?: unknown };
      if (runRef.current?.runId !== r.runId) return;
      if (missionRunOutcome(result.status, result.progress) && result.status) {
        // The PATCH persists the stop summary. Reload it through the usual finish path.
        await finishRun(result.status, null, null, result.progress);
      }
    } catch {
      toast.error("Could not confirm the stop. Check the live run status.");
    }
  }, [authHeaders, finishRun]);

  const regenerate = useCallback(() => {
    if (runRef.current) return;
    const lastUser = [...messagesRef.current]
      .reverse()
      .find((m) => m.role === "user" && m.id !== BG_MSG_ID);
    const text =
      (lastUser?.parts ?? []).flatMap((p) => p.type === "text" ? [p.text] : []).join("\n").trim();
    if (text) void sendMessage({ text });
  }, [sendMessage]);

  const DRAIN_LEASE_CLIENT_MS = 35_000; // must match the server's DRAIN_LEASE_MS

  /**
   * Reattach to a stalled run: ask the server for a fresh drain on the SAME
   * run record so the agent continues where it stopped — never restarts.
   */
  const resumeRun = useCallback(
    async (active: AnyPart) => {
      setError(null);
      try {
        const history = messagesRef.current.filter((m) => m.id !== BG_MSG_ID);
        const res = await fetch("/api/agent-background", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            ...getBodyRef.current(withoutDanglingToolCalls(history)),
            resumeRunId: String(active.id),
          }),
        });
        if (!res.ok) {
          const t = await res.text().catch(() => "");
          throw new Error(extractErrorMessage(t, res.status));
        }
        // The envelope arrives immediately; the server attached a fresh drain
        // to the existing run. Polling renders progress from the run record.
        await consumeRunStream(res, () => {
          startPolling({
            runId: String(active.id),
            prompt: String(active.prompt ?? ""),
            startedAt: new Date(active.created_at).getTime(),
          });
        });
        toast.info("The run paused while you were away — resuming where it left off.");
      } catch {
        // Resume didn't take (another drain may hold the lease): fall back to
        // watching. The stall watchdog surfaces a quiet run honestly.
        startPolling({
          runId: String(active.id),
          prompt: String(active.prompt ?? ""),
          startedAt: new Date(active.created_at).getTime(),
        });
      }
    },
    [authHeaders, startPolling],
  );

  /**
   * Self-heal a quiet run: the server-side drain died (platform killed the
   * request) but the run record is still "running". Re-fetch the record and
   * reattach a fresh drain — the agent continues where it stopped, like
   * Lovable/Replit. Returns true when a resume was attempted.
   */
  const selfHealQuietRun = useCallback(async (): Promise<boolean> => {
    const r = runRef.current;
    if (!r) return false;
    if (stallResumeAttemptsRef.current >= 2) return false; // never loop forever
    stallResumeAttemptsRef.current += 1;
    try {
      const res = await fetch(`/api/agent-background?runId=${r.runId}`, {
        headers: { Authorization: `Bearer ${tokenRef.current}` },
      });
      if (!res.ok) return false;
      const json = (await res.json()) as { run?: AnyPart };
      const run = json.run;
      if (run?.status !== "running") return false;
      // Keep watching the SAME run while the fresh drain is attempted.
      const claimedAt = Number(
        ((run.progress ?? {}) as Record<string, unknown>).drainClaimedAt ?? 0,
      );
      const drainAlive = claimedAt > 0 && Date.now() - claimedAt < DRAIN_LEASE_CLIENT_MS;
      if (!drainAlive) {
        await resumeRun(run);
        recordChangeRef.current = Date.now();
        stallReportedRef.current = false;
        return true;
      }
    } catch {
      /* fall through: honest stall error below */
    }
    return false;
  }, [resumeRun]);

    // Mount: token + history + resume any live run (user came back to the tab).
  useEffect(() => {
    let alive = true;
    mounted.current = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      tokenRef.current = session?.access_token ?? "";
    });
    setOutcome(null);
    setExecutionLog([]);
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      tokenRef.current = data.session?.access_token ?? "";
      await loadHistory();
      if (!alive) return;
      try {
        const res = await fetch(`/api/agent-background?projectId=${projectId}`, {
          headers: { Authorization: `Bearer ${tokenRef.current}` },
        });
        if (!res.ok) throw new Error("Could not load the server run.");
        const data2 = (await res.json()) as { runs?: AnyPart[] };
        const runs = (data2.runs ?? []) as AnyPart[];
        const latest = runs.find((item) => item.status === "running" && item.progress?.executor === "server") ?? runs[0];
        if (!latest || !alive) return;
        setOutcome(missionRunOutcome(latest.status, latest.progress));
        if (latest.status !== "running" && showMissionControl) {
          setExecutionLog(readExecutionLog(latest.progress?.executionLog));
        }
        if (latest.status === "failed" && latest.error) {
          // Honest: the run died while away. Show the error; the next send
          // starts fresh (history and files persist).
          setError(new Error(cleanErrorMessage(String(latest.error), "The run failed.")));
          // ...plus what it got done and what was left, when recorded.
          // The summary is appended only once: this effect runs on every
          // mount, and without the check a once-failed run greeted the
          // user with the same "Agent chat failed" message on every
          // return to the project.
          const s = (latest as { result_summary?: string }).result_summary;
          if (typeof s === "string" && s.trim()) {
            setMessages((prev) => {
              const alreadyShown = prev.some(
                (m) =>
                  m.role === "assistant" &&
                  Array.isArray(m.parts) &&
                  m.parts.some(
                    (p) =>
                      (p as { type?: string; text?: string }).type === "text" &&
                      typeof (p as { text?: string }).text === "string" &&
                      (p as { text: string }).text.trim() === s.trim(),
                  ),
              );
              if (alreadyShown) return prev;
              return [
                ...prev,
                {
                  id: `run-summary-${Date.now()}`,
                  role: "assistant",
                  parts: [{ type: "text", text: s }],
                } as UIMessage,
              ];
            });
          }
          return;
        }
        // A stopped run's summary is already a saved chat message.
        if (latest.status === "stopped") return;
        if (latest.status !== "running") return;
        const claimedAt = Number(
          ((latest.progress ?? {}) as Record<string, unknown>).drainClaimedAt ?? 0,
        );
        const drainAlive = claimedAt > 0 && Date.now() - claimedAt < DRAIN_LEASE_CLIENT_MS;
        if (latest.progress?.executor === "server" || drainAlive) {
          startPolling({
            runId: String(latest.id),
            prompt: String(latest.prompt ?? ""),
            serverWorker: latest.progress?.executor === "server",
            startedAt: new Date(latest.created_at).getTime(),
          });
        } else {
          // The drain died while the tab was closed (or the request was cut).
          // Reattach to the SAME run and continue — never restart from scratch.
          await resumeRun(latest);
        }
      } catch {
        if (alive) setConnectionIssue(true);
      } finally {
        if (alive) setHistoryLoaded(true);
      }
    })().catch(() => { if (alive) setConnectionIssue(true); });
    return () => {
      alive = false;
      mounted.current = false;
      subscription.unsubscribe();
      stopPolling();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // Flush a queued prompt after the previous run fully finished
  // (finishRun's history reload included — see the flag's comment).
  useEffect(() => {
    if (!flushQueued || run) return;
    setFlushQueued(false);
    const q = queuedPromptRef.current;
    if (!q) return;
    setQueued(null);
    void sendMessage(q);
  }, [flushQueued, run, sendMessage, setQueued]);

  return {
    messages,
    setMessages,
    sendMessage,
    regenerate,
    stop,
    status,
    error,
    activeRun: run,
    loadingReply,
    outcome,
    executionLog,
    connectionIssue,
    historyLoaded,
    loadHistory,
    busy,
    queuedPrompt: queuedPrompt?.text ?? null,
    clearQueuedPrompt,
  };
}
