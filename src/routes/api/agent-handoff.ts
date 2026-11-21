// POST /api/agent-handoff   (Authorization: Bearer <supabase access token>)
// Body: { runId }
//
// "I'm leaving — keep going without me."
//
// The browser is only a viewer: the run's work lives in a server-owned drain.
// When the tab is hidden, closed or navigated away, the client tells us so and
// we release the run's drain lease immediately. The server keeper that is
// already waiting on this run (spawned when it started) takes over within a
// few seconds instead of waiting for the lease to expire on its own.
//
// This is what makes resuming feel instant: without it a run picked up again
// only after the lease timed out, which is why leaving a build and coming back
// looked like the agent had stopped.
//
// It cannot start, stop or alter a run: it only clears a lease, and only for a
// run that belongs to the caller.

import { createFileRoute } from "@tanstack/react-router";
import { getAgentRun, updateAgentRun } from "@/lib/agent-runs.server";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/api";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const Route = createFileRoute("/api/agent-handoff")({
  server: {
    handlers: {
      GET: () => json({ ok: true, endpoint: "agent-handoff", method: "POST" }),
      async POST({ request }: { request: Request }) {
        try {
          const supabase = userClientFromRequest(request);
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (!user) return json({ error: "unauthorized" }, 401);

          // Cheap call, but unauthenticated-adjacent volume still gets a
          // per-account budget (30/min) so a loop cannot hammer the lease.
          sweepRateLimitBuckets();
          const verdict = await checkRateLimitShared(request, {
            limit: 30,
            windowMs: 60_000,
            scope: "agent-handoff",
            identity: user.id,
          });
          if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

          const raw = await readJsonBody<{ runId?: string }>(request);
          if (!raw.ok) return raw.response;
          const runId = raw.body?.runId;
          if (!runId) return json({ error: "missing_run_id" }, 422);

          const run = await getAgentRun(runId).catch(() => null);
          if (!run) return json({ error: "not_found" }, 404);
          if (run.user_id !== user.id) return json({ error: "forbidden" }, 403);
          if (run.status !== "running") return json({ ok: true, released: false, status: run.status });

          const progress = (run.progress ?? {}) as Record<string, unknown>;
          if (progress.executor === "server") return json({ ok: true, released: false });
          await updateAgentRun(runId, {
            progress: { ...progress, drainId: null, drainClaimedAt: 0, handedOffAt: Date.now() },
          });
          return json({ ok: true, released: true });
        } catch (e) {
          console.error("[agent-handoff] failed:", e);
          return json({ error: "server_error" }, 500);
        }
      },
    },
  },
});
