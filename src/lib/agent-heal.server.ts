// Server-side run healing — the part that makes an agent independent of the
// user's browser.
//
// A run's drain normally lives inside an open HTTP request. The server also
// spawns a successor request chain so the work survives a closed tab, but the
// chain can be cut (deploy mid-run, worker eviction, a hop that dies before it
// is spawned). When that happens the run sits in status "running" with a dead
// drain lease: the agent looks stuck even though the user did nothing wrong.
//
// healOrphanedRuns() finds exactly those runs and hands each one to a
// server-owned drain. Nothing in here needs a browser, a session or a cookie;
// the drain re-derives the run's owner from the run record and every query is
// scoped to that user + project.

import { agentRunsDb, getAgentRun, updateAgentRun, type AgentRun } from "@/lib/agent-runs.server";
import { drainGuardianSecret } from "@/lib/guardian-auth.server";
import { workerOrigin } from "@/lib/background-agent-jobs.server";

/** Must match the drain lease in /api/agent-background. */
export const DRAIN_LEASE_MS = 35_000;
/** A run must be idle this long before it counts as orphaned. */
const MIN_IDLE_MS = 45_000;

function leaseAlive(run: Pick<AgentRun, "progress">): boolean {
  const p = (run.progress ?? {}) as Record<string, unknown>;
  const claimedAt = typeof p.drainClaimedAt === "number" ? p.drainClaimedAt : 0;
  return !!p.drainId && Date.now() - claimedAt < DRAIN_LEASE_MS;
}

/** Running runs with no live drain: nobody is working them. */
export async function listOrphanedRuns(limit = 4, minIdleMs = MIN_IDLE_MS): Promise<AgentRun[]> {
  const cutoff = Date.now() - minIdleMs;
  const { data, error } = await agentRunsDb()
    .from("agent_runs")
    .select("*")
    .eq("status", "running")
    .order("updated_at", { ascending: true })
    .limit(40);
  if (error) throw new Error(`listOrphanedRuns: ${error.message}`);
  return ((data ?? []) as AgentRun[])
    .filter((r) => !leaseAlive(r))
    .filter((r) => {
      const updated = Date.parse(r.updated_at ?? "");
      return Number.isFinite(updated) ? updated < cutoff : true;
    })
    .slice(0, limit);
}

/**
 * Hand one run to a server-owned drain and hold the response open. While this
 * request is alive the platform keeps the work alive, and the drain inside it
 * spawns its own successor before it ends.
 */
async function resumeRun(origin: string, secret: string, runId: string, budgetMs: number) {
  const controller = new AbortController();
  const stop = setTimeout(() => controller.abort(), budgetMs);
  try {
    // Re-check right before draining: another healer (or the user's tab) may
    // have taken it already.
    const run = await getAgentRun(runId).catch(() => null);
    if (!run || run.status !== "running" || leaseAlive(run)) return "skipped";

    const res = await fetch(`${origin}/api/agent-background`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-guardian-secret": secret },
      body: JSON.stringify({ runId }),
      redirect: "error",
      signal: controller.signal,
    });
    if (!res.ok || !res.body) return `http_${res.status}`;
    const reader = res.body.getReader();
    for (;;) {
      const { done } = await reader.read();
      if (done) break;
    }
    return "drained";
  } catch {
    return controller.signal.aborted ? "budget" : "error";
  } finally {
    clearTimeout(stop);
  }
}

export type HealResult = {
  ok: boolean;
  reason?: string;
  orphaned: number;
  resumed: Array<{ runId: string; projectId: string; outcome: string }>;
};

/**
 * Resume every orphaned run, in parallel, inside this request.
 * `budgetMs` bounds how long the caller's request is held open.
 */
export async function healOrphanedRuns(opts: {
  maxRuns?: number;
  budgetMs?: number;
  minIdleMs?: number;
}): Promise<HealResult> {
  const origin = workerOrigin(); // server configuration only; never request.url or a Host header
  const secret = await drainGuardianSecret();
  if (!secret)
    return { ok: false, reason: "guardian_secret_unavailable", orphaned: 0, resumed: [] };

  const orphaned = await listOrphanedRuns(opts.maxRuns ?? 4, opts.minIdleMs);
  if (!orphaned.length) return { ok: true, orphaned: 0, resumed: [] };

  const budgetMs = opts.budgetMs ?? 8 * 60_000;
  const resumed = await Promise.all(
    orphaned.map(async (run) => ({
      runId: run.id,
      projectId: run.project_id,
      outcome: await resumeRun(origin, secret, run.id, budgetMs),
    })),
  );

  // Leave a server-visible trace so a healer that ran is never invisible.
  await Promise.all(
    resumed
      .filter((r) => r.outcome === "drained")
      .map((r) =>
        updateAgentRun(r.runId, {
          current_step: "Resumed on the server — still working",
        }).catch(() => null),
      ),
  );

  return { ok: true, orphaned: orphaned.length, resumed };
}
