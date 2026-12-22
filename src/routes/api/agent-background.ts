import { memoryOnlyTurn } from "@/lib/customer-memory";
import {sitePlan,missingPages} from "@/lib/site-page-plan";
import {requestsEdit, savedPaths, changedPaths} from "@/lib/build-evidence";
import { fileAction } from "@/lib/workspace-steps";
import { PHASE_LABEL, type AgentPhase } from "@/lib/agent-phase";
import { hasSavedQueuedUserTurn } from "@/lib/background-run-recovery";
// Build and game runs are queued in Postgres and executed through server-owned requests.
// The browser submits, observes the stored timeline, or explicitly stops a run.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { err, readJsonBody } from "@/lib/api";
import {
  createAgentRun,
  updateAgentRun,
  getAgentRun,
  getActiveRun,
  listProjectRuns,
  markStaleRunsFailed,
  agentRunsDb,
  formatProgressSummary,
  formatFinalSummary,
} from "@/lib/agent-runs.server";
import { retryRawSuffix, sanitizeUserText, terminalRetryError } from "@/lib/ai-errors";
import {
  derivedGuardianSecret,
  drainGuardianSecret,
  guardianSecretOk,
} from "@/lib/guardian-auth.server";
import { enqueueAgentJob, holdAgentWorker, readWorkerJob, workerOrigin, type BackgroundJob } from "@/lib/background-agent-jobs.server";
import { omniRouteOnly } from "@/lib/omniroute-config.server";
import { classifyRoute, ROUTE_PRICES } from "@/lib/ai-router.server";
import { isFableModelId } from "@/lib/fable-models";
import {
  reserveRunCredits,
  settleRunCredits,
  refundRunCredits,
  CLASS_LEDGER_REASONS,
} from "@/lib/credits.server";
import { meterRunUsage } from "@/lib/usage-meter.server";
import {
  evidenceFilesChanged,
  isCompleteBuildRun,
  isEvidenceCompleteRun,
  isLoopFinishedRun,
  isTerminalBuildReport,
  mergeSummaryChecksOk,
} from "@/lib/agent-build-completion";
import {
  categorizeRunFailure,
  nextNoProgressRounds,
  shouldStopForNoProgress,
  shouldRetryFatalMidRepair,
  sanitizeDetail,
  isWorkTool,
  emptyBuildContinueInstruction,
} from "@/lib/run-health";
import { NO_HEALTHY_PROVIDER_MESSAGE } from "@/lib/best-provider.server";
import { capabilityConfig, normalizeReasoningLevel } from "@/lib/reasoning-effort";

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
    (rest as { progress?: unknown }).progress = scrubLegacyErrors(rest.progress);
  }
  return rest;
}

