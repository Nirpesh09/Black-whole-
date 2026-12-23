// POST /api/agent-scheduler   (header: x-sweep-key: <AGENT_SCHED_SECRET | WATCH_SECRET>)
//
// The always-on clock for agent runs. Ticked every few minutes by an external
// scheduler, it looks for runs whose server-owned drain died and re-attaches
// one, so a build keeps working with no browser and no user action.
//
// Why it is needed: the platform only keeps server work alive inside an open
// request. A run's drain lives in the browser's SSE request and a successor
// chain covers a closed tab, but that chain can be cut (deploy mid-run, worker
// eviction, a hop that dies before it spawns the next). Without a tick the run
// sits "running" with a dead lease until the user happens to reopen the
// project — the "agent gets stuck when I go somewhere else" failure.
//
// Auth: a shared secret only the scheduler and this server hold. The caller is
// never trusted with user data: the drain re-derives each run's owner from the
// run record and scopes every query by user + project.

import { createFileRoute } from "@tanstack/react-router";
import { sweepKeyOk } from "@/lib/agent-scheduler-auth.server";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { healOrphanedRuns } from "@/lib/agent-heal.server";
import { markStaleRunsFailed } from "@/lib/agent-runs.server";
import { refreshProviderHealthIfDue } from "@/lib/ai-health.server";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const Route = createFileRoute("/api/agent-scheduler")({
  server: {
    handlers: {
      GET: () => json({ ok: true, endpoint: "agent-scheduler", method: "POST" }),
      async POST({ request }: { request: Request }) {
        if (!sweepKeyOk(request)) {
          return json({ error: "unauthorized" }, 401);
        }

        // Secret-gated, but a leaked key must not allow unlimited ticks:
        // 30/min is far above the every-few-minutes schedule.
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, {
          limit: 30,
          windowMs: 60_000,
          scope: "agent-scheduler",
        });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        // Housekeeping: only runs silent for 24h are abandoned. A run paused
        // because every tab closed stays resumable all day, by design.
        const swept = await markStaleRunsFailed().catch(() => 0);

        void refreshProviderHealthIfDue().catch(() => null);

        const result = await healOrphanedRuns({
          maxRuns: 4,
          budgetMs: 8 * 60_000,
        });
        return json({ ...result, swept });
      },
    },
  },
});
