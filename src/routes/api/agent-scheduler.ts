// POST /api/agent-scheduler   (header: x-sweep-key: <AGENT_SCHED_SECRET | WATCH_SECRET>)
//
// The always-on clock that keeps every agent working on OUR servers instead of
// in the user's browser.
//
// Why this exists: the platform only keeps server work alive inside an open
// request. A run's drain normally lives inside the browser's SSE request, and
// the server-to-server successor chain covers a tab that closes — but if that
// chain is ever cut (deploy mid-run, a hop that dies before it is spawned,
// phone suspends the tab, worker eviction) the run sits "running" with a stale
// drain lease until the user happens to reopen that project. That is the
// "agent gets stuck when I go somewhere else" failure.
//
// This endpoint is ticked by an external scheduler we already run for the site
// watcher (GitHub Actions, every 5 minutes). It looks for runs whose drain is
// dead and re-attaches a server-owned drain to each of them. No browser is
// involved at any point: the request that keeps the work alive is the
// scheduler's, not the user's, so closing the tab, switching apps or losing the
// network cannot stop a run. The user is a viewer.
//
// Auth: a shared secret only the scheduler and this server know. Nothing here
// trusts the caller with user data — the drain re-derives the run's owner from
// the run record (service role) and scopes every query by user + project.

import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { derivedGuardianSecret } from "@/lib/guardian-auth.server";
import { agentRunsDb, markStaleRunsFailed, type AgentRun } from "@/lib/agent-runs.server";

/** Must match the drain lease in /api/agent-background. */
const DRAIN_LEASE_MS = 90_000;
/** Runs re-attached per tick. Each drain is a long server-owned request. */
const MAX_RUNS_PER_TICK = 4;
/** How long this tick may hold its requests open (GitHub job allows ~10 min). */
const TICK_BUDGET_MS = 8 * 60_000;

function sweepKeyOk(provided: string | undefined): boolean {
  const expected = process.env.AGENT_SCHED_SECRET || process.env.WATCH_SECRET || "";
  if (!expected || !provided || provided.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
  } catch {
    return false;
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function leaseAlive(run: Pick<AgentRun, "progress">): boolean {
  const p = (run.progress ?? {}) as Record<string, unknown>;
  const claimedAt = typeof p.drainClaimedAt === "number" ? p.drainClaimedAt : 0;
  return !!p.drainId && Date.now() - claimedAt < DRAIN_LEASE_MS;
}

/** Running runs whose drain lease has expired: nobody is working them. */
async function listOrphanedRuns(): Promise<AgentRun[]> {
  const { data, error } = await agentRunsDb()
    .from("agent_runs")
    .select("*")
    .eq("status", "running")
    .order("updated_at", { ascending: true })
    .limit(40);
  if (error) throw new Error(`listOrphanedRuns: ${error.message}`);
  return ((data ?? []) as AgentRun[]).filter((r) => !leaseAlive(r)).slice(0, MAX_RUNS_PER_TICK);
}

/**
 * Hand a run to a server-owned drain and hold the response open: while this
 * request is alive the platform keeps the work alive, and the drain inside it
 * spawns its own successor before it ends.
 */
async function resumeRun(origin: string, secret: string, runId: string): Promise<string> {
  const controller = new AbortController();
  const stop = setTimeout(() => controller.abort(), TICK_BUDGET_MS);
  try {
    const res = await fetch(`${origin}/api/agent-background`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-guardian-secret": secret },
      body: JSON.stringify({ runId }),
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

export const Route = createFileRoute("/api/agent-scheduler")({
  server: {
    handlers: {
      GET: () => json({ ok: true, endpoint: "agent-scheduler", method: "POST" }),
      async POST({ request }: { request: Request }) {
        if (!sweepKeyOk(request.headers.get("x-sweep-key") ?? undefined)) {
          return json({ error: "unauthorized" }, 401);
        }

        // Housekeeping: only runs silent for 24h are abandoned. A run paused
        // because everyone's tab closed is resumable all day, by design.
        const swept = await markStaleRunsFailed().catch(() => 0);

        const secret = await derivedGuardianSecret();
        if (!secret) return json({ error: "guardian_secret_unavailable" }, 503);

        const orphans = await listOrphanedRuns();
        if (!orphans.length) return json({ ok: true, resumed: [], swept });

        const origin = new URL(request.url).origin;
        const results = await Promise.all(
          orphans.map(async (run) => ({
            runId: run.id,
            projectId: run.project_id,
            outcome: await resumeRun(origin, secret, run.id),
          })),
        );
        return json({ ok: true, swept, resumed: results });
      },
    },
  },
});