const bgBodySchema = z.object({
  messages: z.array(z.unknown()).optional(),
  projectId: z.string().min(1).max(100),
  model: z.string().max(200).optional(),
  powerMode: z.boolean().optional(),
  mode: z.enum(["build", "plan"]).optional(),
  reasoning: z.enum(["standard", "deep", "expert", "max"]).optional(),
  isGame: z.boolean().optional(),
  normalBuilder: z.boolean().optional(),
  /** Live preview errors at send time; validated again by build-chat. */
  previewErrors: z.array(z.unknown()).max(12).optional(),
  /** Resume a stalled run instead of starting a new one. */
  resumeRunId: z.string().uuid().optional(),
  /**
   * Diagnostics, opt-in only: the client sends diag:true when the
   * workspace URL carries ?diag=1. This field MUST be declared here:
   * zod strips undeclared keys on parse, so without it the flag was
   * silently dropped at this gate and build-chat's diagRequested was
   * always false on the normal client path — which is why ?diag=1
   * showed no raw failure detail at all (2026-12-05 Max re-test).
   */
  diag: z.boolean().optional(),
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
    return (data ?? []).filter((r) => !drainLeaseAlive(r)).map((r) => ({ id: r.id as string }));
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

/** Acquire the drain lease with a compare-and-set on the snapshot we read. */
async function tryClaimDrain(runId: string): Promise<string | null> {
  const run = await getAgentRun(runId);
  if (!run || run.status !== "running" || drainLeaseAlive(run)) return null;
  const drainId = crypto.randomUUID();
  const { data, error } = await agentRunsDb()
    .from("agent_runs")
    .update({
      progress: { ...run.progress, drainId, drainClaimedAt: Date.now() },
      updated_at: new Date().toISOString(),
    })
    .eq("id", runId)
    .eq("status", "running")
    .eq("updated_at", run.updated_at)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  return data ? drainId : null;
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
    toolCallId?: string;
    output?: {
      ok?: boolean;
      success?: boolean;
      error?: unknown;
      exitCode?: number;
      exit_code?: number;
      applied?: boolean;
      written?: boolean;
      errors?: unknown[];
    };
    input?: unknown;
  },
  toolCallNames: Map<string, string>,
  normalBuilder: boolean,
): string | null {
  const t = evt?.type;
  if (!t) return null;
  const d = (evt.data ?? {}) as Record<string, unknown>;
  switch (t) {
    case "data-phase":
      if (!normalBuilder) return null;
      // Only publish the known phase label, never the provider's reasoning.
      return typeof d.phase === "string" && Object.hasOwn(PHASE_LABEL, d.phase)
        ? `→ ${PHASE_LABEL[d.phase as AgentPhase]}…`
        : null;
    case "data-skill":
      if (!normalBuilder) return null;
      return typeof d.name === "string" && d.name.trim()
        ? `✓ Skill loaded — ${sanitizeUserText(d.name, 80)}`
        : null;
    case "data-classify":
      return `✓ Understood: ${String(d.label ?? d.intent ?? "working")}`;
    case "data-summary": {
      const files = Number(d.added ?? 0) + Number(d.modified ?? 0) + Number(d.removed ?? 0);
      const cmds = Number(d.commandsRun ?? 0);
      return `✓ Finished — ${files} file${files === 1 ? "" : "s"} changed · ${cmds} command${cmds === 1 ? "" : "s"}`;
    }
    case "data-research": {
      const findings = Array.isArray(d.findings) ? d.findings : [];
      const sources = findings.reduce(
        (n: number, f: unknown) =>
          n +
          (Array.isArray((f as { results?: unknown[] }).results)
            ? (f as { results: unknown[] }).results.length
            : 0),
        0,
      );
      return d.sourcesFound
        ? `🔍 Researched the live web — ${sources} source${sources === 1 ? "" : "s"}`
        : "🔍 Live research found no usable sources — building from the request alone";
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
    case "data-run-error": {
      const msg = sanitizeUserText(
        String((d as { message?: string }).message ?? "The run hit an error"),
        160,
      );
      // Diagnostics (?diag=1): the raw failure text rides along on the
      // part, sanitized like every other user-visible string, so the
      // timeline shows the real cause instead of only the generic message.
      const raw = (d as { failDetail?: string }).failDetail;
      return raw ? `⚠ ${msg} — raw: ${sanitizeUserText(String(raw), 160)}` : `⚠ ${msg}`;
    }
    case "data-run-retry": {
      // The raw failure text rides along when the owner asked for
      // diagnostics (?diag=1): the error line rendered it, but the retry
      // line never did — every retry notice was plain text (2026-12-06
      // Max live test), so the cause stayed invisible across all retries.
      const raw = retryRawSuffix((d as { failDetail?: string }).failDetail);
      return `↻ ${sanitizeUserText(String((d as { message?: string }).message ?? "The AI service is busy"), 120)}${raw} — retrying from where it stopped`;
    }
    case "tool-input-available": {
      if (normalBuilder) {
        const action = fileAction(evt.toolName ?? "", evt.input, false);
        if (action) return `→ ${action}…`;
        const files = (evt.input as { files?: unknown })?.files;
        if (Array.isArray(files) && files.length > 1 &&
            ["build_website", "write_file", "apply_patch"].includes(evt.toolName ?? ""))
          return `→ Writing ${files.length} files…`;
        if (evt.toolName === "diagnose") return "→ Tracing the issue…";
        if (evt.toolName === "remember") return "→ Suggesting a preference…";
        if (evt.toolName === "recall_memory") return "→ Reading saved context…";
        if (evt.toolName === "use_skills") return "→ Loading skills…";
        if (evt.toolName === "verify_preview") return "→ Checking the preview…";
        if (evt.toolName === "run_checks") return "→ Running checks…";
        if (evt.toolName === "run_command") return "→ Running a command…";
      }
      return `→ ${formatTool(String(evt.toolName ?? "tool"), normalBuilder ? undefined : evt.input)}`;
    }
    case "tool-output-available": {
      if (!normalBuilder) return formatToolDone(String(evt.toolName ?? "tool"));
      const name = evt.toolName ?? toolCallNames.get(evt.toolCallId ?? "") ?? "tool";
      const exit = evt.output?.exitCode ?? evt.output?.exit_code;
      if (typeof exit === "number" && exit !== 0)
        return `⚠ ${name.replace(/_/g, " ")} failed — exit ${exit}`;
      if (evt.output?.ok === false || evt.output?.success === false || evt.output?.error)
        return `⚠ ${name.replace(/_/g, " ")} reported an error`;
      if (evt.output?.applied === false || evt.output?.written === false)
        return evt.output.errors?.length ? "⚠ Edit failed — no changes applied" : "No changes applied";
      const result = fileAction(name, evt.output, true);
      return result ? "✓ " + result : formatToolDone(name);
    }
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
  signal?: AbortSignal;
  /** Live mirror of timeline lines into the SSE response (optional). */
  onLine?: (line: string) => void;
  /** Resume: previous timeline, used for the continue preamble and seeding. */
  resumeTimeline?: string[];
};

/**
 * The drain's continuation budgets used to be flat constants (3 extra turns,
 * 6 total nudges). They now scale with the reasoning level via
 * capabilityConfig() in reasoning-effort.ts — Low/Medium keep the historical
 * 3/6, High gets 5/8, Max 6/10 — so the High/Max test loop has room to
 * verify → fix → re-verify until clean, while a run the agent can never
 * finish still fails honestly instead of burning credits forever.
 * The per-drain config is computed as `runCaps` below, from the run's
 * requested level.
 */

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
async function loadFreshHistory(projectId: string, userId: string) {
  const { data, error } = await agentRunsDb()
    .from("messages")
    .select("id, role, content, parts, created_at")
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
    created_at: string;
  }[];
  return rows.reverse().map((r) => {
    const p = (r.parts ?? {}) as { ui?: unknown[] };
    const parts =
      Array.isArray(p.ui) && p.ui.length ? p.ui : [{ type: "text", text: r.content ?? "" }];
    return { id: r.id, role: r.role === "user" ? "user" : "assistant", parts, createdAt: r.created_at };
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
  const stop = new AbortController();
  const signal = opts.signal ? AbortSignal.any([opts.signal, stop.signal]) : stop.signal;

  // Claim the drain lease first. If another drain holds it (two tabs
  // resuming at once), exit quietly — the run record is the source of truth.
  const drainId = await tryClaimDrain(runId);
  if (!drainId) return;

  // Start the keeper chain NOW, for every drain — not only for guardian
  // resumes. The queued path (the path every user run takes) used to start
  // no successor at all: if the platform killed the worker request, the
  // drain returned silently on signal.aborted with no terminal line and no
  // "Paused" line, and the run sat "running" with a stale lease until the
  // external guardian VM happened to notice (2026-12-05 Max live test:
  // 126 stages, all tasks done, then silence from ~12:51 with the header
  // still "Agent working..."). The wait=1 successor watches the lease and
  // takes over the moment it goes stale, then spawns its own successor, so
  // a killed request resumes within one lease window instead of orphaning
  // the run. Awaited: the promise resolves once the request is on the wire.
  await spawnSuccessor({ runId, origin });

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.cookie) headers["cookie"] = opts.cookie;
  if (opts.authorization) headers["authorization"] = opts.authorization;
  if (opts.guardianSecret) {
    headers["x-guardian-secret"] = opts.guardianSecret;
    headers["x-guardian-run-id"] = opts.runId;
  }

  /** Task list from the last data-tasks event (for plan + done/left summaries). */
  let prevTasks: Array<{ title: string; status: string }> = [];
  /** Set once the plan line is pushed (never re-pushed on resume). */
  let planPushed = (opts.resumeTimeline?.length ?? 0) > 0;
  /** Unique file paths the agent started writing/editing (for done/left summaries). */
  const filesTouched = new Set<string>();
  /**
   * Write counter: increments on EVERY file write the drain observes, not
   * just on a new path. filesTouched is a set of paths, so a run that
   * rewrites the SAME file in chunks (the Normal Agent building index.html
   * piece by piece) never grows it after the first chunk — and the client's
   * poll diffs paths only, so the mid-run preview refresh fired exactly
   * once, for the first chunk (a bare shell, blank white), while the
   * finished page sat in the database (2026-12-07 Max live test). The
   * client diffs this counter too, so every chunk refreshes the preview.
   */
  let filesVersion = 0;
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
  const memoryOnly = memoryOnlyTurn(requestBody?.messages);
  // The reasoning level raises what this drain allows: High/Max get more
  // continuation turns and more total nudges (the test loop's room to
  // verify → fix → re-verify); Low/Medium keep the historical 3/6.
  const runCaps = capabilityConfig(
    normalizeReasoningLevel(requestBody?.reasoning),
  );
  const normalBuilder = progress.normalBuilder === true || requestBody?.normalBuilder === true;
  if(requestBody?.isGame===true) progress.isGame=true;
  if(requestBody?.mode==="plan") progress.planMode=true;
  const verifyCompletion = normalBuilder || (progress.isGame===true && !progress.planMode);
  if (progress.requiresChange===undefined && verifyCompletion && !progress.planMode) {
    progress.requiresChange=requestsEdit(extractPromptText((requestBody?.messages as unknown[])??[]));
  }
  if (normalBuilder) {
    progress.normalBuilder = true;
    progress.liveAction = null;
    delete progress.reasoning;
  }
  // Keep the run's level and diag flag on the record: a guardian/keeper
  // resume rebuilds its body from the run record (not the original
  // request), and without these a resumed Max run silently drops to
  // standard caps (3 continuation rounds, 6 nudges) and loses
  // diagnostics — the 2026-12-05 Max live test's resumed rounds ran
  // with the wrong budget and no raw error detail.
  if (typeof requestBody?.reasoning === "string") {
    progress.reasoningLevel = requestBody.reasoning;
  }
  if (requestBody?.diag === true) progress.diag = true;
  // Seed the task/file baselines from the restored record so resume diffs
  // report only genuinely new transitions, not the whole old task list.
  if (Array.isArray(progress.tasks)) {
    prevTasks = (progress.tasks as Array<{ title?: unknown; status?: unknown }>)
      .filter((t) => typeof t.title === "string")
      .map((t) => ({ title: t.title as string, status: String(t.status ?? "") }));
  }
  if (Array.isArray(progress.filesTouched)) {
    for (const f of progress.filesTouched) if (typeof f === "string") filesTouched.add(f);
  }
  // Resume from the restored write counter so a keeper/guardian resume
  // keeps counting forward instead of restarting at zero (which would
  // make the client's version diff see no movement on the next write).
  if (typeof progress.filesVersion === "number" && Number.isFinite(progress.filesVersion)) {
    filesVersion = progress.filesVersion;
  }

  const timeline: string[] = opts.resumeTimeline?.length
    ? [...opts.resumeTimeline.slice(-80), "▶ Resumed — continuing where it left off"]
    : ["▶ Agent started — working in background"];
  // Anchor public assistant paragraphs to the absolute operation index so
  // rolling the timeline or reclaiming a drain cannot reorder the chat.
  let offset = Number(progress.timelineOffset ?? 0) + Math.max(0, (opts.resumeTimeline?.length ?? 0) - 80);
  const updates = Array.isArray(progress.publicUpdates)
    ? progress.publicUpdates.slice(-8) as {after:number; text:string}[] : [];
  let paragraph: {after:number; text:string} | undefined;
  let reasoningText = typeof progress.reasoning === "string" ? (progress.reasoning as string) : "";
  let currentStep = opts.resumeTimeline?.length ? "Resuming…" : "Starting…";
  let lastFlush = 0;
  let sawSummary = false;
  /** build-chat's own-model branch served this round's answer. */
  let ownModelServed = false;
  // Direct memory commands end in a receipt without inference, tools or a build summary.
  let memoryReplied = false;
  /** Shape of the latest data-summary: files changed + commands run. */
  let summaryFiles = 0;
  let summaryCommands = 0;
  /** Thinking tokens the run spent (build-chat reports them in data-summary). */
  let summaryThinkingTokens = 0;
  /** Research + test-loop work the run actually did (data-summary, per round). */
  let summaryResearchCalls = 0;
  let summaryVerifyPasses = 0;
  let summaryRepairPasses = 0;
  let runError: string | null = null;
  /** Temporary failure that ended the round — retryable, never fatal by itself. */
  let retrySignal: { message: string; failDetail?: string | null } | null = null;
  let transientRetries = 0;

  const pushLine = (line: string, distinct = false) => {
    const t = line.trim();
    if (!t || (!distinct && timeline[timeline.length - 1] === t)) return;
    timeline.push(t);
    if (timeline.length > 120) offset += timeline.splice(0, timeline.length - 120).length;
    currentStep = t;
    opts.onLine?.(t);
  };
  const flush = async (force = false) => {
    if (!force && Date.now() - lastFlush < 1500) return;
    lastFlush = Date.now();
    progress.drainClaimedAt = Date.now();
    if (normalBuilder) {
      progress.timelineOffset = offset;
      progress.publicUpdates = updates.map(item => ({...item}));
    }
    if (reasoningText) progress.reasoning = reasoningText;
    // Persist the facts the done/left summaries read (tasks are set on
    // data-tasks events; files/summary facts are drain locals).
    progress.filesTouched = [...filesTouched].slice(0, 50);
    progress.filesVersion = filesVersion;
    progress.summaryFiles = summaryFiles;
    progress.summaryCommands = summaryCommands;
    if (lastSummary) progress.lastSummary = lastSummary;
    try {
      const { data, error } = await agentRunsDb().from("agent_runs")
        .update({
          current_step: currentStep,
          timeline: [...timeline],
          progress: { ...progress },
          updated_at: new Date().toISOString(),
        })
        .eq("id", runId)
        .eq("status", "running")
        .eq("progress->>drainId", drainId)
        .select("id")
        .maybeSingle();
      if (!error && !data) stop.abort();
    } catch {
      /* transient storage errors are retried on the next heartbeat */
    }
  };

  await flush(true);
  if (signal.aborted) return;

  // Heartbeat independent of stream traffic: a silently-thinking model sends
  // no chunks, and without this the run record goes quiet even though the
  // drain is alive — which used to trip the client's stall watchdog and
  // freeze the UI at the last step. 12s keeps the 35s lease fresh with room
  // for a slow tick, so a live drain is never mistaken for a dead one.
  const hb = setInterval(() => {
    void flush(true);
  }, 12_000);

  try {
  // Build the build-chat body. On resume, append a "continue, don't restart"
  // preamble so the agent picks up where the stalled run stopped.
  let outBody: unknown = opts.body;
  if (!memoryOnly && opts.resumeTimeline?.length) {
    const b = (opts.body ?? {}) as Record<string, unknown>;
    const messages = Array.isArray(b.messages) ? [...(b.messages as unknown[])] : [];
    messages.push({
      role: "user",
      parts: [
        {
          type: "text",
          text:
            resumePreamble(opts.resumeTimeline) +
            (normalBuilder && prevTasks.length
              ? "\nSaved task checkpoint:\n" +
                prevTasks.map((t) => `• ${t.status}: ${t.title}`).join("\n")
              : ""),
        },
      ],
    });
    outBody = { ...b, messages };
  }

  // Auto-continue: when the agent stops without finishing the task, send it
  // one more turn with the freshly persisted conversation — up to the level's
  // continuation budget extra turns inside this same drain. The run only
  // ends "paused" when the nudges are exhausted; a summary or error always
  // ends it immediately.
  let continuationRounds = 0;
  /** Actions (tool calls) seen in the current round; reset per round. */
  let roundActions = 0;
  /** ALL tool calls seen in the current round (work or not); reset per round. */
  let roundToolCalls = 0;
  /** Consecutive rounds that ran nothing and wrote nothing. */
  let noProgressRounds = 0;
  /**
   * True once this run proposed a plan the user must approve (plan mode
   * only — set from the data-summary's planProposed flag). A plan-mode
   * round writes no files and runs no commands by design, so without
   * this the drain reads the round as an empty build: it nudges the
   * model to "build now with build_website" (a tool plan mode cannot
   * call) and fails the run with "no actions across two rounds" — the
   * 2026-12-06 Plan-mode failure, where the agent proposed the plan
   * exactly as instructed and the run died for it. A proposed plan is
   * the plan run's deliverable: the run finishes awaiting approval.
   */
  let planProposed = false;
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
    summaryCommands === 0 &&
    // A round that proposed a plan is never an empty build: plan mode
    // writes no files by design, and the plan is the deliverable. (The
    // route class says "build" for plan runs too — classifyRoute at run
    // creation never receives the mode, so it cannot return "ask" —
    // which is why this guard lives here, not in the classifier.
    // Passing the mode into classifyRoute would also reprice plan runs
    // from 2 to 1 credits; deliberately not done.)
    !planProposed &&
    !(normalBuilder && lastSummary?.checksOk === true);

  let waitingForUser = false;
  let streamDropped = false;
  const missingChange = () => progress.requiresChange === true && !filesTouched.size && !planProposed && !waitingForUser;
  if(normalBuilder && progress.requiresChange && !progress.planMode && !progress.pagePlan){
    progress.pagePlan=sitePlan(extractPromptText((requestBody?.messages as unknown[])??[]));
  }
  const pagePlan=(progress.pagePlan as ReturnType<typeof sitePlan>|undefined)??sitePlan("");
  let pageIssue:string|null=null;
  const canFinish = () => {
    if(pageIssue&&!waitingForUser&&!planProposed)return false;
    if (!verifyCompletion) return sawSummary && !isEmptyBuildSummary();
    if (!sawSummary || runError || streamDropped) return false;
    if (waitingForUser) return true;
    if (missingChange()) return false;
    // A clean final report with terminal tasks can honestly describe blockers
    // or failed checks. Do not nudge it past the tool's stop-and-report limit.
    if (isTerminalBuildReport(prevTasks, lastSummary?.checksOk)) return true;
    // Evidence finish: the build is provably done from server-computed
    // facts (checks passed, files on disk, work landed this run) even
    // when the model never closed its task list — the model builds
    // everything in one build_website call and posts "Done" prose
    // without ever calling update_tasks again, so prevTasks stays 0/5
    // forever and the open-tasks check below can never pass (2026-12-05
    // Max live test). See isEvidenceCompleteRun: a failed task still
    // blocks it, and a run that wrote nothing can never satisfy it.
    if (
      isEvidenceCompleteRun({
        checksOk: lastSummary?.checksOk,
        projectFiles: lastSummary?.projectFiles,
        filesChanged: evidenceFilesChanged(lastSummary?.filesChanged, filesTouched),
        tasks: prevTasks,
      })
    ) {
      return true;
    }
    const openTasks = prevTasks.some((task) => ["running", "pending"].includes(task.status));
    return !isEmptyBuildSummary() && !openTasks && progress.needsBuildCheck !== true;
  };

  /**
   * Rebuild the next round's body from the conversation the last round really
   * persisted, followed by one instruction. Shared by the "keep going" nudge
   * and the transient-failure retry so both resume from the same true state.
   */
  const buildContinueBody = async (preamble: string): Promise<boolean> => {
    if (memoryOnly) return false;
    try {
      const history = await loadFreshHistory(runProjectId as string, runUserId as string);
      if (!Array.isArray(history) || !history.length) return false;
      const b = (opts.body ?? {}) as Record<string, unknown>;
      outBody = {
        ...b,
        messages: [...history, { role: "user", parts: [{ type: "text", text: preamble }] }],
      };
      return true;
    } catch {
      /* fall through to pause */
      return false;
    }
  };

  for (;;) {
    roundActions = 0;
    roundToolCalls = 0;
    // A stop that landed between rounds must end the drain now, not after
    // another full model turn (the terminal guard below also refuses to
    // overwrite a stopped record).
    if (continuationRounds > 0) {
      const cur = await getAgentRun(runId).catch(() => null);
      if (cur && cur.status !== "running") break;
    }
    let res: Response;
    try {
      res = await fetch(`${origin}/api/build-chat`, {
        method: "POST",
        headers,
        body: JSON.stringify(outBody),
        // build-chat itself caps at 600s (AbortSignal.timeout(600_000)); a
        // 620s ceiling here means a wedged inner request can never freeze the
        // run record forever.
        signal: AbortSignal.any([signal, AbortSignal.timeout(620_000)]),
      });
    } catch (e) {
      if (signal.aborted) return;
      // A fetch-level timeout is our OWN 620s ceiling firing, not a dead
      // run: the inner stream aborts at 600s but the attempt loop then
      // replays the round on the next candidate, so a slow pool can burn
      // the drain budget on one round that was still legitimately working.
      // Retry from the last checkpoint like a dropped stream, bounded by
      // the same transient budget — never fail the run for it. Any other
      // fetch failure still throws below, as before. (The abort reason is
      // a DOMException, not an Error, so match on its name, not instanceof.)
      const timedOut = (e as { name?: unknown } | null)?.name === "TimeoutError";
      if (!memoryOnly && timedOut && runProjectId && runUserId) {
        const attempts = Math.max(
          transientRetries,
          Number((progress.transientRetries as number | undefined) ?? 0),
        );
        if (attempts < MAX_TRANSIENT_RETRIES) {
          // The build may already be verified and complete — a timeout
          // AFTER that must finish the run, not burn a retry on another
          // research round (2026-12-05 Max live test). Same evidence
          // check as the transient-retry block below.
          if (
            !missingChange() && isCompleteBuildRun({
              tasks: prevTasks,
              checksOk: lastSummary?.checksOk,
              projectFiles: lastSummary?.projectFiles,
            }) ||
            isEvidenceCompleteRun({
              checksOk: lastSummary?.checksOk,
              projectFiles: lastSummary?.projectFiles,
              filesChanged: evidenceFilesChanged(lastSummary?.filesChanged, filesTouched),
              tasks: prevTasks,
            })
          ) {
            pushLine("✓ Run complete — every planned task is done");
            break;
          }
          transientRetries = attempts + 1;
          progress.transientRetries = transientRetries;
          const wait = TRANSIENT_BACKOFF_MS[Math.min(attempts, TRANSIENT_BACKOFF_MS.length - 1)];
          pushLine(
            `↻ The agent round timed out — retrying from where it stopped (${transientRetries}/${MAX_TRANSIENT_RETRIES})`,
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
      clearInterval(hb);
      throw new Error(
        `Could not reach the agent: ${String((e as Error)?.message ?? e).slice(0, 200)}`,
      );
    }
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => "");
      // "No healthy provider" is a TRANSIENT failure, not a dead run:
      // every configured provider is cooling down or out of quota right
      // now, which can clear in minutes. Retry it with the same backoff
      // budget as a dropped stream instead of throwing a bare 503 and
      // leaving the run paused with no reason the user can act on.
      // (2026-12-04 Spider-Verse: the pool was dry, so a fresh "Plan
      // only" request hit this 503 at once and the run died instantly.)
      // The heartbeat stays alive on this path: the drain keeps going.
      if (!memoryOnly && res.status === 503 && text.trim() === NO_HEALTHY_PROVIDER_MESSAGE) {
        const attempts = Math.max(
          transientRetries,
          Number((progress.transientRetries as number | undefined) ?? 0),
        );
        if (attempts < MAX_TRANSIENT_RETRIES) {
          // The build may already be verified and complete — a 503 AFTER
          // that must finish the run, not burn a retry on another
          // research round (2026-12-05 Max live test). Same evidence
          // check as the transient-retry block below.
          if (
            !missingChange() && isCompleteBuildRun({
              tasks: prevTasks,
              checksOk: lastSummary?.checksOk,
              projectFiles: lastSummary?.projectFiles,
            }) ||
            isEvidenceCompleteRun({
              checksOk: lastSummary?.checksOk,
              projectFiles: lastSummary?.projectFiles,
              filesChanged: evidenceFilesChanged(lastSummary?.filesChanged, filesTouched),
              tasks: prevTasks,
            })
          ) {
            pushLine("✓ Run complete — every planned task is done");
            break;
          }
          transientRetries = attempts + 1;
          progress.transientRetries = transientRetries;
          const wait = TRANSIENT_BACKOFF_MS[Math.min(attempts, TRANSIENT_BACKOFF_MS.length - 1)];
          pushLine(
            `↻ ${sanitizeUserText(text, 120)} — retrying from where it stopped (${transientRetries}/${MAX_TRANSIENT_RETRIES})`,
          );
          retrySignal = null;
          runError = null;
          streamDropped = false;
          sawSummary = false;
          ownModelServed = false;
          summaryFiles = 0;
          summaryCommands = 0;
          await flush(true);
          await new Promise((r) => setTimeout(r, wait));
          const rebuilt = await buildContinueBody(
            CONTINUE_PREAMBLE +
              `

The previous attempt failed because every AI provider was temporarily out of capacity. Nothing you already did is lost: the files you wrote are still there. Do not start over and do not repeat finished work — pick up exactly where you stopped and finish the remaining tasks.`,
          );
          if (!rebuilt) break;
          continue;
        }
        // Out of retries: settle the run failed with the honest reason.
        runError = sanitizeUserText(text, 500);
        break;
      }
      clearInterval(hb);
      // A 401 mid-run means the bearer this drain started with has expired.
      // Say that plainly instead of surfacing a bare status code.
      const detail = sanitizeDetail(`${res.status} ${text}`);
      throw new Error(
        res.status === 401
          ? `The session token expired mid-run (401). ${detail}`
          : `Agent request failed (${res.status}): ${detail}`,
      );
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    streamDropped = false;
    // toolCallId -> tool name so a tool-output-error line can say WHICH
    // tool failed (the SDK error part carries only the call id).
    const toolCallNames = new Map<string, string>();
    // One active record per real operation. A completed parallel call must
    // never clear another call. Never carry a live state across drain leases.
    const active = new Map<string, string>();
    const finished = new Set<string>();
    const observe = (key: string, label: string | null) => {
      if (label) active.set(key, label);
      else active.delete(key);
      progress.liveAction = Array.from(active.values()).at(-1) ?? null;
    };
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
            id?: string;
            type?: string;
            data?: unknown;
            toolName?: string;
            toolCallId?: string;
            output?: Parameters<typeof mapStreamEvent>[0]["output"];
            input?: unknown;
            delta?: unknown;
          };
          try {
            evt = JSON.parse(payload);
          } catch {
            continue;
          }
          if (normalBuilder && progress.openingClosed) {
            if (evt.type === "text-delta" && typeof evt.delta === "string" && evt.delta) {
              if (!paragraph) {
                paragraph = { after: offset + timeline.length, text: "" };
                updates.push(paragraph);
                if (updates.length > 8) updates.shift();
              }
              // Only public answer deltas. Never forward tool arguments or reasoning.
              paragraph.text = (paragraph.text + evt.delta).slice(0, 4000);
            } else if (evt.type === "text-end" || evt.type === "text-start" ||
                       evt.type === "tool-input-start" || evt.type === "tool-input-available") {
              paragraph = undefined;
            }
          }
          if (normalBuilder && !progress.openingClosed) {
            if (evt.type === "text-delta" && typeof evt.delta === "string") {
              const opening =
                typeof progress.publicOpening === "string" ? progress.publicOpening : "";
              progress.publicOpening = (opening + evt.delta).slice(0, 1200);
            }
            if (
              evt.type === "tool-input-start" ||
              evt.type === "tool-input-available" ||
              evt.type === "text-end"
            ) {
              progress.openingClosed = true;
            }
          }
          // The model's real thinking: accumulate reasoning deltas so the
          // thinking pull-down can render them live (and after resume).
          if (!normalBuilder && evt?.type === "reasoning-delta" && typeof evt.delta === "string") {
            reasoningText = (reasoningText + evt.delta).slice(-MAX_REASONING_CHARS);
          }
          if (evt?.type === "data-summary") {
            sawSummary = true;
            const d = (evt.data ?? {}) as Record<string, unknown>;
            // Plan mode: the run proposed a plan and is waiting for the
            // user. That is a finished round, not an empty build — the
            // plan IS the deliverable, and the user decides next in the
            // approval pop-up above the prompt bar. Recorded once, with
            // a timeline line, so the no-progress counter and the
            // empty-build nudge both stand down for this run.
            if (d.planProposed === true && !planProposed) {
              planProposed = true;
              progress.planProposed = true;
              pushLine("📋 Plan ready — waiting for your approval");
            }
            summaryFiles = Number(d.added ?? 0) + Number(d.modified ?? 0) + Number(d.removed ?? 0);
            summaryCommands = Number(d.commandsRun ?? 0);
            // Thinking tokens accumulate across rounds (each round runs its
            // own thinking pass); the meter prices them against the level cap.
            summaryThinkingTokens += Number(d.thinkingTokens ?? 0);
            // Research calls, verify passes and repair rounds accumulate
            // the same way — the meter prices them against the level cap,
            // so the charge reflects the real research/testing done.
            summaryResearchCalls += Number(d.researchCalls ?? 0);
            summaryVerifyPasses += Number(d.verifyPasses ?? 0);
            summaryRepairPasses += Number(d.repairRoundsUsed ?? 0);
            if (normalBuilder && summaryFiles > 0) progress.needsBuildCheck = true;
            if (verifyCompletion && d.checksOk === true) progress.needsBuildCheck = false;
            if (verifyCompletion && d.checksOk === false) progress.needsBuildCheck = true;
            if(pagePlan.minimum && !planProposed && !waitingForUser && Array.isArray(d.projectFiles)){
              pageIssue = missingPages(pagePlan, d.projectFiles.filter(
                (file):file is {path:string}=>typeof file?.path==="string" && file.bytes!==0,
              ));
              if(pageIssue){
                d.checksOk=false;
                d.checksSummary=pageIssue;
                progress.needsBuildCheck=true;
                pushLine(pageIssue);
              }
            }
            // Trimmed copy for the final summary written to the run record.
            // Read the previous verdict before the assignment: inside the
            // object literal TypeScript narrows `lastSummary` to the type
            // being assigned, which is `never` while it is still circular.
            const previousChecksOk: unknown = (lastSummary as Record<string, unknown> | null)?.checksOk;
            lastSummary = {
              tasks: Array.isArray(d.tasks) ? d.tasks : [],
              filesChanged: Array.isArray(d.filesChanged) ? d.filesChanged.slice(0, 30) : [],
              // The full file list at summary time (paths only): the
              // tasks-done finish needs to know files really exist, and
              // the drain's filesTouched only ever saw write_file /
              // apply_patch — a build_website run left it empty, so the
              // mid-run refresh and the "files touched" counts never
              // fired for the tool the agent is now told to lead with.
              projectFiles: Array.isArray(d.projectFiles)
                ? (d.projectFiles as Array<{ path?: unknown }>)
                    .filter((f) => typeof f?.path === "string")
                    .slice(0, 50)
                    .map((f) => ({ path: f.path as string }))
                : [],
              added: d.added ?? 0,
              modified: d.modified ?? 0,
              removed: d.removed ?? 0,
              commandsRun: d.commandsRun ?? 0,
              commandsSucceeded: d.commandsSucceeded ?? 0,
              commandsFailed: d.commandsFailed ?? 0,
              failedCommands: Array.isArray(d.failedCommands) ? d.failedCommands.slice(0, 5) : [],
              // A null verdict is "this round did not check" — it must not
              // erase a real verdict an earlier round recorded (see
              // mergeSummaryChecksOk): a later files-only round would
              // otherwise clobber the verified evidence the finish rules
              // need, and a completed build would settle failed.
              checksOk: mergeSummaryChecksOk(changedPaths(d.filesChanged).length ? null : previousChecksOk, d.checksOk),
              checksSummary: d.checksSummary ?? null,
              preview:
                d.preview && typeof d.preview === "object"
                  ? {
                      ready: (d.preview as { ready?: unknown }).ready ?? false,
                      url: (d.preview as { url?: unknown }).url ?? null,
                    }
                  : null,
            };
            // Existing inventory is not evidence of a write in this run.
            for(const path of changedPaths(d.filesChanged)) {
              if (!filesTouched.has(path)) filesVersion++;
              if(filesTouched.size<50) filesTouched.add(path);
            }
          }
          // Owner-only own model: build-chat answered with the owner's
          // trained model (plain text, no tools, no summary). A clean
          // stream end is a finished run — never nudge it to "continue".
          if (evt?.type === "tool-input-available" && evt.toolName === "ask_clarification")
            waitingForUser = true;
          if (evt?.type === "data-memory-reply") memoryReplied = true;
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
            const newTasks = (evt.data as { tasks: Array<{ title: string; status: string }> })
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
                const prev = prevTasks.find((p) => p.title === t.title);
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
            prevTasks = newTasks.map((t) => ({ title: t.title, status: t.status }));
          }
          if (evt?.type === "data-run-error") {
            const d = (evt.data ?? {}) as { message?: string; failDetail?: string | null };
            runError = sanitizeUserText(String(d.message ?? "The run hit an error"), 500);
            // Diagnostics (?diag=1): keep the raw failure text on the
            // run record so the owner can read the real cause from the
            // workspace without server logs. Sanitized: model ids,
            // provider names and key fragments never reach the record.
            if (d.failDetail) {
              runError += ` — raw: ${sanitizeUserText(String(d.failDetail), 200)}`;
            }
          }
          if (evt?.type === "data-run-retry") {
            const d = (evt.data ?? {}) as { message?: string; failDetail?: string | null };
            retrySignal = {
              message: sanitizeUserText(String(d.message ?? "The AI service is busy"), 500),
              // The raw failure text rides the retry signal (build-chat
              // attaches it when ?diag=1): without it, a run that dies
              // after its transient retries run out settles failed with
              // the bare generic message and no cause — the 2026-12-05
              // Max live test ended exactly that way.
              failDetail: typeof d.failDetail === "string" ? d.failDetail : null,
            };
          }
          // Track files the agent starts writing/editing for done/left summaries,
          // and toolCallId -> tool name so a tool-output-error line can say
          // WHICH tool failed (the SDK error part carries only the call id).
          // Only WORK tools count toward the round's actions: a round that
          // only re-reads files (read_file, list_files, web_search, ...)
          // changed nothing and verified nothing, so it must NOT count as
          // progress — counting reads as progress is what let the 2026-12-05
          // Max live test loop on "Reading project files…" for 14 minutes
          // without the two-round no-progress stop ever firing.
          if (evt?.type === "tool-input-available") {
            // Every tool call counts toward "this round acted at all" —
            // reads and searches included. Only WORK tools count toward
            // roundActions (progress); the no-progress counter needs
            // both numbers, so a transient round that searched for
            // minutes before dying is not mistaken for a round that
            // never got the chance to act.
            roundToolCalls += 1;
            const e = evt as { toolCallId?: string; toolName?: string };
            if (e.toolCallId && e.toolName) toolCallNames.set(e.toolCallId, e.toolName);
            if (isWorkTool(e.toolName)) roundActions += 1;
          }
          if(evt.type==="tool-output-available"){
            const name=evt.toolName??toolCallNames.get(evt.toolCallId??"")??"";
            for(const path of savedPaths(name,evt.output)){
              filesVersion++;
              if(filesTouched.size<50) filesTouched.add(path);
              if(verifyCompletion) {
                progress.needsBuildCheck=true;
                if(lastSummary) (lastSummary as Record<string,unknown>).checksOk=null;
              }
            }
          }
          // The forced research pass streams its findings as a structured
          // part: keep them on the run record so the live view renders
          // the Research block, and the timeline says what it found.
          if (evt?.type === "data-research") {
            progress.research = evt.data ?? null;
          }
          const mapped = mapStreamEvent(evt, toolCallNames, normalBuilder);
          let boundary = false;
          let duplicate = false;
          if (normalBuilder) {
            const before = progress.liveAction;
            const type = evt.type ?? "";
            const key = "tool:" + (evt.toolCallId ?? evt.toolName ?? "unknown");
            // The pre-pass replays its finished text under id "thinking".
            // Only its actual execution markers may start the live animation.
            if (type === "data-step") {
              const step = evt.data as {id?:string; label?:string; status?:string; group?:string; parent?:string; path?:string} | null;
              if (typeof step?.id === "string" && typeof step.label === "string") {
                const id = "step:" + step.id;
                const planning = step.id.startsWith("planning-pass-");
                const label = sanitizeUserText(step.label, 140);
                if (step.status === "running") {
                  finished.delete(id);
                  observe(id, planning ? "Thinking" : label.replace(/^(Rewrote|Created) /, "Writing "));
                } else if ((step.status === "done" || step.status === "error") && !finished.has(id)) {
                  finished.add(id);
                  observe(id, null);
                  // Keep nested file operations and failures. The enclosing
                  // tool already supplies the top-level completion line.
                  if (planning || step.parent || step.status === "error" || step.id === "agent-memory" || step.id === "memory-method") {
                    const result = label.replace(/^Reading /, "Read ").replace(/^Writing /, "Wrote ");
                    pushLine(step.status === "error" ? "⚠ " + label : "✓ " + result, true);
                  }
                }
              }
            } else if (type === "tool-input-available" && mapped) {
              duplicate = !!evt.toolCallId && (finished.has(key) || active.has(key));
              if (!duplicate) observe(key, mapped.replace(/^→ /, "").replace(/…$/, ""));
            } else if (type.startsWith("tool-output-")) {
              duplicate = !!evt.toolCallId && finished.has(key);
              if (evt.toolCallId) finished.add(key);
              observe(key, null);
            } else if (["reasoning-start","reasoning-delta","reasoning-end"].includes(type) && evt.id !== "thinking") {
              observe("reason:" + evt.id, type === "reasoning-end" ? null : "Thinking");
            } else if (type === "text-start" || type === "text-delta" || type === "text-end") {
              observe("text:" + evt.id, type === "text-end" ? null : "Writing response");
            } else if (["finish-step","finish","error","abort","data-run-error","data-run-retry"].includes(type)) {
              active.clear();
              progress.liveAction = null;
            }
            boundary = before !== progress.liveAction &&
              (before === "Thinking" || progress.liveAction === "Thinking");
          }
          if (mapped && !duplicate) pushLine(mapped, !!evt.toolCallId && normalBuilder);
          await flush(boundary);
        }
        // Heartbeat the run record even when the agent is silently thinking,
        // so the client (and stale-sweeper) know the drain is alive.
        await flush();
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
      if (normalBuilder && progress.liveAction) {
        progress.liveAction = null;
        await flush(true);
      }
      try {
        reader.releaseLock();
      } catch {
        /* noop */
      }
    }

    // A mid-round stop skips the wait and the continuation logic entirely.
    if (runStopped) break;
    // A receipt needs no build evidence or follow-up model turn. A dropped
    // command stream must never become an unreserved inference request.
    if (memoryOnly || memoryReplied) {
      if (!memoryReplied) runError ||= "Memory response interrupted. Check Agent memory before retrying.";
      break;
    }
    // build-chat's onFinish persists the messages; give it a moment.
    await new Promise((r) => setTimeout(r, 2500));
    progress.drainClaimedAt = Date.now();

    // ---- Did this round actually do anything? ---------------------------
    // Prose without a tool call is not progress. Counting it as "unfinished"
    // is what produced repeated continuation rounds over an untouched
    // project; two silent rounds now end the run with a real reason.
    if (!runError && !streamDropped) {
      // A round that ended on a transient provider failure never got the
      // chance to act: it is a failed round, not a silent one, so it
      // resets the no-progress budget instead of consuming it.
      const before = noProgressRounds;
      noProgressRounds = nextNoProgressRounds({
        actions: missingChange()?0:roundActions,
        files: summaryFiles,
        commands: missingChange()?0:summaryCommands,
        transientFailure: retrySignal !== null,
        current: noProgressRounds,
        hadToolCalls: roundToolCalls > 0,
        // A proposed plan is this round's progress: the counter resets
        // instead of counting the plan round as silent (1/2).
        planProposed,
      });
      progress.noProgressRounds = noProgressRounds;
      if (noProgressRounds > before) {
        pushLine(missingChange() ? "No saved edit yet. Checking the requested change." : `⚠ This round ran no commands and changed no files (${noProgressRounds}/${2})`);
        if (shouldStopForNoProgress(noProgressRounds)) {
          runError = missingChange() ? "No project edit was saved after two attempts. Retry with the specific file or feature to change." :
            "no actions: the agent produced no commands and no file changes across two rounds";
        }
      }
    }
    if (reasoningText) progress.reasoning = reasoningText;

    // ---- A fatal error mid-repair is a retry, not a terminal failure ----
    // A hard provider rejection (auth / dead model / bad request) that
    // lands while the model is actively repairing a failed check must not
    // end the build: the failure is the provider's, not the build's.
    // Convert it into a bounded retry — the retry below re-selects
    // providers, so a dead provider does not doom the repair turn, and
    // the existing transient-retry budget still bounds it. The finish
    // rules still require a passing check to complete; this only gives
    // the repair loop another turn. A run that wrote nothing, never
    // verified, or has no failed verdict keeps the old behaviour and
    // settles failed (see shouldRetryFatalMidRepair).
    if (
      runError &&
      !retrySignal &&
      !streamDropped &&
      runProjectId &&
      runUserId &&
      shouldRetryFatalMidRepair({
        hasFiles: filesTouched.size > 0,
        checksOk: lastSummary?.checksOk === true,
      })
    ) {
      // The raw cause already rides inside runError (" — raw: …" when
      // ?diag=1), so failDetail stays null — passing it again would print
      // the raw text twice on the retry line.
      retrySignal = { message: runError, failDetail: null };
      runError = null;
    }

    // ---- Temporary failures are retried, never fatal ----------------------
    // A busy provider, a timed-out model call or a dropped stream used to end
    // the user's build half-finished with an error on screen. The run now
    // retries the round from the last checkpoint with backoff, so the work
    // actually completes. Only a failure that survives every retry is reported.
    if ((retrySignal || streamDropped) && runProjectId && runUserId) {
      // The work is already done — every task closed, the last checks
      // passed, files on disk. A transient failure AFTER that must not
      // burn the retry budget on research rounds: finish the run
      // instead of retrying it (2026-12-05 Max live test: tasks 7/7
      // done, checks passed, preview rendering — yet the run looped on
      // research for 15 minutes because every dying round retried).
      if (
        !missingChange() && isCompleteBuildRun({
          tasks: prevTasks,
          checksOk: lastSummary?.checksOk,
          projectFiles: lastSummary?.projectFiles,
        }) ||
        // Same finish on server evidence alone: the model may never have
        // closed its tasks (see the canFinish evidence check above), so
        // a transient failure after the build is done must still finish
        // the run instead of retrying it into another research loop.
        isEvidenceCompleteRun({
          checksOk: lastSummary?.checksOk,
          projectFiles: lastSummary?.projectFiles,
          filesChanged: evidenceFilesChanged(lastSummary?.filesChanged, filesTouched),
          tasks: prevTasks,
        }) ||
        // The loop-level finish (tasks closed, or work on disk after a
        // nudge): the clean-end checks below already finish on this, but
        // a round that ends on a transient error never reaches them —
        // the retry below fires first. A failure AFTER the work is done
        // must finish the run, not burn the retry budget (2026-12-06
        // Max live test: tasks 5/5, files written, checks passed — yet
        // the final-message failure retried into a failed run).
        (!verifyCompletion &&
          isLoopFinishedRun({
            tasks: prevTasks,
            filesTouched: filesTouched.size,
            continuationRounds,
          }))
      ) {
        pushLine("✓ Run complete — every planned task is done");
        break;
      }
      const attempts = Math.max(
        transientRetries,
        Number((progress.transientRetries as number | undefined) ?? 0),
      );
      if (attempts < MAX_TRANSIENT_RETRIES) {
        transientRetries = attempts + 1;
        progress.transientRetries = transientRetries;
        const wait = TRANSIENT_BACKOFF_MS[Math.min(attempts, TRANSIENT_BACKOFF_MS.length - 1)];
        const what = retrySignal?.message ?? "The connection to the agent dropped";
        pushLine(
          `↻ ${what}${retryRawSuffix(retrySignal?.failDetail)} — retrying from where it stopped (${transientRetries}/${MAX_TRANSIENT_RETRIES})`,
        );
        retrySignal = null;
        runError = null;
        streamDropped = false;
        sawSummary = false;
        ownModelServed = false;
        summaryFiles = 0;
        summaryCommands = 0;
        await flush(true);
        await new Promise((r) => setTimeout(r, wait));
        const rebuilt = await buildContinueBody(
          CONTINUE_PREAMBLE +
            `

The previous attempt failed for a temporary reason (the AI service was busy or the connection dropped). Nothing you already did is lost: the files you wrote are still there. Do not start over and do not repeat finished work — pick up exactly where you stopped and finish the remaining tasks. First, call update_tasks to mark any task whose work is already on disk as done, so the task list reflects what is actually built before you continue (a task list left at 1/5 while its files exist is how a finished build looks unfinished).`,
        );
        if (!rebuilt) break;
        continue;
      }
      // Out of retries: fall through and let the normal terminal logic settle
      // the run honestly (failed with the real reason, never silently complete).
      // The raw cause rides along when the retry signal carried it (?diag=1):
      // without it the run ends on the bare generic message even though
      // build-chat had the raw text on every one of those failures.
      if (retrySignal) runError = terminalRetryError(retrySignal.message, retrySignal.failDetail);
    }

    const totalNudges = (progress.totalNudges as number | undefined) ?? 0;
    if(pageIssue && !planProposed && !waitingForUser && totalNudges>=Math.min(2,runCaps.maxTotalNudges)){
      runError=pageIssue+" Open Code to inspect saved work. Retry the missing pages.";
    }
    const terminal =
      canFinish() || ownModelServed || memoryReplied || runError || streamDropped
        ? true
        : // A stream that ended cleanly but with no summary and no error means
          // the agent stopped mid-task — nudge it to finish (Lovable/Replit
          // behaviour: the task keeps going until it is really done). An
          // empty build summary lands here too: the nudge tells the agent
          // it stopped before finishing, which is exactly what happened.
          continuationRounds >= runCaps.maxContinuationRounds ||
          totalNudges >= runCaps.maxTotalNudges ||
          !runProjectId ||
          !runUserId;
    if (terminal) break;

    // The agent finished every task it set itself but ended the turn without a
    // closing summary. That is a finished run, not a stalled one — nudging it
    // again is exactly how a completed build used to loop forever.
    const tasksClosed =
      prevTasks.length > 0 && prevTasks.every((t) => t.status === "done" || t.status === "skipped");
    if (!verifyCompletion && tasksClosed && filesTouched.size > 0) {
      sawSummary = true;
      pushLine("✓ Run complete — every planned task is done");
      break;
    }

    // Work is on disk and we already nudged once: the agent is done, it just
    // never wrote a closing line. Finish instead of burning more rounds (this
    // was the endless "round 6, 7, 8 ... 11" loop with an AI-request-failed wall).
    if (!verifyCompletion && filesTouched.size > 0 && continuationRounds >= 1 && !runError) {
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
        ? CONTINUE_PREAMBLE + (pageIssue ? "\n"+pageIssue+" Write the missing pages with apply_patch and verify their links." : "") +
            "\nDo NOT re-read files you already read this run — the files on disk are unchanged since your last round unless you wrote them. Continue unfinished items: write the missing fix, run the failing check, or report plainly what is still missing and stop. Do not end the turn after only reading files."
        : emptyBuildRound
          ? CONTINUE_PREAMBLE + `\n\n${emptyBuildContinueInstruction()}`
          : CONTINUE_PREAMBLE,
    );
    if (!continued) break;
  }

  clearInterval(hb);
  // Fresh facts for the terminal writes (the last flush may predate them).
  progress.filesTouched = [...filesTouched].slice(0, 50);
  progress.filesVersion = filesVersion;
  progress.summaryFiles = summaryFiles;
  progress.summaryCommands = summaryCommands;
  if (lastSummary) progress.lastSummary = lastSummary;
  // A stop that landed while this drain was alive wins: never overwrite a
  // stopped (or otherwise terminal) record with completed/failed/paused.
  const current = await getAgentRun(runId).catch(() => null);
  if (!signal.aborted && current?.status === "running" && current.progress?.drainId === drainId) {
    if (
      canFinish() ||
      ownModelServed || memoryReplied ||
      // A dropped stream after the work is done also finishes: the last
      // known state already proves the build complete, so the run must
      // not sit "paused" and resume into another research loop.
      !missingChange() && isCompleteBuildRun({
        tasks: prevTasks,
        checksOk: lastSummary?.checksOk,
        projectFiles: lastSummary?.projectFiles,
      }) ||
      isEvidenceCompleteRun({
        checksOk: lastSummary?.checksOk,
        projectFiles: lastSummary?.projectFiles,
        filesChanged: evidenceFilesChanged(lastSummary?.filesChanged, filesTouched),
        tasks: prevTasks,
      }) ||
      // The loop itself may have decided the run is done (tasks closed,
      // or work on disk after a nudge) and broken out — the settle must
      // honour that decision instead of pausing on a stale summary: the
      // loop's finish sets sawSummary but canFinish() also needs a
      // non-empty summary, and the evidence checks above need a fresh
      // checksOk, so without this the timeline says "Run complete" while
      // the record stays paused (2026-12-06 Max live test).
      (!verifyCompletion &&
        isLoopFinishedRun({
          tasks: prevTasks,
          filesTouched: filesTouched.size,
          continuationRounds,
        }))
    ) {
      pushLine("✓ Run complete");
      if (memoryReplied) await refundRunCredits(runId);
      else await settleRunCredits(runId);
      // The class price paid for starting the run; the meter pays for the work
      // it actually did. Fire-and-forget, idempotent per run, silent in chat.
      // The effort level and the thinking tokens the run spent ride along:
      // the meter clamps the charge to the level's cap for this task size
      // (a Max one-liner can never cost more than 15 in total, a Max big
      // task never more than 115), and the cap is on the total — so the
      // class price already paid at creation is subtracted first.
      if (!memoryReplied) void meterRunUsage({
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
          thinkingTokens: summaryThinkingTokens,
          researchCalls: summaryResearchCalls,
          verifyPasses: summaryVerifyPasses,
          repairPasses: summaryRepairPasses,
        },
        reasoningLevel: (() => {
          try {
            const b = (opts.body ?? {}) as Record<string, unknown>;
            return typeof b.reasoning === "string" ? b.reasoning : "standard";
          } catch {
            return "standard";
          }
        })(),
        alreadyReserved:
          (runRouteClass &&
            ROUTE_PRICES[runRouteClass as keyof typeof ROUTE_PRICES]) ||
          0,
      });
      await updateAgentRun(runId, {
        status: "completed",
        current_step: "Done",
        timeline: [...timeline],
        completed_at: new Date().toISOString(),
        result_summary: lastSummary
          ? formatFinalSummary(lastSummary)
          : formatProgressSummary(progress),
        progress: { ...progress },
      }).catch(() => null);
    } else if (runError) {
      pushLine(`✕ ${runError}`);
      await refundRunCredits(runId);
      await updateAgentRun(runId, {
        status: "failed",
        error: runError,
        current_step: "Failed",
        timeline: [...timeline],
        completed_at: new Date().toISOString(),
        // FULL SUMMARY ON FAILURE TOO: what got done and what is left,
        // instead of only the error line.
        result_summary: categorizeRunFailure(runError).message,
        progress: {
          ...progress,
          failureCategory: categorizeRunFailure(runError).category,
          failureDetail: sanitizeDetail(runError),
          // Why the finish rules did not save this run: the exact inputs
          // they saw at settle time, so the next "why did it fail when
          // the build looked done" needs the run record, not a guess
          // (2026-12-06 Max live test: files + tasks + preview all good,
          // yet the run settled failed — the false input was only
          // knowable from the record).
          settleEvidence: {
            checksOk: lastSummary?.checksOk ?? null,
            projectFiles: Array.isArray(lastSummary?.projectFiles)
              ? lastSummary.projectFiles.length
              : 0,
            filesChanged: evidenceFilesChanged(lastSummary?.filesChanged, filesTouched)
              .length,
            filesTouched: filesTouched.size,
            tasksDone: prevTasks.filter((t) => t.status === "done").length,
            tasksFailed: prevTasks.filter((t) => t.status === "failed").length,
            tasksTotal: prevTasks.length,
            transientRetries,
          },
        },
      }).catch(() => null);
    } else if (((progress.totalNudges as number | undefined) ?? 0) >= runCaps.maxTotalNudges) {
      // The agent was nudged the level's total-nudge budget times and still never finished:
      // fail honestly so the guardian stops retrying and the user sees why.
      // (Credits for the unfinished work are refunded like any other failure.)
      const msg = categorizeRunFailure(
        "no actions: the agent never finished and never acted",
      ).message;
      pushLine(`✕ ${msg}`);
      await refundRunCredits(runId);
      await updateAgentRun(runId, {
        status: "failed",
        error: msg,
        current_step: "Failed",
        timeline: [...timeline],
        completed_at: new Date().toISOString(),
        result_summary: msg,
        progress: { ...progress },
      }).catch(() => null);
    } else {
      // Cut off before the agent finished (timeout, tab closed, platform killed
      // the request): leave the run "running" — paused, not failed — so the
      // guardian (or the next user request) resumes the SAME run.
      if (!timeline[timeline.length - 1]?.startsWith("⏸")) {
        pushLine("⏸ Paused — the run will continue where it left off");
      }
      await updateAgentRun(runId, {
        current_step: "Paused",
        timeline: [...timeline],
        progress: { ...progress },
      }).catch(() => null);
    }
  }
  } finally {
    clearInterval(hb);
  }
}

