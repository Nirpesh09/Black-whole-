// The workspace posts a task and observes its server-owned run record.
import { useCallback, useEffect, useRef, useState } from "react";
import type { UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { reportWatcherError } from "@/lib/watcher.functions";
import { watcherRoute, watcherMessage } from "@/lib/watcher-privacy";
import { sanitizeUserText } from "@/lib/ai-errors";
import { authFetch, rememberToken } from "@/lib/auth-fetch";
import { filesVersionChanged, newlyTouchedFiles } from "@/lib/agent-message-parts";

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
  return rows.map((r) => {
    const p = (r.parts ?? {}) as { ui?: AnyPart[] };
    const parts =
      Array.isArray(p.ui) && p.ui.length
        ? (scrubHistoryValue(p.ui) as AnyPart[])
        : [{ type: "text", text: scrubHistoryText(r.content ?? "") }];
    return { id: r.id, role: r.role === "user" ? "user" : "assistant", parts } as UIMessage;
  });
}

export type BgRunView = {
  runId: string;
  prompt: string;
  currentStep: string;
  startedAt: number;
};

export type BgStatus = "submitted" | "streaming" | "ready" | "error";

// Token holder lives outside React state so the poll loop always has it.
const tokenRef = { current: "" };

const POLL_MS = 2000;
const BG_MSG_ID = "__bg_run_progress__";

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
async function uploadProjectAsset(file: File, projectId: string): Promise<string | null> {
  try {
    const form = new FormData();
    form.append("file", file);
    form.append("projectId", projectId);
    const res = await authFetch("/api/project-assets", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenRef.current}` },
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

/** Read the run receipt. Progress is fetched separately from the run record. */
async function consumeRunStream(
  res: Response,
  onEnvelope: (envelope: { runId: string; resumed: boolean; queueAfter: boolean }) => void,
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
            onEnvelope({
              runId: evt.runId,
              resumed: evt.resumed === true,
              queueAfter: evt.queueAfter === true,
            });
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
  if (!envelopeSeen) throw new Error("The server did not accept this run. Please retry.");
}

export function useBackgroundChat(opts: {
  beforeSend?: (draft: { text: string; files?: FileList }) => boolean | Promise<boolean>;
  onAccepted?: () => void;
  projectId: string;
  /** Build the POST body for /api/agent-background from the message list. */
  getBody: (messages: UIMessage[]) => Record<string, unknown>;
  /**
   * Called (at most once per new file) when the drain's progress.filesTouched
   * grows — i.e. the agent just wrote a file. The workspace uses it to
   * refetch the project row and hydrate the saved preview_html mid-run.
   * The write_file scan in BuildChat can never fire for a background run
   * (the live message has no tool parts), so this poll-based signal is the
   * only mid-run preview refresh that actually works.
   */
  onFilesTouched?: () => void;
}) {
  const { projectId, getBody, onFilesTouched } = opts;
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [recovery, setRecovery] = useState<"checking" | "empty" | "existing" | "offline">(
    "checking",
  );
  const [historyLoaded, setHistoryLoaded] = useState(false);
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

  const pollTimer = useRef<number | null>(null);
  // Never-pause: consecutive immediate resumes for a server-"paused" run,
  // reset whenever the run record shows fresh progress.
  const beforeSend = useRef(opts.beforeSend);
  beforeSend.current = opts.beforeSend;
  const onAccepted = useRef(opts.onAccepted);
  onAccepted.current = opts.onAccepted;
  const getBodyRef = useRef(getBody);
  getBodyRef.current = getBody;
  // Last filesTouched snapshot seen by pollOnce, so a file written mid-run
  // fires onFilesTouched exactly once per new path.
  const filesTouchedRef = useRef<string[]>([]);
  // Last filesVersion seen by pollOnce. The drain bumps this counter on
  // EVERY file write — including a rewrite of a path already in the set —
  // so the preview refreshes for chunked rewrites of the same file, which
  // the path diff above can never see.
  const filesVersionRef = useRef<number>(0);
  const onFilesTouchedRef = useRef(onFilesTouched);
  onFilesTouchedRef.current = onFilesTouched;

  const status: BgStatus = error ? "error" : run ? "streaming" : "ready";
  const busy = run !== null;

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenRef.current}`,
    }),
    [],
  );

  // The access token expires (about an hour). A chat left open, or a phone
  // tab that was backgrounded, would keep sending the dead token and every
  // request came back 401 "Unauthorized" — and retrying re-sent the same dead
  // token. Re-read the live session (the SDK refreshes it when needed) right
  // before each request, so a send never goes out with a stale credential.
  const freshAuthHeaders = useCallback(async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const live = data.session?.access_token;
      if (live) tokenRef.current = live;
    } catch {
      /* fall back to the last known token */
    }
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenRef.current}`,
    };
  }, []);

  const finishingRef = useRef<string | null>(null);
  const loadHistory = useCallback(
    async (expectedRun?: string) => {
      const { data: rows, error } = await supabase
        .from("messages")
        .select("id, role, content, parts")
        .eq("project_id", projectId)
        .in("role", ["user", "assistant"])
        .order("created_at", { ascending: false });
      if (error || (expectedRun && runRef.current?.runId !== expectedRun)) {
        if (error) {
          setError(new Error("Could not refresh the conversation. Reconnect and retry."));
          setRecovery("offline");
        }
        return [];
      }
      const history = toUIMessages(((rows as HistoryRow[]) ?? []).reverse());
      setMessages(history);
      setHistoryLoaded(true);
      return history;
    },
    [projectId],
  );

  const stopPolling = useCallback(() => {
    if (pollTimer.current !== null) {
      window.clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  }, []);

  /** Render the run's live timeline as a synthetic assistant message. */
  const renderProgress = useCallback(
    (
      timeline: string[],
      reasoning?: string,
      tasks?: AnyPart[] | null,
      lastServerUpdateMs?: number,
      opening?: string,
      research?: AnyPart | null,
      updates?: unknown,
      offset?: unknown,
      action?: unknown,
    ) => {
      const text = timeline.join("\n");
      setMessages((prev) => {
        const idx = prev.findIndex((m) => m.id === BG_MSG_ID);
        // The model's real thinking rides along as a reasoning part so the
        // thinking pull-down renders it live (and after a tab-close resume).
        // The structured timeline rides along as a data part so the live
        // activity cards render every step as it happens, and the agent's real
        // task list rides along as a data-tasks part so the floating task
        // card above the prompt bar is always the live agent state.
        // The forced research findings ride along as a data-research part so
        // the Research block renders live with its real source URLs (or the
        // honest no-sources note) instead of staying invisible until reload.
        // The drain's record stamp rides along as a data-heartbeat part so
        // the live surface can say "last server update Ns ago" instead of
        // reading frozen during a quiet-but-alive stretch. The synthetic
        // message is cleared when the run ends, so this never lands in
        // persisted history.
        const parts: AnyPart[] = [];
        if (action === null || typeof action === "string")
          parts.push({ type: "data-live-action", data: { label: action } });
        if (reasoning && reasoning.trim()) parts.push({ type: "reasoning", text: reasoning });
        if (research && typeof research === "object")
          parts.push({ type: "data-research", data: research });
        if (opening?.trim()) parts.push({ type: "data-public-opening", data: { text: opening } });
        parts.push({
          type: "data-timeline",
          entries: [...timeline],
          updates: Array.isArray(updates) ? updates : [],
          offset: typeof offset === "number" ? offset : 0,
        });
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
    },
    [],
  );

  const clearProgressMessage = useCallback(() => {
    setMessages((prev) => prev.filter((m) => m.id !== BG_MSG_ID));
  }, []);

  const finishRun = useCallback(
    async (finalStatus: string, serverError?: string | null, summary?: string | null) => {
      stopPolling();
      const finishing = runRef.current?.runId;
      if (!finishing || finishingRef.current === finishing) return;
      finishingRef.current = finishing;
      const prior = new Set(messagesRef.current.map((m) => m.id));
      clearProgressMessage();
      if (finalStatus === "failed") {
        const msg = cleanErrorMessage(serverError || "The run failed.", "The run failed.");
        setError(new Error(msg));
        void reportWatcherError({
          data: {
            errorType: "agent_failure",
            message: watcherMessage(`Background agent run failed: ${msg}`),
            url: typeof window !== "undefined" ? watcherRoute(window.location.pathname) : "",
          },
        }).catch(() => {
          /* watcher reporting must never break chat */
        });
      } else {
        setError(null);
      }
      // The server persisted the real messages; reload (with a retry in case
      // onFinish's inserts land a beat after the stream closed).
      let freshReply = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        const history = await loadHistory(finishing);
        if (finishing !== runRef.current?.runId) return;
        const latest = history.at(-1);
        freshReply = latest?.role === "assistant" && !prior.has(latest.id);
        if (freshReply || attempt === 2) break;
        await new Promise((r) => setTimeout(r, 2000));
      }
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
      finishingRef.current = null;
      runRef.current = null;
      setRun(null);
      // Completed run + queued prompt: hand over to the flush effect.
      if (finalStatus === "completed" && queuedPromptRef.current) {
        if (freshReply) setFlushQueued(true);
        else toast.info("The latest reply hasn’t loaded. Your follow-up is still queued.");
      }
    },
    [projectId, loadHistory, stopPolling, clearProgressMessage],
  );

  const latestSnapshot = useRef(0);
  const pollOnce = useCallback(async () => {
    // Hidden tabs do not poll: a run left running for hours would otherwise
    // hit the server every 2 s for status nobody is reading. The interval
    // keeps ticking but does no work; the visibilitychange effect below
    // fires one fresh poll the moment the tab is visible again.
    if (typeof document !== "undefined" && document.hidden) return;
    const r = runRef.current;
    if (!r) return;
    let json: { run?: AnyPart };
    try {
      const res = await authFetch(`/api/agent-background?runId=${r.runId}`, {
        headers: { Authorization: `Bearer ${tokenRef.current}` },
      });
      if (!res.ok) return; // transient; try again next tick
      json = await res.json();
    } catch {
      return; // network blip; keep polling
    }
    const s = json.run;
    // A late response must never reanimate an interrupted or replaced run.
    if (!s || runRef.current?.runId !== r.runId || finishingRef.current === r.runId) return;
    const timeline: string[] = Array.isArray(s.timeline) ? s.timeline : [];
    // The drain accumulates the model's real thinking on progress.reasoning.
    const progress = (s.progress ?? {}) as Record<string, unknown>;
    const stamp = Math.max(
      Date.parse(String(s.updated_at ?? "")) || 0,
      Number(progress.drainClaimedAt) || 0,
    );
    if (s.status === "running" && stamp && stamp < latestSnapshot.current) return;
    latestSnapshot.current = stamp;
    const reasoning = typeof progress.reasoning === "string" ? progress.reasoning : "";
    const research = (progress.research ?? null) as AnyPart | null;
    const runTasks = Array.isArray(progress.tasks) ? (progress.tasks as AnyPart[]) : null;
    // Mid-run preview refresh: the drain records every file it writes in
    // progress.filesTouched on each flush, and this poll already fetches
    // it every 2s. A new path means preview_html was just saved — tell the
    // workspace to refetch the project row so the Preview tab renders the
    // file while the run is still live, instead of waiting for run end.
    // A rewrite of the SAME file never adds a path, so the path diff alone
    // leaves the preview stuck at the first chunk (a bare shell, blank
    // white) for a run that builds index.html in pieces. The drain also
    // bumps progress.filesVersion on every write; a forward move there
    // refreshes too, so each chunk lands in the preview.
    const touched = newlyTouchedFiles(filesTouchedRef.current, progress.filesTouched);
    const versionBumped = filesVersionChanged(filesVersionRef.current, progress.filesVersion);
    if (touched.length) {
      filesTouchedRef.current = [...filesTouchedRef.current, ...touched];
    }
    if (typeof progress.filesVersion === "number" && Number.isFinite(progress.filesVersion)) {
      filesVersionRef.current = progress.filesVersion;
    }
    if (touched.length || versionBumped) {
      onFilesTouchedRef.current?.();
    }
    setRun((prev) =>
      prev ? { ...prev, currentStep: String(s.current_step ?? prev.currentStep) } : prev,
    );
    renderProgress(
      timeline,
      reasoning,
      runTasks,
      stamp > 0 ? stamp : undefined,
      typeof progress.publicOpening === "string" ? progress.publicOpening : undefined,
      research,
      progress.publicUpdates,
      progress.timelineOffset,
      s.status === "running" ? progress.liveAction : null,
    );

    if (s.status === "completed" || s.status === "failed" || s.status === "stopped") {
      await finishRun(
        s.status,
        s.error ?? null,
        (s as { result_summary?: string }).result_summary ?? null,
      );
    }
  }, [renderProgress, finishRun]);

  const startPolling = useCallback(
    (init: { runId: string; prompt: string; startedAt: number }) => {
      const next = { ...init, currentStep: "Starting…" };
      finishingRef.current = null;
      runRef.current = next;
      latestSnapshot.current = 0;
      setRun(next);
      renderProgress([]);
      // A new run starts with an empty file set: reset the touched
      // snapshot so files this run re-writes still fire onFilesTouched.
      // Reset the write counter baseline too, so the first write of the
      // new run (version 1 > 0) refreshes the preview.
      filesTouchedRef.current = [];
      filesVersionRef.current = 0;
      stopPolling();
      pollTimer.current = window.setInterval(() => {
        void pollOnce();
      }, POLL_MS);
      void pollOnce();
    },
    [pollOnce, renderProgress, stopPolling],
  );

  // Hidden tabs skip polls (see pollOnce); resume immediately on return so
  // the timeline is fresh without waiting for the next 2 s tick.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void pollOnce();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [pollOnce]);

  /**
   * Start a run on an already-built message list (no append). Shared by a
   * fresh send (which appends first) and by regenerate/Retry (which must
   * NOT append — the prompt is already the last user message, and
   * appending it again is exactly how "Retry run" duplicated the prompt
   * in chat).
   */
  const startingRef = useRef<symbol | null>(null);
  const startRun = useCallback(
    async (next: UIMessage[], prompt: string, draft?: QueuedPrompt) => {
      setError(null);
      try {
        const res = await authFetch("/api/agent-background", {
          method: "POST",
          headers: await freshAuthHeaders(),
          body: JSON.stringify(getBodyRef.current(withoutDanglingToolCalls(next.slice(-60)))),
        });
        if (!res.ok) {
          const t = await res.text().catch(() => "");
          if (res.status === 401) {
            throw new Error(
              "Your session expired, so the agent could not start. Reload the page and send again — nothing in this project was lost.",
            );
          }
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
        await consumeRunStream(res, (envelope) => {
          // Another tab can win the start race. A different prompt was never
          // accepted by the server, so preserve it across the history reload.
          if (envelope.queueAfter && draft && !queuedPromptRef.current) {
            setQueued(draft);
            toast.info("A run is already active. Your follow-up is queued.");
          } else if (envelope.resumed)
            toast.info("The agent is already working — watching the live run.");
          startingRef.current = null;
          startPolling({ runId: envelope.runId, prompt, startedAt: Date.now() });
          if (!envelope.resumed) onAccepted.current?.();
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
        void reportWatcherError({
          data: {
            errorType: "agent_failure",
            message: watcherMessage(`Could not start background agent run: ${msg}`),
            url: typeof window !== "undefined" ? watcherRoute(window.location.pathname) : "",
          },
        }).catch(() => {
          /* watcher reporting must never break chat */
        });
        return;
      }
    },
    [startPolling, freshAuthHeaders, projectId, setQueued],
  );

  const sendMessage = useCallback(
    async ({
      text,
      files,
      displayText,
    }: {
      text: string;
      files?: FileList;
      displayText?: string;
    }) => {
      if (runRef.current || startingRef.current) {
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
      const starting = Symbol();
      startingRef.current = starting;
      try {
        if (beforeSend.current) {
          const allowed = beforeSend.current({ text, files });
          if (!(typeof allowed === "boolean" ? allowed : await allowed)) return;
        }
        setError(null);

        const parts: AnyPart[] = [{ type: "text", text }];
        if (files && files.length > 0) {
          for (const f of Array.from(files)) {
            try {
              // Images go to durable storage first: a stable URL the model
              // must use verbatim (see the USER ASSETS rule in build-chat's
              // system prompt). Anything else, or any upload failure, keeps
              // the old data-URL path — sending is never blocked.
              const durableUrl = f.type.startsWith("image/")
                ? await uploadProjectAsset(f, projectId)
                : null;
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
          id: `user-${Date.now()}`,
          role: "user",
          parts: displayText
            ? [...parts, { type: "data-display-text", data: { text: displayText } } as AnyPart]
            : parts,
        } as UIMessage;
        const next = [...messagesRef.current.filter((m) => m.id !== BG_MSG_ID), userMsg];
        setMessages(next);
        await startRun(next, text, { text, files, displayText });
      } finally {
        if (startingRef.current === starting) startingRef.current = null;
      }
    },
    [startRun],
  );

  const stop = useCallback(async () => {
    const r = runRef.current;
    runRef.current = null;
    stopPolling();
    setRun(null);
    clearProgressMessage();
    if (r) {
      let stoppedSummary: string | null = null;
      try {
        const res = await authFetch(`/api/agent-background?runId=${r.runId}`, {
          method: "PATCH",
          headers: await freshAuthHeaders(),
          body: JSON.stringify({ status: "stopped" }),
        });
        const j = (await res.json().catch(() => null)) as { summary?: string } | null;
        if (j && typeof j.summary === "string" && j.summary.trim()) {
          stoppedSummary = j.summary;
        }
      } catch {
        /* noop */
      }
      // The PATCH saved the summary as a chat message; history shows it once.
      void stoppedSummary;
      await loadHistory();
    }
  }, [authHeaders, loadHistory, stopPolling, clearProgressMessage]);

  const regenerate = useCallback(() => {
    if (runRef.current || startingRef.current) return;
    const msgs = messagesRef.current;
    const lastUser = [...msgs].reverse().find((m) => m.role === "user" && m.id !== BG_MSG_ID);
    const text = (lastUser?.parts ?? [])
      .flatMap((p) => (p.type === "text" ? [p.text] : []))
      .join("\n")
      .trim();
    if (!text) return;
    // The prompt is already in history — resume the run from it, never
    // append it again. The old code only resumed when the LAST message
    // was the user message; after a failed run the last message is the
    // assistant's error message, so it fell through to sendMessage and
    // appended a second identical user bubble (and the server persisted
    // it — a fresh `user-` id passes the dedupe check). That is exactly
    // how "Retry run" duplicated the prompt in the 2026-12-05 Max
    // re-test, even though the first send showed it once.
    if (!lastUser) return;
    const starting = Symbol();
    startingRef.current = starting;
    void startRun(
      msgs.slice(0, msgs.indexOf(lastUser) + 1).filter((m) => m.id !== BG_MSG_ID),
      text,
    ).finally(() => {
      if (startingRef.current === starting) startingRef.current = null;
    });
  }, [startRun]);

  // Keep the module-level token in step with Supabase's own refresh, so the
  // poll loop uses the refreshed credential.
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) {
        tokenRef.current = session.access_token;
        rememberToken(session.access_token);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // On return, load history and observe the same run.
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      tokenRef.current = data.session?.access_token ?? "";
      rememberToken(tokenRef.current);
      await loadHistory();
      if (!alive) return;
      try {
        const res = await authFetch(`/api/agent-background?projectId=${projectId}`, {
          headers: { Authorization: `Bearer ${tokenRef.current}` },
        });
        if (!res.ok) throw new Error("Could not check for active builds.");
        const data2 = (await res.json()) as { runs?: AnyPart[] };
        const runs = (data2.runs ?? []) as AnyPart[];
        const latest = runs.find((candidate) => candidate.status === "running") ?? runs[0];
        if (!alive) return;
        setRecovery(latest ? "existing" : "empty");
        if (!latest) return;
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
        startPolling({
          runId: String(latest.id),
          prompt: String(latest.prompt ?? ""),
          startedAt: new Date(latest.created_at).getTime(),
        });
      } catch {
        if (alive) setRecovery("offline");
      }
    })().catch(() => {
      if (alive) setRecovery("offline");
    });
    return () => {
      alive = false;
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
    historyLoaded,
    recovery,
    loadHistory,
    busy,
    queuedPrompt: queuedPrompt?.text ?? null,
    clearQueuedPrompt,
  };
}
