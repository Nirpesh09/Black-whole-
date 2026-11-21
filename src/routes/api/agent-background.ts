import { readExecutionLog, recordExecutionEvent } from "@/lib/execution-log";
import { isApprovalPlanResult } from "@/lib/mission-run-state";
import { latestAgentPhase } from "@/lib/agent-phase";
import type { TeamReview } from "@/lib/normal-agent-team";
import { getSkill, NORMAL_SKILLBOOK } from "@/lib/agent-skillbook";
import { isOsBuild } from "@/lib/os-mode";
import { readFailedChecks, MAX_FAILED_CHECKS } from "@/lib/agent-repair-budget";
// Background agent runs: the agent works server-side while the client polls.
//
// How it works:
//   POST /api/agent-background  -> creates an agent_runs record (or resumes a
//      stalled one), then returns an SSE stream whose first line carries
//      { runId }. The stream stays open for the whole run and the drain runs
//      INSIDE the POST request: Lovable kills work that is merely void-ed
//      after the handler returns, so the open response is what keeps the
//      server-side drain alive. Progress is flushed to agent_runs; the poll
//      path renders from agent_runs alone.
//   GET  /api/agent-background?runId=...        -> run status + timeline
//   GET  /api/agent-background?projectId=...   -> recent runs (for resume)
//   PATCH /api/agent-background?runId=...      -> { status: "stopped" }
//
// Resuming (the important part): the drain holds a lease
// (progress.drainId, refreshed every few seconds). If the tab closes and the
// platform tears the request down, the lease goes stale but the run stays
// "running" — paused, not failed. The next request (the user returning, or a
// new prompt) attaches a FRESH drain to the SAME run record, and the agent
// continues from the persisted timeline instead of starting over. A run stops
// only when the agent finishes it (completed), errors (failed), or the user
// stops it.
//
// How the run stays alive with no tab open: every drain spawns a successor
// request (wait mode) that waits for the drain's lease to go stale, then
// takes over and spawns its own successor — a self-perpetuating chain capped
// at MAX_CHAIN_HOPS — and the 2-min guardian tick re-attaches a drain to any
// run whose chain was cut (deploy, eviction). Honest limit: there is still no
// job runner outside the request lifecycle, so if the chain is cut AND the
// guardian cannot reach the run, it waits, paused, for the next drain.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { err, readJsonBody } from "@/lib/api";
import {
  createAgentRun,
  updateAgentRun,
  updateRunningAgentRun,
  getAgentRun,
  getActiveRun,
  listProjectRuns,
  markStaleRunsFailed,
  agentRunsDb,
  formatProgressSummary,
  formatFinalSummary,
} from "@/lib/agent-runs.server";
import { studioRunId } from "@/lib/studio-turn";
import { sanitizeUserText } from "@/lib/ai-errors";
import { derivedGuardianSecret, guardianSecretOk } from "@/lib/guardian-auth.server";
import { classifyRoute, ROUTE_PRICES } from "@/lib/ai-router.server";
import { isFableModelId } from "@/lib/fable-models";
import {
  reserveRunCredits,
  settleRunCredits,
  refundRunCredits,
  CLASS_LEDGER_REASONS,
} from "@/lib/credits.server";
import { meterRunUsage } from "@/lib/usage-meter.server";

/** True for strings carrying the legacy pre-redesign error format, which
 *  embedded the serving backend and internal secret names. Only strings
 *  matching this signature are rewritten on read — code and labels are
 *  never touched. */
function isLegacyErrorText(s: string): boolean {
  return (
    s.includes("(model:") ||
    s.includes("AI gateway") ||
    s.includes("LOVABLE_API_KEY") ||
    s.includes("needs to be re-issued")
  );
}

function scrubLegacyErrors(value: unknown): unknown {
  if (typeof value === "string") {
    return isLegacyErrorText(value) ? sanitizeUserText(value, 500) : value;
  }
  if (Array.isArray(value)) return value.map(scrubLegacyErrors);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = scrubLegacyErrors(v);
    }
    return out;
  }
  return value;
}

/** Run rows sent to the client never carry the model/mode that served them,
 *  and stored pre-redesign error text inside progress is scrubbed on read. */
function publicRun<T extends { model?: string | null; progress?: unknown }>(
  run: T,
): Omit<T, "model"> {
  const { model: _model, ...rest } = run;
  if (rest.progress !== undefined) {
    const progress = scrubLegacyErrors(rest.progress);
    if (progress && typeof progress === "object") {
      const fields = progress as Record<string, unknown>;
      delete fields.drainId;
      if (fields.turnHistory || fields.executor === "server") delete fields.reasoning;
    }
    (rest as { progress?: unknown }).progress = progress;
  }
  return rest;
}

const bgBodySchema = z.object({
  messages: z.array(z.unknown()).optional(),
  projectId: z.string().min(1).max(100),
  model: z.string().max(200).optional(),
  powerMode: z.boolean().optional(),
  mode: z.enum(["build", "plan"]).optional(),
  reasoning: z.enum(["standard", "deep", "expert"]).optional(),
  isGame: z.boolean().optional(),
  buildKind: z.enum(["os"]).optional(),
  normalBuilder: z.boolean().optional(),
  normalWorkspace: z.boolean().optional(),
  turnId: z.string().uuid().optional(),
  agentTeam: z.boolean().optional(),
  /** Live preview errors at send time; validated again by build-chat. */
  previewErrors: z.array(z.unknown()).max(12).optional(),
  /** Resume a stalled run instead of starting a new one. */
  resumeRunId: z.string().uuid().optional(),
});

/**
 * Run guardian — lets a run continue while the user is away.
 *
 * The drain normally lives inside the user's SSE request; when the tab
 * closes, the platform tears the request down and the run stalls (lease
 * goes stale). A small always-on guardian (the user's own VM, every ~2 min)
 * finds stalled runs and re-attaches a drain to them, so the agent works
 * continuously — like an assistant that keeps working while you're away —
 * and only stops when the work is really done (completed / failed / stopped).
 *
 * Trust: a shared secret (AGENT_GUARDIAN_SECRET, Lovable secret + VM file).
 * The guardian never sees user credentials: the drain calls build-chat with
 * the guardian secret + run id, and build-chat verifies both against the
 * run record (service role) before acting as the run's owner. Every query
 * in build-chat is explicitly scoped by userId/projectId, so no RLS
 * bypass can leak another user's data.
 */


/**
 * Hard cap on chained successor requests per run (hop ~9 min each).
 * 160 hops ≈ 24 h of chained keeping, matching the 24 h window after which
 * markStaleRunsFailed gives up on a silent run. The guardian's 2-min tick
 * keeps resuming the run even after the chain is exhausted.
 */
const MAX_CHAIN_HOPS = 160;

/**
 * Spawn the run's next keeper request BEFORE this one can die.
 *
 * The platform only keeps server work alive inside an open request, so a run
 * that must survive a closed tab needs a request that is not the user's. This
 * fires a server-to-server request to the same endpoint in `wait` mode: it
 * sits quietly until this request's drain lease goes stale, then takes over
 * the run and spawns its own successor. The chain ends by itself the moment
 * the run is completed, failed or stopped, and is capped at MAX_CHAIN_HOPS.
 *
 * Returns a promise that resolves once the successor request has been issued
 * (fetch called) — or false when no successor will be spawned. Callers that
 * end their own request right after spawning (the wait=1 waiter handing the
 * watch on) MUST await this: void-ed work is killed once the handler returns,
 * so the fetch has to be on the wire first. The response body is held open in
 * the background afterwards; the server-side waiter runs independently from
 * the moment the request arrives.
 */
function spawnSuccessor(opts: { runId: string; origin: string }): Promise<boolean> {
  let resolveIssued!: (v: boolean) => void;
  const issued = new Promise<boolean>((r) => {
    resolveIssued = r;
  });
  void (async () => {
    let issuedDone = false;
    const resolveOnce = (v: boolean) => {
      if (!issuedDone) {
        issuedDone = true;
        resolveIssued(v);
      }
    };
    try {
      const secret = await derivedGuardianSecret();
      if (!secret) return resolveOnce(false);
      const run = await getAgentRun(opts.runId).catch(() => null);
      const progress = (run?.progress ?? {}) as Record<string, unknown>;
      const hops = Number(progress.chainHops ?? 0);
      if (!run || run.status !== "running" || hops >= MAX_CHAIN_HOPS) return resolveOnce(false);
      await updateAgentRun(opts.runId, {
        progress: { ...progress, chainHops: hops + 1 },
      }).catch(() => null);
      // The issue itself is retried: a deploy or 500 can drop one attempt,
      // and a single dropped hop used to end the chain silently.
      let res: Response | null = null;
      for (let attempt = 0; attempt < 3 && !res; attempt++) {
        try {
          const p = fetch(`${opts.origin}/api/agent-background?wait=1`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-guardian-secret": secret,
            },
            body: JSON.stringify({ runId: opts.runId }),
          });
          // The request is on the wire as soon as fetch() is called.
          resolveOnce(true);
          res = await p;
          if (!res.ok) throw new Error(`wait=1 http_${res.status}`);
        } catch {
          res = null;
          if (attempt < 2) await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
        }
      }
      if (!res) return resolveOnce(false);
      // Hold the response open: this request IS the run's execution context.
      if (res.body) {
        const reader = res.body.getReader();
        for (;;) {
          const { done } = await reader.read();
          if (done) break;
        }
      }
    } catch {
      /* best-effort: a failed successor never affects the live run */
      resolveOnce(false);
    }
  })();
  return issued;
}

/** Runs stuck with no live drain: status running + stale lease. */
async function listGuardianStaleRuns(): Promise<Array<{ id: string }>> {
  try {
    const { data } = await agentRunsDb()
      .from("agent_runs")
      .select("id, progress")
      .eq("status", "running")
      .order("updated_at", { ascending: true })
      .limit(50);
    return (data ?? []).filter((r) => r.progress?.executor !== "server" && !drainLeaseAlive(r)).map((r) => ({ id: r.id as string }));
  } catch {
    return [];
  }
}