const SSE_HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  "X-Accel-Buffering": "no",
} as Record<string, string>;

function runReceipt(runId: string, resumed: boolean, queueAfter=false): Response {
  // Keep the existing envelope compatible with already-open clients.
  return new Response(`data: ${JSON.stringify({ runId, resumed, queueAfter })}\n\n`, { headers: SSE_HEADERS });
}

async function drainQueuedBuild(job: BackgroundJob, signal?: AbortSignal): Promise<Response> {
  const run = await getAgentRun(job.id);
  if (
    !run || run.status !== "running" || run.user_id !== job.user_id ||
    run.project_id !== job.request_body.projectId || drainLeaseAlive(run)
  ) {
    return Response.json({ ok: true, resumed: false });
  }

  const guardianSecret = await drainGuardianSecret();
  if (!guardianSecret) return err("worker_unavailable", "The build worker is unavailable.", 503);
  const resume = typeof run.progress?.drainId === "string";
  const body = { ...job.request_body };
  if (resume && !memoryOnlyTurn(body.messages)) {
    const history = await loadFreshHistory(run.project_id, run.user_id);
    const original = Array.isArray(body.messages) ? body.messages : [];
    // Only adopt persisted history if it contains the current queued turn, not an old repeat.
    if (hasSavedQueuedUserTurn(original, history, job.created_at)) {
      body.messages = history;
    }
  }

  try {
    await drainAgentStream({
      runId: run.id,
      body,
      origin: job.worker_origin,
      authorization: null,
      cookie: null,
      guardianSecret,
      signal,
      resumeTimeline: resume ? run.timeline : undefined,
    });
    return Response.json({ ok: true });
  } catch (error) {
    // A failed worker request leaves its checkpoint available to the scheduler.
    console.error("[agent-background] queued drain interrupted", { runId: run.id, error });
    return err("worker_interrupted", "The build worker was interrupted.", 503);
  }
}

