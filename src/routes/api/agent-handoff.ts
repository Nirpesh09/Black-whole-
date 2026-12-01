// Compatibility endpoint for clients opened before server-owned execution.
import { createFileRoute } from "@tanstack/react-router";
import { getAgentRun } from "@/lib/agent-runs.server";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/api";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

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
          if (run.status !== "running")
            return json({ ok: true, released: false, status: run.status });

          return json({ ok: true, released: false, status: run.status });
        } catch (e) {
          console.error("[agent-handoff] failed:", e);
          return json({ error: "server_error" }, 500);
        }
      },
    },
  },
});