/**
 * Drain lease: only one drain may work a run at a time. A live drain
 * heartbeats the run record (progress.drainClaimedAt) at least every ~20s
 * (build-chat's data-ping keeps the SSE moving); a claim older than this
 * means the drain is gone and the run may be resumed by a fresh drain.
 */
// How long a drain's heartbeat stays valid. Every flush refreshes it (≥1.5s
// while the agent works), so a short lease is safe and means a run whose tab
// died is picked up in seconds instead of a minute and a half. This is what
// makes resuming feel instant rather than "eventually".
const DRAIN_LEASE_MS = 35_000;
/** Cap for the accumulated reasoning text kept on the run record. */
const MAX_REASONING_CHARS = 24_000;

/**
 * Try to claim the drain lease for a run. Returns the drain id when this
 * caller won the lease, null when another drain holds it (or the run is not
 * running). With verify=true the claim is re-checked after a short delay so
 * two simultaneous resumers cannot both start draining.
 */
async function tryClaimDrain(runId: string, verify: boolean): Promise<string | null> {
  const drainId = crypto.randomUUID();
  const run = await getAgentRun(runId).catch(() => null);
  if (!run || run.status !== "running") return null;
  const prev = (run.progress ?? {}) as Record<string, unknown>;
  const claimedAt = typeof prev.drainClaimedAt === "number" ? prev.drainClaimedAt : 0;
  if (prev.drainId && Date.now() - claimedAt < DRAIN_LEASE_MS) return null;
  const claimed = await updateRunningAgentRun(runId, {
    progress: { ...prev, drainId, drainClaimedAt: Date.now() },
    current_step: run.current_step ?? "Starting…",
  }, { updatedAt: run.updated_at }).catch(() => false);
  if (!claimed) return null;
  if (verify) {
    await new Promise((r) => setTimeout(r, 1500));
    const recheck = await getAgentRun(runId).catch(() => null);
    const rp = (recheck?.progress ?? {}) as Record<string, unknown>;
    if (recheck?.status !== "running" || rp.drainId !== drainId) return null;
  }
  return drainId;
}

/** True when the run's drain lease is currently held by a live drain. */
function drainLeaseAlive(run: { progress?: unknown } | null): boolean {
  const p = (run?.progress ?? {}) as Record<string, unknown>;
  const claimedAt = typeof p.drainClaimedAt === "number" ? p.drainClaimedAt : 0;
  return !!p.drainId && Date.now() - claimedAt < DRAIN_LEASE_MS;
}

/**
 * Build the "continue, don't restart" preamble from a stalled run's timeline.
 * The agent sees what was already accomplished and picks up where it stopped.
 */
function resumePreamble(timeline: string[]): string {
  const bullets = timeline
    .filter((l) => l && !l.startsWith("▶ Resumed"))
    .slice(-30)
    .map((l) => `• ${l.slice(0, 200)}`)
    .join("\n");
  return (
    `[Continuing an interrupted run — do not start over and do not redo completed steps. ` +
    `What had already been accomplished:\n${bullets}\n` +
    `First verify the current state of the project files, then continue the work from where it stopped. ` +
    `If the latest user message gives a new instruction, follow it in the context of what is already built.]`
  );
}

function getOrigin(request: Request): string {
  const proto =
    request.headers.get("x-forwarded-proto") ??
    (() => {
      try {
        return new URL(request.url).protocol.replace(":", "") || "https";
      } catch {
        return "https";
      }
    })();
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "localhost";
  return `${proto}://${host}`;
}

function extractPromptText(messages: unknown[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i] as { role?: string; parts?: Array<{ type?: string; text?: string }> };
    if (m?.role !== "user") continue;
    const t = (m.parts ?? []).find((p) => p?.type === "text" && p.text?.trim());
    if (t?.text) return t.text;
  }
  return "(empty prompt)";
}

/** Map a UIMessageStream SSE event to a human-readable timeline line. */
function mapStreamEvent(
  evt: {
    type?: string;
    data?: unknown;
    toolName?: string;
    input?: unknown;
  },
  toolCallNames: Map<string, string>,
): string | null {
  const t = evt?.type;
  if (!t) return null;
  const d = (evt.data ?? {}) as Record<string, unknown>;
  switch (t) {
    case "data-classify":
      return `✓ Understood: ${String(d.label ?? d.intent ?? "working")}`;
    case "data-summary": {
      const files = Number(d.added ?? 0) + Number(d.modified ?? 0) + Number(d.removed ?? 0);
      const cmds = Number(d.commandsRun ?? 0);
      return `✓ Finished — ${files} file${files === 1 ? "" : "s"} changed · ${cmds} command${cmds === 1 ? "" : "s"}`;
    }
    case "data-own-model":
      return "✓ Answered with your own model";
    case "data-machine": {
      const cmds = ((d.commands as unknown[]) ?? []).length;
      return cmds > 0
        ? `✓ Ran ${cmds} command${cmds === 1 ? "" : "s"} on the project machine`
        : null;
    }
    case "data-ping":
      return null; // heartbeat only
    case "data-tool-repair":
      return `⚠ ${(d as { tool?: string }).tool ?? "Tool"} call rejected — the agent is self-repairing and retrying`;
    case "data-run-error":
      return `⚠ ${sanitizeUserText(String((d as { message?: string }).message ?? "The run hit an error"), 160)}`;
    case "data-run-retry":
      return `↻ ${sanitizeUserText(String((d as { message?: string }).message ?? "The AI service is busy"), 120)} — retrying from where it stopped`;
    case "tool-input-available":
      return `→ ${formatTool(String(evt.toolName ?? "tool"), evt.input)}`;
    case "tool-output-available":
      return formatToolDone(String(evt.toolName ?? "tool"));
    case "tool-output-error": {
      const e = (evt as { toolCallId?: string; errorText?: string }) ?? {};
      const name = (e.toolCallId ? toolCallNames.get(e.toolCallId) : null) ?? "Tool";
      return `⚠ ${name} failed — ${sanitizeUserText(String(e.errorText ?? "unknown error"), 160)}`;
    }
    case "tool-output-denied":
      return "⚠ Tool call rejected by policy";
    default:
      return null;
  }
}

function formatTool(name: string, input: unknown): string {
  const inp = (input ?? {}) as Record<string, unknown>;
  const path = typeof inp.path === "string" ? inp.path : null;
  switch (name) {
    case "build_website":
      return "Building the site…";
    case "apply_patch":
      return path ? `Editing ${path}…` : "Applying edits…";
    case "write_file":
      return path ? `Writing ${path}…` : "Writing files…";
    case "read_file":
    case "project_map":
      return "Reading project files…";
    case "search_code":
    case "find_references":
      return "Searching the codebase…";
    case "update_tasks":
      return "Updating the task list…";
    case "review_brief":
      return "Reviewing the brief…";
    case "tavily_search":
    case "web_search":
      return "Researching…";
    case "browse_page":
      return "Reading a web page…";
    case "manage_secret":
      return "Managing secrets…";
    case "manage_config":
      return "Managing configuration…";
    case "check_database":
      return "Checking the database…";
    case "run_security_scan":
      return "Running a security scan…";
    default:
      return `Running ${name}…`;
  }
}

/** Past-tense completion line per tool — the "done" side of formatTool. */
function formatToolDone(name: string): string {
  switch (name) {
    case "build_website":
      return "✓ Site built — files ready";
    case "apply_patch":
      return "✓ Edits applied";
    case "write_file":
      return "✓ Files written";
    case "read_file":
    case "project_map":
      return "✓ Project files read";
    case "search_code":
    case "find_references":
      return "✓ Codebase searched";
    case "update_tasks":
      return "✓ Task list updated";
    case "review_brief":
      return "✓ Brief reviewed";
    case "tavily_search":
    case "web_search":
      return "✓ Research done";
    case "browse_page":
      return "✓ Page read";
    case "manage_secret":
      return "✓ Secrets updated";
    case "manage_config":
      return "✓ Config updated";
    case "check_database":
      return "✓ Database checked";
    case "run_security_scan":
      return "✓ Security scan done";
    default:
      return `✓ ${String(name || "tool").replace(/_/g, " ")} done`;
  }
}

type DrainOpts = {
  runId: string;
  body: unknown;
  cookie: string | null;
  authorization: string | null;
  /** Guardian service auth: verified by build-chat against the run record. */
  guardianSecret?: string;
  origin: string;
  /** Live mirror of timeline lines into the SSE response (optional). */
  onLine?: (line: string) => void;
  /** Resume: previous timeline, used for the continue preamble and seeding. */
  resumeTimeline?: string[];
  /** Fresh runs have no lease contender — skip the re-verify delay. */
  skipLeaseVerify?: boolean;
};

/** Max extra agent turns the drain sends when the task is still unfinished. */
const MAX_CONTINUATION_ROUNDS = 3;
/**
 * Max total continuation nudges for a run across ALL drains (persisted in
 * progress.totalNudges). The guardian keeps re-attaching, so without a
 * global cap a run the agent can never finish would burn credits forever.
 * 6 nudges; then the run fails honestly.
 */
const MAX_TOTAL_NUDGES = 6;

/**
 * A temporary provider failure (busy pool, timeout, dropped stream) is retried
 * from the last checkpoint with backoff instead of failing the run. Only a
 * failure that survives this many retries is reported as a real failure.
 */
const MAX_TRANSIENT_RETRIES = 10;
/** Backoff between transient retries (ms), last value repeats. */
const TRANSIENT_BACKOFF_MS = [2_000, 5_000, 10_000, 20_000, 30_000];