export const Route = createFileRoute("/api/agent-background")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (request.headers.has("x-agent-job-token")) {
          const job = await readWorkerJob(request, "build");
          if (!job) return new Response("Not found", { status: 404 });
          return holdAgentWorker(() => drainQueuedBuild(job, request.signal));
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
                if (!cur || cur.status !== "running")
                  return Response.json({ ok: true, resumed: false, reason: "finished" });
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
                    spawnSuccessor({ runId, origin: workerOrigin() }),
                    new Promise<boolean>((r) => setTimeout(() => r(false), 5000)),
                  ]).catch(() => false);
                  return Response.json({ ok: true, resumed: false, reason: "still-live" });
                }
                await new Promise((r) => setTimeout(r, 3_000));
              }
            }
            const run = await getAgentRun(runId).catch(() => null);
            if (!run || run.status !== "running") {
              return Response.json({ ok: true, resumed: false, reason: "not-running" });
            }
            if (drainLeaseAlive(run)) {
              return Response.json({ ok: true, resumed: false, reason: "drain-alive" });
            }
            const { data: queued, error: queueError } = await agentRunsDb()
              .from("background_agent_jobs")
              .select("id, kind, user_id, request_body, worker_origin, status, created_at")
              .eq("id", runId)
              .eq("kind", "build")
              .maybeSingle();
            if (queueError && queueError.code !== "PGRST205") throw queueError;
            if (queued) return drainQueuedBuild(queued as BackgroundJob);
            const projectId = run.project_id as string;
            const userId = run.user_id as string;
            const history = await loadFreshHistory(projectId, userId).catch(() => []);
            const timeline = Array.isArray(run.timeline) ? (run.timeline as string[]) : [];
            // No spawnSuccessor here: drainAgentStream starts the keeper
            // chain itself once it claims the lease (see above), for every
            // drain path — spawning here too would double-count chain hops.
            // No queued job row, so the original request body is gone —
            // rebuild it from the run record. The level and diag flag
            // ride in progress (drainAgentStream stores them there); a
            // resumed Max run without them silently drops to standard
            // caps and loses diagnostics.
            const savedProgress = (run.progress ?? {}) as Record<string, unknown>;
            await drainAgentStream({
              runId,
              body: {
                projectId,
                messages: history,
                reasoning:
                  typeof savedProgress.reasoningLevel === "string"
                    ? savedProgress.reasoningLevel
                    : undefined,
                diag: savedProgress.diag === true ? true : undefined,
                isGame: savedProgress.isGame===true ? true:undefined,
                mode: savedProgress.planMode===true ? "plan":undefined,
                normalBuilder: savedProgress.normalBuilder === true ? true : undefined,
              },
              guardianSecret:
                process.env.AGENT_GUARDIAN_SECRET ?? (await derivedGuardianSecret()) ?? undefined,
              cookie: null,
              authorization: null,
              origin: workerOrigin(),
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
        try {
          const supabase = userClientFromRequest(request);
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (!user)
            return Response.json(
              { error: "unauthorized", code: "session_expired" },
              { status: 401 },
            );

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
            .select("id")
            .eq("id", body.projectId)
            .eq("user_id", user.id)
            .maybeSingle();
          if (!project) return new Response("Project not found", { status: 404 });

          // Normalize legacy picker values before credit reservation and drain
          // creation, matching the Normal Agent's gateway-only routing.
          if (omniRouteOnly(process.env) && body.isGame !== true) {
            const { data: game, error: gameError } = await supabase
              .from("games")
              .select("id")
              .eq("project_id", body.projectId)
              .maybeSingle();
            if (gameError) return err("project_type_unavailable", "Could not verify project type.", 503);
            if (!game) body.model = undefined;
          }

          const { resumeRunId, ...drainBody } = body;
          if (resumeRunId) {
            const existing = await getAgentRun(resumeRunId);
            if (!existing || existing.user_id !== user.id || existing.project_id !== body.projectId) {
              return new Response("Not found", { status: 404 });
            }
            if (existing.status !== "running") {
              return err("run_not_running", "That run already finished.", 409);
            }
            return runReceipt(existing.id, true);
          }

          await markStaleRunsFailed().catch(() => 0);
          const active = await getActiveRun(body.projectId, user.id)
            ?? (await listProjectRuns(body.projectId, user.id, 10)).find((run) => run.status === "running");
          if (active) return runReceipt(active.id, true, active.prompt !== extractPromptText((body.messages as unknown[])??[]).slice(0,2000));

          const prompt = extractPromptText(body.messages as unknown[]);
          let run;
          try {
            run = await createAgentRun({
              projectId: body.projectId,
              userId: user.id,
              prompt,
              model: body.model,
            });
          } catch (e) {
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
          await updateAgentRun(run.id, { route_class: routeClass }).catch(() => null);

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
            (profileRow as { byok_enabled?: boolean } | null)?.byok_enabled === true;
          const isByokRun =
            byokEnabled && typeof body.model === "string" && body.model.startsWith("connection:");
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
          // A standalone memory command returns a database receipt. Mixed
          // requests still follow the usual billing and execution checks.
          if (!isByokRun && !isFablePick && !memoryOnlyTurn(body.messages)) {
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

          try {
            const { error } = await enqueueAgentJob(run.id, "build", user.id, drainBody);
            if (error) throw error;
          } catch (error) {
            await updateAgentRun(run.id, {
              status: "failed",
              error: "The server could not queue this run.",
              completed_at: new Date().toISOString(),
            }).catch(() => null);
            await refundRunCredits(run.id);
            if ((error as { code?: string }).code === "23505") {
              const active = (await listProjectRuns(body.projectId, user.id, 10))
                .find((candidate) => candidate.status === "running");
              if (active) return runReceipt(active.id, true, active.prompt !== extractPromptText((body.messages as unknown[])??[]).slice(0,2000));
            }
            console.error("[agent-background] queue failed", error);
            return err("queue_unavailable", "The server could not queue this run. Try again shortly.", 503);
          }
          return runReceipt(run.id, false);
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
        if (!user)
          return Response.json({ error: "unauthorized", code: "session_expired" }, { status: 401 });
        try {
          const url = new URL(request.url);
          const runId = url.searchParams.get("runId");
          const projectId = url.searchParams.get("projectId");
          if (runId) {
            const run = await getAgentRun(runId);
            if (!run || run.user_id !== user.id) return new Response("Not found", { status: 404 });
            return Response.json({ run: publicRun(run) });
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
        if (!user)
          return Response.json({ error: "unauthorized", code: "session_expired" }, { status: 401 });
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
            const summary = formatProgressSummary((run.progress ?? {}) as Record<string, unknown>);
            const timeline = Array.isArray(run.timeline) ? [...(run.timeline as string[])] : [];
            timeline.push(`■ Stopped — ${summary}`);
            if (timeline.length > 120) timeline.splice(0, timeline.length - 120);
            await updateAgentRun(runId, {
              status: "stopped",
              current_step: "Stopped",
              timeline,
              result_summary: summary,
              completed_at: new Date().toISOString(),
            });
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
            return Response.json({ ok: true, summary });
          }
          return Response.json({ ok: true, summary: run.result_summary ?? null });
        } catch (e) {
          console.error("[agent-background] PATCH failed:", e);
          return err("server_error", "Could not update the run. Please try again.", 500);
        }
      },
    },
  },
});