/**
 * The nudge that keeps a run going until the task is REALLY done: when the
 * agent stops without completing (e.g. it analyses but never builds), the
 * drain sends one more turn with this preamble and the freshly persisted
 * conversation — the agent continues its own work instead of the user
 * having to re-prompt (the Lovable/Replit behaviour).
 */
const CONTINUE_PREAMBLE = `Continue the task you were given. You stopped before completing it — pick up exactly where you left off in the conversation above and finish everything: act on your analysis, complete the build, verify it, and summarize what you did. Do not restart from scratch and do not repeat work that is already done. If everything requested is genuinely already complete, say so plainly.`;

/** Load the freshly persisted conversation from the messages table. */
async function loadFreshHistory(projectId: string, userId: string): Promise<unknown[]> {
  const { data, error } = await agentRunsDb()
    .from("messages")
    .select("id, role, content, parts")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .in("role", ["user", "assistant"])
    .order("created_at", { ascending: false })
    .limit(199);
  if (error) throw new Error(`loadFreshHistory: ${error.message}`);
  const rows = (data ?? []) as {
    id: string;
    role: string;
    content: string | null;
    parts: unknown;
  }[];
  return rows.reverse().map((r) => {
    const p = (r.parts ?? {}) as { ui?: unknown[] };
    const parts =
      Array.isArray(p.ui) && p.ui.length ? p.ui : [{ type: "text", text: r.content ?? "" }];
    return { id: r.id, role: r.role === "user" ? "user" : "assistant", parts };
  });
}

/**
 * Open the real agent stream server-to-server and drain it, writing progress
 * to agent_runs. The drain holds a lease (progress.drainId): if the tab
 * closes and the request dies with it, the lease goes stale and a later
 * request resumes the SAME run — the work continues, never restarts.
 */
async function drainAgentStream(opts: DrainOpts): Promise<void> {
  const { runId, origin } = opts;

  // Claim the drain lease first. If another drain holds it (two tabs
  // resuming at once), exit quietly — the run record is the source of truth.
  const drainId = await tryClaimDrain(runId, !opts.skipLeaseVerify);
  if (!drainId) return;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "x-bg-agent-run-id": runId,
    "x-bg-agent-drain-id": drainId,
  };
  if (opts.cookie) headers["cookie"] = opts.cookie;
  if (opts.authorization) headers["authorization"] = opts.authorization;
  if (opts.guardianSecret) {
    headers["x-guardian-secret"] = opts.guardianSecret;
    headers["x-guardian-run-id"] = opts.runId;
  }

  /** Task list from the last data-tasks event (for plan + done/left summaries). */
  let prevTasks: Array<{ id?: string; title: string; status: string }> = [];
  /** Set once the plan line is pushed (never re-pushed on resume). */
  let planPushed = (opts.resumeTimeline?.length ?? 0) > 0;
  /** Unique file paths the agent started writing/editing (for done/left summaries). */
  const filesTouched = new Set<string>();
  /** Trimmed copy of the latest data-summary payload (for the final summary). */
  let lastSummary: Record<string, unknown> | null = null;
  /** Set when a status check finds the run no longer "running" (user stopped it). */
  let runStopped = false;
  let lastStatusCheck = 0;

  const progress: Record<string, unknown> = { drainId, drainClaimedAt: Date.now() };
  // On resume, keep the previous run's progress fields (e.g. reasoning so far).
  try {
    const existing = await getAgentRun(runId);
    Object.assign(progress, (existing?.progress ?? {}) as Record<string, unknown>);
    progress.drainId = drainId;
    progress.drainClaimedAt = Date.now();
  } catch {
    /* best-effort */
  }
  const requestBody = opts.body as Record<string, unknown> | undefined;
  const logTools = requestBody?.isGame !== true && requestBody?.buildKind !== "os";
  if (progress.logTools === undefined) progress.logTools = logTools;
  let executionLog = readExecutionLog(progress.executionLog);
  if (progress.logTools === true) progress.executionLog = executionLog;
  const normalBuilder = progress.normalBuilder === true || requestBody?.normalBuilder === true;
  const normalWorkspace = normalBuilder || requestBody?.normalWorkspace === true || progress.executor === "server";
  const retryLimit = normalWorkspace ? 2 : MAX_TRANSIENT_RETRIES;
  if (normalBuilder) progress.normalBuilder = true;
  const requestedMode = requestBody?.mode;
  const mode = progress.requestMode === "plan" || progress.requestMode === "build"
    ? progress.requestMode
    : requestedMode ?? (normalBuilder ? "build" : undefined);
  if (mode === "plan" || mode === "build") progress.requestMode = mode;
  if (progress.agentTeam === undefined) progress.agentTeam = requestBody?.agentTeam === true;
  // Seed the task/file baselines from the restored record so resume diffs
  // report only genuinely new transitions, not the whole old task list.
  if (Array.isArray(progress.tasks)) {
    prevTasks = (progress.tasks as Array<{ id?: unknown; title?: unknown; status?: unknown }>)
      .filter((t) => typeof t.title === "string")
      .map((t) => ({ id: typeof t.id === "string" ? t.id : undefined, title: t.title as string, status: String(t.status ?? "") }));
  }
  if (Array.isArray(progress.filesTouched)) {
    for (const f of progress.filesTouched) if (typeof f === "string") filesTouched.add(f);
  }

  const timeline: string[] = opts.resumeTimeline?.length
    ? [...opts.resumeTimeline.slice(-80), "▶ Resumed — continuing where it left off"]
    : ["▶ Agent started — working in background"];
  let reasoningText = typeof progress.reasoning === "string" ? (progress.reasoning as string) : "";
  let currentStep = opts.resumeTimeline?.length ? "Resuming…" : "Starting…";
  let lastFlush = 0;
  let sawSummary = false;
  /** build-chat's own-model branch served this round's answer. */
  let ownModelServed = false;
  /** Shape of the latest data-summary: files changed + commands run. */
  let summaryFiles = 0;
  let summaryCommands = 0;
  let runError: string | null = null;
  /** Temporary failure that ended the round — retryable, never fatal by itself. */
  let retrySignal: { message: string } | null = null;
  let transientRetries = 0;

  const pushLine = (line: string) => {
    const t = line.trim();
    if (!t || timeline[timeline.length - 1] === t) return;
    timeline.push(t);
    if (timeline.length > 120) timeline.splice(0, timeline.length - 120);
    currentStep = t;
    opts.onLine?.(t);
  };
  let pendingFlush: Promise<boolean> | undefined;
  const flush = async (force = false) => {
    if (pendingFlush) return;
    if (!force && Date.now() - lastFlush < 1500) return;
    lastFlush = Date.now();
    progress.drainClaimedAt = Date.now();
    if (reasoningText) progress.reasoning = reasoningText;
    // Persist the facts the done/left summaries read (tasks are set on
    // data-tasks events; files/summary facts are drain locals).
    progress.filesTouched = [...filesTouched].slice(0, 50);
    progress.summaryFiles = summaryFiles;
    progress.summaryCommands = summaryCommands;
    if (lastSummary) progress.lastSummary = lastSummary;
    try {
      pendingFlush = updateRunningAgentRun(runId, {
        current_step: currentStep,
        timeline: [...timeline],
        progress: { ...progress },
      }, { drainId });
      if (!(await pendingFlush)) runStopped = true;
    } catch {
      /* progress writes must never kill a real build */
    } finally {
      pendingFlush = undefined;
    }
  };

  await flush(true);

  // Heartbeat independent of stream traffic: a silently-thinking model sends
  // no chunks, and without this the run record goes quiet even though the
  // drain is alive — which used to trip the client's stall watchdog and
  // freeze the UI at the last step. 12s keeps the 35s lease fresh with room
  // for a slow tick, so a live drain is never mistaken for a dead one.
  const hb = setInterval(() => {
    void flush(true);
  }, 12_000);

  // Build the build-chat body. On resume, append a "continue, don't restart"
  // preamble so the agent picks up where the stalled run stopped.
  let outBody: unknown = opts.body;
  let internalContinuation = false;
  if (opts.resumeTimeline?.length) {
    const b = (opts.body ?? {}) as Record<string, unknown>;
    const messages = Array.isArray(b.messages) ? [...(b.messages as unknown[])] : [];
    internalContinuation = normalWorkspace;
    messages.push({
      role: "user",
      parts: [{ type: "text", text: resumePreamble(opts.resumeTimeline) + (normalBuilder && prevTasks.length
        ? "\nSaved task checkpoint:\n" + prevTasks.map((t) => `• ${t.status}: ${t.title}`).join("\n")
        : "") }],
    });
    outBody = { ...b, messages, agentTeam: progress.agentTeam === true && !Array.isArray(progress.teamReviews) };
    if (Array.isArray(progress.teamReviews)) {
      progress.teamReviews = (progress.teamReviews as TeamReview[]).map((review) =>
        review.status === "running"
          ? { ...review, status: "error", detail: "Review interrupted. The lead agent is resuming." }
          : review,
      );
    }
  }

  // Auto-continue: when the agent stops without finishing the task, send it
  // one more turn with the freshly persisted conversation — up to
  // MAX_CONTINUATION_ROUNDS extra turns inside this same drain. The run only
  // ends "paused" when the nudges are exhausted; a summary or error always
  // ends it immediately.
  let continuationRounds = 0;
  let replyId: string | undefined;
  let runProjectId: string | null = null;
  let runUserId: string | null = null;
  let runRouteClass: string | null = null;
  try {
    const existing = await getAgentRun(runId);
    runProjectId = existing?.project_id ?? null;
    runUserId = existing?.user_id ?? null;
    runRouteClass = existing?.route_class ?? null;
  } catch {
    /* continuation needs the ids; without them fall back to pause */
  }

  // An EMPTY summary (no files changed, no commands run) on a build/game
  // run means the agent stopped before doing any of the work — the exact
  // shape of the old "settled completed with 0 files" failure. It never
  // counts as a finished round: the drain treats the round as unfinished
  // and nudges the agent to continue, and with the nudges exhausted the
  // run pauses instead of completing. Ask/edit/deep runs are untouched —
  // for them an empty summary is a legitimate finished answer.
  const isEmptyBuildSummary = () =>
    sawSummary &&
    (runRouteClass === "build" || runRouteClass === "game") &&
    summaryFiles === 0 &&
    summaryCommands === 0 && !(normalBuilder && lastSummary?.checksOk === true);

  let waitingForUser = false;
  let awaitingApproval = false;
  let streamDropped = false;
  const canFinish = () => {
    if (awaitingApproval && sawSummary && !retrySignal && !runError && !streamDropped) return true;
    if (!normalBuilder) return sawSummary && !isEmptyBuildSummary();
    if (!sawSummary || runError || streamDropped) return false;
    if (waitingForUser) return true;
    const openTasks = prevTasks.some((task) => ["running", "pending", "failed"].includes(task.status));
    return !isEmptyBuildSummary() && !openTasks && progress.needsBuildCheck !== true;
  };

  /**
   * Rebuild the next round's body from the conversation the last round really
   * persisted, followed by one instruction. Shared by the "keep going" nudge
   * and the transient-failure retry so both resume from the same true state.
   */
  const buildContinueBody = async (preamble: string): Promise<boolean> => {
    try {
      const history = await loadFreshHistory(runProjectId as string, runUserId as string);
      if (!Array.isArray(history) || !history.length) return false;
      const b = (opts.body ?? {}) as Record<string, unknown>;
      internalContinuation = normalWorkspace;
      outBody = {
        ...b,
        agentTeam: false,
        messages: [...history, { role: "user", parts: [{ type: "text", text: preamble }] }],
      };
      return true;
    } catch {
      /* fall through to pause */
      return false;
    }
  };

  for (;;) {
    if (runStopped) break;
    if (normalWorkspace && readFailedChecks(progress.failedChecks) >= MAX_FAILED_CHECKS) {
      runError = "Verification still fails after two repair attempts. Review the check results before starting another run.";
      break;
    }
    // A stop that landed between rounds must end the drain now, not after
    // another full model turn (the terminal guard below also refuses to
    // overwrite a stopped record).
    if (continuationRounds > 0) {
      const cur = await getAgentRun(runId).catch(() => null);
      if (cur && cur.status !== "running") break;
    }
    let res: Response;
    replyId = normalWorkspace && progress.turnHistory === true ? crypto.randomUUID() : undefined;
    if (replyId) headers["x-bg-reply-id"] = replyId;
    try {
      res = await fetch(`${origin}/api/build-chat`, {
        method: "POST",
        headers: internalContinuation ? { ...headers, "x-bg-continuation": "1" } : headers,
        body: JSON.stringify({ ...(outBody as Record<string, unknown>), mode }),
        // build-chat itself caps at 600s (AbortSignal.timeout(600_000)); a
        // 620s ceiling here means a wedged inner request can never freeze the
        // run record forever.
        signal: AbortSignal.timeout(620_000),
      });
    } catch (e) {
      // A fetch-level timeout is our OWN 620s ceiling firing, not a dead
      // run: the inner stream aborts at 600s but the attempt loop then
      // replays the round on the next candidate, so a slow pool can burn
      // the drain budget on one round that was still legitimately working.
      // Retry from the last checkpoint like a dropped stream, bounded by
      // the same transient budget — never fail the run for it. Any other
      // fetch failure still throws below, as before. (The abort reason is
      // a DOMException, not an Error, so match on its name, not instanceof.)
      const timedOut =
        (e as { name?: unknown } | null)?.name === "TimeoutError";
      if (timedOut && runProjectId && runUserId) {
        const attempts = Math.max(
          transientRetries,
          Number((progress.transientRetries as number | undefined) ?? 0),
        );
        if (attempts < retryLimit) {
          transientRetries = attempts + 1;
          progress.transientRetries = transientRetries;
          const wait =
            TRANSIENT_BACKOFF_MS[Math.min(attempts, TRANSIENT_BACKOFF_MS.length - 1)];
          pushLine(
            `↻ The agent round timed out — retrying from where it stopped (${transientRetries}/${retryLimit})`,
          );
          retrySignal = null;
          runError = null;
          sawSummary = false;
          ownModelServed = false;
          summaryFiles = 0;
          summaryCommands = 0;
          await flush(true);
          await new Promise((r) => setTimeout(r, wait));
          const rebuilt = await buildContinueBody(
            CONTINUE_PREAMBLE +
              `\n\nThe previous attempt timed out before finishing. Nothing you already did is lost: the files you wrote are still there. Do not start over and do not repeat finished work — pick up exactly where you stopped and finish the remaining tasks.`,
          );
          if (!rebuilt) break;
          continue;
        }
        // Out of retries: fall through to the honest failure below.
      }
      if (normalWorkspace) {
        runError = "The build service could not be reached. Inspect the saved activity and retry the remaining work.";
        break;
      }
      clearInterval(hb);
      throw new Error(
        `Could not reach the agent: ${String((e as Error)?.message ?? e).slice(0, 200)}`,
      );
    }
    if (!res.ok || !res.body) {
      if (normalWorkspace) {
        runError = res.status === 401 || res.status === 403
          ? "The build service could not authorize this request. Check your session and model connection before retrying."
          : res.status === 402
            ? "The build service reported insufficient credit. Check the selected provider and available balance before retrying."
            : `The build service returned HTTP ${res.status}. Review the run activity before retrying.`;
        break;
      }
      const text = await res.text().catch(() => "");
      clearInterval(hb);
      throw new Error(`Agent request failed (${res.status}): ${text.slice(0, 300)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    streamDropped = false;
    // toolCallId -> tool name so a tool-output-error line can say WHICH
    // tool failed (the SDK error part carries only the call id).
    const toolCallNames = new Map<string, string>();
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
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          let evt: {
            type?: string;
            data?: unknown;
            toolName?: string;
            input?: unknown;
            output?: unknown;
            toolCallId?: string;
            delta?: unknown;
          };
          try {
            evt = JSON.parse(payload);
          } catch {
            continue;
          }
          if (normalBuilder && !progress.openingClosed) {
            if (evt.type === "text-delta" && typeof evt.delta === "string") {
              const opening = typeof progress.publicOpening === "string" ? progress.publicOpening : "";
              progress.publicOpening = (opening + evt.delta).slice(0, 1200);
            }
            if (evt.type === "tool-input-start" || evt.type === "tool-input-available" || evt.type === "text-end") {
              progress.openingClosed = true;
            }
          }
          // The model's real thinking: accumulate reasoning deltas so the
          // thinking pull-down can render them live (and after resume).
          if (!normalWorkspace && evt?.type === "reasoning-delta" && typeof evt.delta === "string") {
            reasoningText = (reasoningText + evt.delta).slice(-MAX_REASONING_CHARS);
          }
          if (evt.type === "data-phase") {
            const phase = latestAgentPhase(progress.agentPhase, evt.data);
            if (phase) progress.agentPhase = phase;
          }
          if (normalWorkspace && evt.type === "data-repair-budget") {
            const data = evt.data as { failedChecks?: unknown; exhausted?: unknown } | null;
            progress.failedChecks = Math.max(readFailedChecks(progress.failedChecks), readFailedChecks(data?.failedChecks));
            if (data?.exhausted === true && progress.failedChecks === MAX_FAILED_CHECKS) {
              runError = "Verification still fails after two repair attempts. Review the check results before starting another run.";
            }
          }
          if (normalWorkspace && evt.type === "data-skill") {
            const id = (evt.data as { id?: string } | null)?.id;
            if (id && getSkill(id, NORMAL_SKILLBOOK)) {
              const ids = Array.isArray(progress.skillIds) ? progress.skillIds : [];
              if (!ids.includes(id)) progress.skillIds = [...ids, id];
            }
          }
          if (evt.type === "data-team-review" && evt.data) {
            const review = evt.data as TeamReview;
            const previous = Array.isArray(progress.teamReviews) ? progress.teamReviews as TeamReview[] : [];
            progress.teamReviews = [...previous.filter((item) => item.id !== review.id), review];
          }
          if (evt?.type === "data-summary") {
            sawSummary = true;
            const d = (evt.data ?? {}) as Record<string, unknown>;
            summaryFiles =
              Number(d.added ?? 0) + Number(d.modified ?? 0) + Number(d.removed ?? 0);
            summaryCommands = Number(d.commandsRun ?? 0);
            if (normalBuilder && summaryFiles > 0) progress.needsBuildCheck = true;
            if (normalBuilder && d.checksOk === true) progress.needsBuildCheck = false;
            if (normalBuilder && d.checksOk === false) progress.needsBuildCheck = true;
            // Trimmed copy for the final summary written to the run record.
            lastSummary = {
              tasks: Array.isArray(d.tasks) ? d.tasks : [],
              filesChanged: Array.isArray(d.filesChanged) ? d.filesChanged.slice(0, 30) : [],
              added: d.added ?? 0,
              modified: d.modified ?? 0,
              removed: d.removed ?? 0,
              commandsRun: d.commandsRun ?? 0,
              commandsSucceeded: d.commandsSucceeded ?? 0,
              commandsFailed: d.commandsFailed ?? 0,
              failedCommands: Array.isArray(d.failedCommands) ? d.failedCommands.slice(0, 5) : [],
              ...(typeof d.checkedRevision === "string" && {checkedRevision: d.checkedRevision}),
              checksOk: d.checksOk ?? null,
              checksSummary: d.checksSummary ?? null,
              preview:
                d.preview && typeof d.preview === "object"
                  ? {
                      ready: (d.preview as { ready?: unknown }).ready ?? false,
                      url: (d.preview as { url?: unknown }).url ?? null,
                    }
                  : null,
            };
          }
          // Owner-only own model: build-chat answered with the owner's
          // trained model (plain text, no tools, no summary). A clean
          // stream end is a finished run — never nudge it to "continue".
          if (evt?.type === "tool-input-available" && evt.toolName === "ask_clarification") waitingForUser = true;
          if (evt?.type === "data-own-model") {
            ownModelServed = true;
          }
          // The agent's real task list (update_tasks): keep it on the run
          // record so the floating task card above the prompt bar renders
          // the live state, not a text approximation.
          if (
            evt?.type === "data-tasks" &&
            Array.isArray((evt.data as { tasks?: unknown })?.tasks)
          ) {
            const newTasks = (evt.data as { tasks: Array<{ id?: string; title: string; status: string }> })
              .tasks;
            progress.tasks = newTasks;
            if (!planPushed) {
              // START SUMMARY: the plan, once, as the agent itself laid it out.
              planPushed = true;
              pushLine(
                `📋 Plan — ${newTasks.length} tasks: ${newTasks.map((t) => t.title).join(" · ")}`,
              );
            } else {
              // SMALL IN-BETWEEN SUMMARIES: one line per task that just closed.
              const doneCount = newTasks.filter((t) => t.status === "done").length;
              const openCount = newTasks.filter(
                (t) => t.status === "pending" || t.status === "running",
              ).length;
              for (const t of newTasks) {
                const prev = prevTasks.find((p) => p.id && t.id ? p.id === t.id : p.title === t.title);
                if (!prev || prev.status === t.status) continue;
                if (t.status === "done") {
                  pushLine(
                    `✓ ${t.title} done — ${doneCount} of ${newTasks.length} tasks done · ${filesTouched.size} files touched so far`,
                  );
                } else if (t.status === "failed") {
                  pushLine(
                    `⚠ ${t.title} failed — ${doneCount} of ${newTasks.length} done · ${openCount} left`,
                  );
                } else if (t.status === "skipped") {
                  pushLine(
                    `→ ${t.title} skipped — ${doneCount} of ${newTasks.length} done · ${openCount} left`,
                  );
                }
              }
            }
            prevTasks = newTasks.map((t) => ({ id: t.id, title: t.title, status: t.status }));
          }
          if (evt?.type === "data-run-error") {
            const d = (evt.data ?? {}) as { message?: string };
            runError = sanitizeUserText(String(d.message ?? "The run hit an error"), 500);
          }
          if (evt?.type === "data-run-retry") {
            const d = (evt.data ?? {}) as { message?: string };
            retrySignal = {
              message: sanitizeUserText(String(d.message ?? "The AI service is busy"), 500),
            };
          }
          // Track files the agent starts writing/editing for done/left summaries,
          // and toolCallId -> tool name so a tool-output-error line can say
          // WHICH tool failed (the SDK error part carries only the call id).
          if (evt?.type === "tool-input-available") {
            if (evt.toolName === "write_file" || evt.toolName === "apply_patch") {
              const p = (evt.input as { path?: unknown } | undefined)?.path;
              if (typeof p === "string" && p && filesTouched.size < 50) filesTouched.add(p);
            }
            const e = evt as { toolCallId?: string; toolName?: string };
            if (e.toolCallId && e.toolName) toolCallNames.set(e.toolCallId, e.toolName);
          }
          if (
            evt.type === "tool-output-available" &&
            evt.toolCallId &&
            toolCallNames.get(evt.toolCallId) === "propose_plan" &&
            isApprovalPlanResult(evt.output)
          ) {
            awaitingApproval = true;
          }
          if (progress.logTools === true && (evt.type?.startsWith("tool-") || evt.type === "data-tasks" || evt.type === "data-team-review")) {
            executionLog = recordExecutionEvent(executionLog, evt, Date.now());
            progress.executionLog = executionLog;
          }
          let mapped = awaitingApproval && evt.type === "data-summary"
            ? null
            : mapStreamEvent(evt, toolCallNames);
          if (normalWorkspace && evt.type === "tool-output-available") {
            const name = toolCallNames.get(evt.toolCallId ?? "") ?? "Tool";
            const result = evt.output as { success?: boolean; ok?: boolean } | null;
            mapped = result?.ok === false || result?.success === false
              ? `⚠ ${name} reported a failure` : `✓ ${name} returned a result`;
          }
          if (normalWorkspace && !awaitingApproval && evt.type === "data-summary") {
            mapped = lastSummary?.checksOk === false ? "⚠ Verification reported failing checks" : "Run report recorded";
          }
          if (mapped) pushLine(mapped);
          await flush();
        }
        // Heartbeat the run record even when the agent is silently thinking,
        // so the client (and stale-sweeper) know the drain is alive.
        await flush();
        if (runStopped) break;
        // If the user stopped the run mid-round, quit draining now instead
        // of burning another model turn (checked at most every 30s).
        if (Date.now() - lastStatusCheck >= 30_000) {
          lastStatusCheck = Date.now();
          const cur = await getAgentRun(runId).catch(() => null);
          if (cur && cur.status !== "running") {
            runStopped = true;
            break;
          }
        }
      }
    } catch {
      // The stream dropped mid-round (network blip, timeout): do NOT mark
      // the run failed — a continuation round or a later resume continues it.
      streamDropped = true;
      pushLine("⏸ Connection to the agent dropped — the run can resume where it stopped");
    } finally {
      try {
        reader.releaseLock();
      } catch {
        /* noop */
      }
    }

    // A mid-round stop skips the wait and the continuation logic entirely.
    if (runStopped) break;
    // build-chat's onFinish persists the messages; give it a moment.
    await new Promise((r) => setTimeout(r, 2500));
    progress.drainClaimedAt = Date.now();
    if (reasoningText) progress.reasoning = reasoningText;

    // ---- Temporary failures are retried, never fatal ----------------------
    // A busy provider, a timed-out model call or a dropped stream used to end
    // the user's build half-finished with an error on screen. The run now
    // retries the round from the last checkpoint with backoff, so the work
    // actually completes. Only a failure that survives every retry is reported.
    if ((retrySignal || streamDropped) && runProjectId && runUserId) {
      const attempts = Math.max(
        transientRetries,
        Number((progress.transientRetries as number | undefined) ?? 0),
      );
      if (attempts < retryLimit) {
        transientRetries = attempts + 1;
        progress.transientRetries = transientRetries;
        const wait =
          TRANSIENT_BACKOFF_MS[Math.min(attempts, TRANSIENT_BACKOFF_MS.length - 1)];
        const what = retrySignal?.message ?? "The connection to the agent dropped";
        pushLine(
          `↻ ${what} — retrying from where it stopped (${transientRetries}/${retryLimit})`,
        );
        retrySignal = null;
        runError = null;
        streamDropped = false;
        sawSummary = false;
        awaitingApproval = false;
        ownModelServed = false;
        summaryFiles = 0;
        summaryCommands = 0;
        await flush(true);
        await new Promise((r) => setTimeout(r, wait));
        const rebuilt = await buildContinueBody(
          CONTINUE_PREAMBLE +
            `

The previous attempt failed for a temporary reason (the AI service was busy or the connection dropped). Nothing you already did is lost: the files you wrote are still there. Do not start over and do not repeat finished work — pick up exactly where you stopped and finish the remaining tasks.`,
        );
        if (!rebuilt) break;
        continue;
      }
      // Out of retries: fall through and let the normal terminal logic settle
      // the run honestly (failed with the real reason, never silently complete).
      if (retrySignal) runError = retrySignal.message;
      else if (normalWorkspace && streamDropped) runError = "The model connection closed before a reply arrived. Review saved changes and retry the remaining work.";
    }

    const totalNudges = (progress.totalNudges as number | undefined) ?? 0;
    const terminal =
      canFinish() || ownModelServed || runError || streamDropped
        ? true
        : // A stream that ended cleanly but with no summary and no error means
          // the agent stopped mid-task — nudge it to finish (Lovable/Replit
          // behaviour: the task keeps going until it is really done). An
          // empty build summary lands here too: the nudge tells the agent
          // it stopped before finishing, which is exactly what happened.
          continuationRounds >= MAX_CONTINUATION_ROUNDS ||
          totalNudges >= MAX_TOTAL_NUDGES ||
          !runProjectId ||
          !runUserId;
    if (terminal) break;

    // The agent finished every task it set itself but ended the turn without a
    // closing summary. That is a finished run, not a stalled one — nudging it
    // again is exactly how a completed build used to loop forever.
    const tasksClosed =
      prevTasks.length > 0 &&
      prevTasks.every((t) => t.status === "done" || t.status === "skipped");
    if (!normalBuilder && tasksClosed && filesTouched.size > 0) {
      sawSummary = true;
      pushLine("✓ Run complete — every planned task is done");
      break;
    }

    // Work is on disk and we already nudged once: the agent is done, it just
    // never wrote a closing line. Finish instead of burning more rounds (this
    // was the endless "round 6, 7, 8 ... 11" loop with an AI-request-failed wall).
    if (!normalBuilder && filesTouched.size > 0 && continuationRounds >= 1 && !runError) {
      sawSummary = true;
      pushLine("✓ Run complete — the work is written and verified");
      break;
    }

    const emptyBuildRound = isEmptyBuildSummary();
    continuationRounds++;
    progress.totalNudges = totalNudges + 1;
    sawSummary = false;
    summaryFiles = 0;
    summaryCommands = 0;
    runError = null;
    pushLine(`↻ Continuing — the task is not finished yet (round ${continuationRounds + 1})`);
    await flush(true);
    const continued = await buildContinueBody(
      normalBuilder
        ? CONTINUE_PREAMBLE + "\nInspect the saved files and latest task checkpoint. Continue unfinished items, repair any failed checks, and run_checks on the current files before reporting completion."
        : emptyBuildRound
        ? CONTINUE_PREAMBLE +
            `

IMPORTANT: the last round ended with ZERO files written — the project is still empty. If build_website failed, do not call it again and do not end the run: write the site yourself right now with write_file, one file per call (index.html first, then styles.css, then script.js). Do not mark your tasks done until the files exist.`
        : CONTINUE_PREAMBLE,
    );
    if (!continued) break;
  }

  clearInterval(hb);
  await pendingFlush?.catch(() => false);
  // Fresh facts for the terminal writes (the last flush may predate them).
  progress.filesTouched = [...filesTouched].slice(0, 50);
  progress.summaryFiles = summaryFiles;
  progress.summaryCommands = summaryCommands;
  if (lastSummary) progress.lastSummary = lastSummary;
  // A stop that landed while this drain was alive wins: never overwrite a
  // stopped (or otherwise terminal) record with completed/failed/paused.
  const current = await getAgentRun(runId).catch(() => null);
  if (!runStopped && (!current || (current.status === "running" && current.progress?.drainId === drainId))) {
    let completedRound = canFinish() || (ownModelServed && (!normalWorkspace || (!runError && !streamDropped)));
    if (completedRound && replyId) {
      const savedReply = await agentRunsDb()
        .from("messages")
        .select("id")
        .eq("id", replyId)
        .eq("project_id", runProjectId)
        .eq("user_id", runUserId)
        .eq("role", "assistant")
        .eq("parts->>studioRunId", runId)
        .maybeSingle()
        .then(({ data, error }) => !error && data?.id === replyId, () => false);
      if (!savedReply) {
        completedRound = false;
        runError = "Could not confirm the final reply was saved. Inspect the project's files and activity before retrying.";
      } else {
        progress.finalMessageId = replyId;
      }
    }
    if (completedRound) {
      pushLine(awaitingApproval ? "Plan ready — awaiting approval" : "✓ Run complete");
      const completed = await updateRunningAgentRun(runId, {
        status: "completed",
        current_step: awaitingApproval ? "Awaiting approval" : "Done",
        timeline: [...timeline],
        completed_at: new Date().toISOString(),
        result_summary: lastSummary
          ? formatFinalSummary(lastSummary)
          : formatProgressSummary(progress),
        progress: { ...progress, awaitingApproval },
      }, { drainId }).catch(() => null);
      if (!completed) return;
      await settleRunCredits(runId);
      // The class price paid for starting the run; the meter pays for the work
      // it actually did. Fire-and-forget, idempotent per run, silent in chat.
      void meterRunUsage({
        runId,
        userId: runUserId,
        prompt: (() => {
          try {
            const b = (opts.body ?? {}) as Record<string, unknown>;
            return extractPromptText((b.messages as unknown[]) ?? []);
          } catch {
            return "";
          }
        })(),
        steps: {
          filesWritten: summaryFiles,
          commandsRun: summaryCommands,
          continuationRounds,
          nudges: (progress.totalNudges as number | undefined) ?? 0,
        },
      });
    } else if (runError) {
      pushLine(`✕ ${runError}`);
      const failed = await updateRunningAgentRun(runId, {
        status: "failed",
        error: runError,
        current_step: "Failed",
        timeline: [...timeline],
        completed_at: new Date().toISOString(),
        // FULL SUMMARY ON FAILURE TOO: what got done and what is left,
        // instead of only the error line.
        result_summary: normalWorkspace ? formatProgressSummary(progress) : "Agent chat failed, try again later.",
        progress: { ...progress },
      }, { drainId }).catch(() => null);
      if (failed) await refundRunCredits(runId);
    } else if (((progress.totalNudges as number | undefined) ?? 0) >= MAX_TOTAL_NUDGES) {
      // The agent was nudged MAX_TOTAL_NUDGES times and still never finished:
      // fail honestly so the guardian stops retrying and the user sees why.
      // (Credits for the unfinished work are refunded like any other failure.)
      const msg = "Agent chat failed, try again later.";
      pushLine(`✕ ${msg}`);
      const failed = await updateRunningAgentRun(runId, {
        status: "failed",
        error: msg,
        current_step: "Failed",
        timeline: [...timeline],
        completed_at: new Date().toISOString(),
        result_summary: msg,
        progress: { ...progress },
      }, { drainId }).catch(() => null);
      if (failed) await refundRunCredits(runId);
    } else {
      // Cut off before the agent finished (timeout, tab closed, platform killed
      // the request): leave the run "running" — paused, not failed — so the
      // guardian (or the next user request) resumes the SAME run.
      if (!timeline[timeline.length - 1]?.startsWith("⏸")) {
        pushLine("⏸ Paused — the run will continue where it left off");
      }
      await updateRunningAgentRun(runId, {
        current_step: "Paused",
        timeline: [...timeline],
        progress: { ...progress },
      }, { drainId }).catch(() => null);
    }
  }
}

const SSE_HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  "X-Accel-Buffering": "no",
} as Record<string, string>;

/**
 * SSE response whose first data: line is the run envelope ({ runId, resumed }).
 * When a drain promise is given, the stream stays open and the drain runs
 * INSIDE this request (the only execution context Lovable keeps alive);
 * its outcome is recorded on the run record either way.
 */
function sseRunResponse(
  envelope: Record<string, unknown>,
  runId: string | null,
  drain: Promise<void> | null,
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        } catch {
          /* client already gone; the run record carries the state */
        }
      };
      send(envelope);
      if (drain && runId) {
        try {
          await drain;
        } catch (e) {
          console.error("[agent-background] drain failed", e);
          // A user stop that landed while the drain was dying must win:
          // never overwrite "stopped" with "failed" (the old stop→failed bug).
          const cur = await getAgentRun(runId).catch(() => null);
          if (!cur || cur.status === "running") {
            try {
              await updateAgentRun(runId, {
                status: "failed",
                error: sanitizeUserText(String((e as Error)?.message ?? e), 500),
                completed_at: new Date().toISOString(),
              });
              await refundRunCredits(runId);
            } catch {
              /* noop */
            }
            send({ error: "The run failed on the server." });
          }
        }
      }
      try {
        controller.close();
      } catch {
        /* noop */
      }
    },
  });
  return new Response(stream, { headers: SSE_HEADERS });
}

export const Route = createFileRoute("/api/agent-background")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (new URL(request.url).searchParams.get("worker") === "1") {
          const ticket = z.string().uuid().safeParse(request.headers.get("x-normal-job-ticket"));
          if (!ticket.success) return new Response(null, { status: 403 });
          const raw = await readJsonBody<{ runId?: string }>(request, 1024);
          if (!raw.ok) return raw.response;
          const id = z.string().uuid().safeParse(raw.body?.runId);
          if (!id.success) return new Response(null, { status: 400 });
          const { data: job, error } = await agentRunsDb().rpc("take_normal_agent", {
            p_run: id.data, p_ticket: ticket.data,
          });
          if (error) return new Response(null, { status: 503 });
          if (!job) return new Response(null, { status: 403 });
          const run = await getAgentRun(id.data);
          if (run?.status !== "running" || run.progress.executor !== "server") return new Response(null, { status: 204 });
          const secret = await derivedGuardianSecret();
          if (!secret) return new Response(null, { status: 503 });
          // The callback origin and request body were saved by the authenticated
          // submission handler. Never forward internal credentials to a request header's host.
          await drainAgentStream({
            runId: id.data, body: job.body, origin: job.origin, guardianSecret: secret,
            cookie: null, authorization: null, resumeTimeline: run.timeline,
          });
          return new Response(null, { status: 204 });
        }
        // Guardian: the always-on VM resuming a stalled run so the agent
        // keeps working while the user is away. Verified by shared secret —
        // bypasses user auth and the rate limiter. The drain runs inside
        // THIS request; the VM holds it open until the run finishes.
        if (await guardianSecretOk(request)) {
          try {
            const raw = await readJsonBody<{ runId?: string }>(request);
            if (!raw.ok) return raw.response;
            const runId = raw.body?.runId;
            if (!runId) return err("invalid_body", "Missing runId.", 422);
            const url = new URL(request.url);
            // wait=1 (the server's own successor request): hold this request
            // open until the live drain goes away, then take over. This is
            // what lets a run outlive the browser tab: the successor is a
            // request the SERVER owns, so nothing the user does can stop it.
            if (url.searchParams.get("wait") === "1") {
              const deadline = Date.now() + 9 * 60_000;
              for (;;) {
                const cur = await getAgentRun(runId).catch(() => null);
                if (!cur || cur.status !== "running") return Response.json({ ok: true, resumed: false, reason: "finished" });
                if (!drainLeaseAlive(cur)) break;
                if (Date.now() > deadline) {
                  // The drain is still alive after a full 9-minute wait. This
                  // request must end, so hand the watch to a FRESH successor
                  // before returning — otherwise the run has no keeper the
                  // moment this request ends (the >9-min hole: any run longer
                  // than one wait cycle was left unguarded). Await the issue,
                  // not the wait: void-ed work is killed once this handler
                  // returns, so the successor fetch must already be on the
                  // wire. A single request cannot be held indefinitely on
                  // this platform, so the chain perpetuates across requests
                  // instead of looping inside one.
                  await Promise.race([
                    spawnSuccessor({ runId, origin: getOrigin(request) }),
                    new Promise<boolean>((r) => setTimeout(() => r(false), 5000)),
                  ]).catch(() => false);
                  return Response.json({ ok: true, resumed: false, reason: "still-live" });
                }
                await new Promise((r) => setTimeout(r, 3_000));
              }
            }
            const run = await getAgentRun(runId).catch(() => null);
            if (!run || run.status !== "running" || run.progress.executor === "server") {
              return Response.json({ ok: true, resumed: false, reason: "not-running" });
            }
            if (drainLeaseAlive(run)) {
              return Response.json({ ok: true, resumed: false, reason: "drain-alive" });
            }
            const projectId = run.project_id as string;
            const userId = run.user_id as string;
            const history = await loadFreshHistory(projectId, userId).catch(() => []);
            const timeline = Array.isArray(run.timeline) ? (run.timeline as string[]) : [];
            void spawnSuccessor({ runId, origin: getOrigin(request) });
            await drainAgentStream({
              runId,
              body: { projectId, messages: history },
              guardianSecret: process.env.AGENT_GUARDIAN_SECRET ?? (await derivedGuardianSecret()) ?? undefined,
              cookie: null,
              authorization: null,
              origin: getOrigin(request),
              resumeTimeline: timeline,
            });
            const done = await getAgentRun(runId).catch(() => null);
            return Response.json({ ok: true, resumed: true, status: done?.status ?? "unknown" });
          } catch (e) {
            console.error("[agent-background] guardian resume failed:", e);
            return err("server_error", "Guardian resume failed.", 500);
          }
        }
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, {
          limit: 10,
          windowMs: 60_000,
          scope: "agent-background",
        });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        // Every FAILURE below must answer JSON. An unhandled throw bubbles to
        // the framework's generic HTML 500 page ("This page didn't load"), and
        // the chat client surfaces the response body — raw markup as chat text.
        // (The success path answers SSE — the drain runs inside that request.)
        try {
          const supabase = userClientFromRequest(request);
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (!user) return new Response("Unauthorized", { status: 401 });

          const raw = await readJsonBody<unknown>(request);
          if (!raw.ok) return raw.response;
          const parsed = bgBodySchema.safeParse(raw.body);
          if (!parsed.success)
            return err("invalid_body", "The request body failed validation.", 422);
          const body = parsed.data;
          // Resume posts carry the history for context; fresh posts need a prompt.
          if (!body.resumeRunId && (!body.messages || body.messages.length < 1)) {
            return err("invalid_body", "The request body failed validation.", 422);
          }

          const { data: project } = await supabase
            .from("projects")
            .select("id, prompt")
            .eq("id", body.projectId)
            .eq("user_id", user.id)
            .maybeSingle();
          if (!project) return new Response("Project not found", { status: 404 });

          const drainOptsBase = {
            cookie: request.headers.get("cookie"),
            authorization: request.headers.get("authorization"),
            origin: getOrigin(request),
          };
          const { resumeRunId: _omitResumeId, ...drainBody } = body as Record<string, unknown>;
          const watchServerRun = (run: { id: string }) =>
            sseRunResponse({ runId: run.id, resumed: true, serverWorker: true }, null, null);

          const turnRunId = body.normalWorkspace && body.turnId && !body.isGame && !body.buildKind &&
            process.env.NORMAL_AGENT_TURN_HISTORY !== "0"
            ? await studioRunId(user.id, body.projectId, body.turnId) : undefined;
          const replayTurn = async () => {
            if (!turnRunId) return;
            const prior = await getAgentRun(turnRunId);
            if (prior?.user_id === user.id && prior.project_id === body.projectId) {
              return sseRunResponse({ runId: prior.id, resumed: true, serverWorker: prior.progress.executor === "server" }, null, null);
            }
          };
          const replay = await replayTurn();
          if (replay) return replay;

          // Explicit resume: the client came back to a stalled run and asked to
          // continue it. Attach a fresh drain to the SAME run record — the work
          // continues where it stopped instead of starting over.
          if (body.resumeRunId) {
            const existing = await getAgentRun(body.resumeRunId).catch(() => null);
            if (
              !existing ||
              existing.user_id !== user.id ||
              existing.project_id !== body.projectId
            ) {
              return new Response("Not found", { status: 404 });
            }
            if (existing.status !== "running") {
              return err("run_not_running", "That run already finished.", 409);
            }
            if (existing.progress.executor === "server") return watchServerRun(existing);
            if (drainLeaseAlive(existing)) {
              // Another drain is alive (second tab) — just watch it.
              return sseRunResponse({ runId: existing.id, resumed: true }, null, null);
            }
            const timeline = Array.isArray(existing.timeline)
              ? (existing.timeline as string[])
              : [];
            // A keeper (another page tab, a watchdog) may resume with no
            // messages attached. Rebuild the conversation from the database so
            // the drain always has the real thread to continue from.
            if (!Array.isArray((drainBody as { messages?: unknown[] }).messages) ||
                ((drainBody as { messages?: unknown[] }).messages as unknown[]).length === 0) {
              try {
                (drainBody as { messages?: unknown[] }).messages = await loadFreshHistory(
                  existing.project_id as string,
                  existing.user_id as string,
                );
              } catch {
                /* best-effort: an empty history still resumes from the record */
              }
            }
            void spawnSuccessor({ runId: existing.id, origin: drainOptsBase.origin });
            return sseRunResponse(
              { runId: existing.id, resumed: true, drain: "resuming" },
              existing.id,
              drainAgentStream({
                runId: existing.id,
                body: drainBody,
                ...drainOptsBase,
                resumeTimeline: timeline,
              }),
            );
          }

          // Sweep dead runs, then enforce max 1 live run per project.
          try {
            await markStaleRunsFailed();
          } catch {
            /* non-fatal */
          }
          let active = null;
          try {
            active = await getActiveRun(body.projectId, user.id);
          } catch {
            /* non-fatal: a DB blip here must not fail the whole request */
          }
          if (active) {
            if (turnRunId && active.id !== turnRunId) return err("project_busy", "Another turn is running in this project. Reopen its activity before retrying.", 409);
            if (active.progress.executor === "server") return watchServerRun(active);
            if (drainLeaseAlive(active)) {
              return sseRunResponse({ runId: active.id, resumed: true }, null, null);
            }
            // The run is live in the record but its drain is gone (tab closed,
            // timeout). Reattach a fresh drain to the SAME run and continue —
            // never start over. A reattached drain needs its own keeper, like
            // every other drain.
            const timeline = Array.isArray(active.timeline) ? (active.timeline as string[]) : [];
            void spawnSuccessor({ runId: active.id, origin: drainOptsBase.origin });
            return sseRunResponse(
              { runId: active.id, resumed: true, drain: "resuming" },
              active.id,
              drainAgentStream({
                runId: active.id,
                body: drainBody,
                ...drainOptsBase,
                resumeTimeline: timeline,
              }),
            );
          }
          // No recently-active run — but a stalled one (drain died a while ago)
          // may still be resumable. Continue it rather than starting over.
          let stalled = null;
          try {
            const recent = await listProjectRuns(body.projectId, user.id, 10);
            stalled = recent.find((r) => r.status === "running") ?? null;
          } catch {
            /* non-fatal */
          }
          if (stalled && !drainLeaseAlive(stalled)) {
            if (turnRunId && stalled.id !== turnRunId) return err("project_busy", "A previous turn is still running in this project.", 409);
            if (stalled.progress.executor === "server") return watchServerRun(stalled);
            const timeline = Array.isArray(stalled.timeline) ? (stalled.timeline as string[]) : [];
            // A reattached drain needs its own keeper, like every other drain.
            void spawnSuccessor({ runId: stalled.id, origin: drainOptsBase.origin });
            return sseRunResponse(
              { runId: stalled.id, resumed: true, drain: "resuming" },
              stalled.id,
              drainAgentStream({
                runId: stalled.id,
                body: drainBody,
                ...drainOptsBase,
                resumeTimeline: timeline,
              }),
            );
          }

          const prompt = extractPromptText(body.messages as unknown[]);
          const workerOrigin = body.normalWorkspace && !body.isGame && !body.buildKind
            ? process.env.NORMAL_AGENT_WORKER_ORIGIN?.trim().replace(/\/$/, "") : undefined;
          if (workerOrigin && !/^https:\/\/[a-zA-Z0-9.-]+$/.test(workerOrigin)) {
            return err("worker_config", "The background worker needs a valid HTTPS origin.", 503);
          }
          if (workerOrigin) {
            const { assertVisitorAllowed } = await import("@/lib/site-gate.server");
            const blocked = await assertVisitorAllowed(request);
            if (blocked) return blocked;
            const game = await supabase.from("games").select("id").eq("project_id", project.id).maybeSingle();
            if (game.error) return err("project_kind", "Could not confirm the project workspace.", 503);
            if (game.data || isOsBuild(project.prompt ?? "")) {
              return err("project_kind", "Open this project in its dedicated workspace.", 409);
            }
          }
          let run;
          try {
            run = await createAgentRun({
              id: turnRunId,
              projectId: body.projectId,
              userId: user.id,
              prompt,
              model: body.model,
              serverWorker: !!workerOrigin,
            });
          } catch (e) {
            const concurrent = await replayTurn();
            if (concurrent) return concurrent;
            // Log the real cause server-side: the user-facing banner must
            // stay generic, but a swallowed error here once hid a whole
            // class of DB failures behind "Could not start the background run."
            console.error("[agent-background] createAgentRun failed:", e);
            return err("run_create_failed", "Could not start the background run.", 500);
          }

          // Record the route class (never a model name) for analytics and
          // credits. Best-effort: a database that has not applied the
          // route_class migration yet rejects the write, and the run must
          // never fail over bookkeeping.
          const routeClass = classifyRoute({
            prompt,
            isGame: body.isGame === true,
            requestedModel: body.model ?? null,
          });
          void updateAgentRun(run.id, { route_class: routeClass }).catch(() => null);

          // Credits: reserve the class price for house runs, exactly once,
          // here at creation — resumes reattach to the same run and never
          // reach this code. BYOK runs ride the user's own provider key and
          // are never charged; the owner is handled inside the reserve RPC.
          // BYOK counts only under the Settings opt-in (slice 6): with it
          // off, a connection id is ignored and the run is charged as a
          // normal house run.
          const { data: profileRow } = await supabase
            .from("profiles")
            .select("byok_enabled")
            .eq("id", user.id)
            .maybeSingle();
          const byokEnabled =
            (profileRow as { byok_enabled?: boolean } | null)?.byok_enabled ===
            true;
          const isByokRun =
            byokEnabled &&
            typeof body.model === "string" &&
            body.model.startsWith("connection:");
          // Fable picks pay Fable credit ONLY (recordFableUsage in the
          // drain's build-chat stream) — never normal build credits.
          // Skip the reservation for an ELIGIBLE Fable pick (Ultra/staff
          // + under the cap + key configured + shared allowance left,
          // the same gate build-chat enforces). A Fable value that is
          // NOT eligible is ignored by the router and serves on Auto, so
          // it is still charged. Settle/refund below are no-ops when
          // nothing was reserved (the RPCs only flip a 'reserved' row).
          let isFablePick = false;
          if (typeof body.model === "string" && isFableModelId(body.model)) {
            const { isFableAllowed } = await import("@/lib/fable-limit.server");
            isFablePick = await isFableAllowed(user.id);
          }
          if (!isByokRun && !isFablePick) {
            const verdict = await reserveRunCredits(
              user.id,
              run.id,
              ROUTE_PRICES[routeClass],
              CLASS_LEDGER_REASONS[routeClass],
            );
            if (verdict === "insufficient") {
              await updateAgentRun(run.id, {
                status: "failed",
                error:
                  "You are out of build credits. Your plan's credits refresh on the 1st — or upgrade for a bigger monthly allowance.",
                completed_at: new Date().toISOString(),
              }).catch(() => null);
              return err(
                "no_credits",
                "You are out of build credits for now. They refresh on the 1st, or upgrade for more.",
                402,
              );
            }
            if (verdict === "error") {
              // Fail CLOSED: the credits backend could not confirm the
              // charge, so the run is refused instead of proceeding
              // uncharged (a credits outage must never mean unlimited
              // free builds). Alert the server log — the outage must be
              // visible, not silent.
              console.error(
                "[agent-background] ALERT: credit reserve failed (credits backend error); refusing run uncharged",
                { userId: user.id, runId: run.id, routeClass },
              );
              await updateAgentRun(run.id, {
                status: "failed",
                error:
                  "Billing is temporarily unavailable — your credits were not charged. Try again in a moment.",
                completed_at: new Date().toISOString(),
              }).catch(() => null);
              return err(
                "billing_unavailable",
                "Billing is temporarily unavailable — your credits were not charged. Try again in a moment.",
                503,
              );
            }
          }

          if (turnRunId) {
            const lastUser = [...(body.messages ?? [])].reverse().find(message =>
              typeof message === "object" && message !== null && "role" in message && message.role === "user"
            ) as { parts?: unknown[] } | undefined;
            const {error: saveError} = await supabase.from("messages").insert({
              id: run.id, project_id: project.id, user_id: user.id, role: "user",
              content: prompt, parts: JSON.parse(JSON.stringify({ui: lastUser?.parts ?? []})),
            });
            if (saveError) {
              const failed = await updateRunningAgentRun(run.id, {
                status: "failed", error: "Could not save the request to the project conversation.",
                completed_at: new Date().toISOString(),
              });
              if (failed) await refundRunCredits(run.id);
              return err("turn_save_failed", "Could not save the request. Retry from the workspace.", 503);
            }
          }

          // The drain runs INSIDE this request: Lovable kills void-ed work
          // once the handler returns, so the SSE response below stays open for
          // the whole run (that is what keeps the server-side drain alive).
          // The client reads the envelope and starts polling; the run record
          // carries all progress, so the SSE body itself stays quiet.
          //
          // The drain lives only as long as this request does — but the
          // successor spawned just above waits to take over the moment the
          // drain's lease goes stale, and the guardian re-attaches if the
          // chain is ever cut. If the tab closes and the platform tears the
          // request down, the run is left "running" (paused) until the
          // successor or the next request resumes the SAME run via the drain
          // lease above instead of starting over.
          if (workerOrigin) {
            const { error } = await agentRunsDb().rpc("enqueue_normal_agent", {
              p_run: run.id, p_owner: user.id, p_origin: workerOrigin, p_body: drainBody,
            });
            if (error) {
              // A lost acknowledgement can follow a committed dispatch. Only
              // fail/refund a job which is still in its pre-dispatch state.
              const { data: failed, error: writeError } = await agentRunsDb().from("agent_runs").update({
                status: "failed", error: "Could not queue the background job.",
                completed_at: new Date().toISOString(),
              }).eq("id", run.id).eq("status", "running").eq("current_step", "Preparing job").select("id").maybeSingle();
              if (failed) await refundRunCredits(run.id);
              if (failed || writeError) return err("worker_unavailable", "Could not confirm the background job. Check the worker configuration.", 503);
            }
            return sseRunResponse({ runId: run.id, resumed: false, serverWorker: true }, null, null);
          }
          void spawnSuccessor({ runId: run.id as string, origin: drainOptsBase.origin });
          return sseRunResponse(
            { runId: run.id, resumed: false },
            run.id,
            drainAgentStream({
              runId: run.id,
              body: drainBody,
              ...drainOptsBase,
              skipLeaseVerify: true,
            }),
          );
        } catch (e) {
          console.error("[agent-background] POST failed:", e);
          return err("server_error", "Could not start the background run. Please try again.", 500);
        }
      },

      GET: async ({ request }) => {
        // Guardian discovery: list runs stalled with no live drain.
        if (await guardianSecretOk(request)) {
          const url = new URL(request.url);
          if (url.searchParams.get("guardian") === "stale") {
            const stale = await listGuardianStaleRuns();
            return Response.json({ ok: true, stale });
          }
          return err("invalid_request", "Unknown guardian action.", 400);
        }
        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return new Response("Unauthorized", { status: 401 });
        try {
          const url = new URL(request.url);
          const runId = url.searchParams.get("runId");
          const projectId = url.searchParams.get("projectId");
          if (runId) {
            const run = await getAgentRun(runId);
            if (!run || run.user_id !== user.id) return new Response("Not found", { status: 404 });
            const liveSnapshots = process.env.NORMAL_AGENT_LIVE_SNAPSHOTS === "1" && run.progress?.turnHistory === true;
            if (liveSnapshots && url.searchParams.get("watch") === "1") {
              const allowance = await checkRateLimitShared(request, {scope:"studio-run-watch", limit:12, windowMs:60_000});
              if (!allowance.ok) return rateLimited(allowance.retryAfterMs);
              const {studioSnapshotStream} = await import("@/lib/studio-snapshot-stream.server");
              return studioSnapshotStream(run, request.signal);
            }
            return Response.json({ run: publicRun(run), liveSnapshots });
          }
          if (projectId) {
            const onlyRunning = url.searchParams.get("status") === "running";
            const runs = await listProjectRuns(projectId, user.id, 10);
            const visible = onlyRunning ? runs.filter((r) => r.status === "running") : runs;
            return Response.json({ runs: visible.map(publicRun) });
          }
          if (url.searchParams.get("status") === "running") {
            const { data } = await agentRunsDb()
              .from("agent_runs")
              .select("*")
              .eq("user_id", user.id)
              .eq("status", "running")
              .order("updated_at", { ascending: false })
              .limit(5);
            const runs = (data ?? []) as Array<{ progress?: { drainClaimedAt?: number } }>;
            return Response.json({
              runs: runs.map((r) => ({
                ...publicRun(r as never),
                drainAlive:
                  typeof r.progress?.drainClaimedAt === "number" &&
                  Date.now() - r.progress.drainClaimedAt < DRAIN_LEASE_MS,
              })),
            });
          }
          return err("invalid_request", "Provide runId or projectId.", 400);
        } catch (e) {
          console.error("[agent-background] GET failed:", e);
          return err("server_error", "Could not fetch runs. Please try again.", 500);
        }
      },

      PATCH: async ({ request }) => {
        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return new Response("Unauthorized", { status: 401 });
        try {
          const url = new URL(request.url);
          const runId = url.searchParams.get("runId");
          if (!runId) return err("invalid_request", "Missing runId.", 400);
          const run = await getAgentRun(runId);
          if (!run || run.user_id !== user.id) return new Response("Not found", { status: 404 });
          const raw = await readJsonBody<{ status?: string }>(request);
          if (!raw.ok) return raw.response;
          if (raw.body?.status === "stopped" && run.status === "running") {
            // STOP SUMMARY (not a failure): what got done and what is left,
            // computed from the real task list + files touched so far.
            const summary = formatProgressSummary(
              (run.progress ?? {}) as Record<string, unknown>,
            );
            const timeline = Array.isArray(run.timeline) ? [...(run.timeline as string[])] : [];
            timeline.push(`■ Stopped — ${summary}`);
            if (timeline.length > 120) timeline.splice(0, timeline.length - 120);
            const stopped = await updateRunningAgentRun(runId, {
              status: "stopped",
              current_step: "Stopped",
              timeline,
              result_summary: summary,
              completed_at: new Date().toISOString(),
            });
            if (!stopped) {
              const settled = await getAgentRun(runId);
              return Response.json({
                ok: true,
                status: settled?.status,
                progress: { awaitingApproval: settled?.progress?.awaitingApproval === true },
              });
            }
            if (run.progress.executor === "server" && !run.progress.drainId) await refundRunCredits(runId);
            // Persist the summary as a chat message too, so it survives a
            // reload (best-effort: the returned summary still renders locally).
            try {
              await agentRunsDb()
                .from("messages")
                .insert({
                  project_id: run.project_id,
                  user_id: run.user_id,
                  role: "assistant",
                  content: summary,
                  parts: { ui: [{ type: "text", text: summary }] },
                });
            } catch {
              /* best-effort */
            }
            return Response.json({ ok: true, status: "stopped", summary });
          }
          return Response.json({
            ok: true,
            status: run.status,
            progress: { awaitingApproval: run.progress?.awaitingApproval === true },
            summary: run.result_summary ?? null,
          });
        } catch (e) {
          console.error("[agent-background] PATCH failed:", e);
          return err("server_error", "Could not update the run. Please try again.", 500);
        }
      },
    },
  },
});
