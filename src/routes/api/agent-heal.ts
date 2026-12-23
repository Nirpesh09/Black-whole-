// Legacy healer endpoint. Like the scheduler, only an authenticated worker may
// resume orphaned runs or initiate model health checks.
import { createFileRoute } from "@tanstack/react-router";
import { rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { sweepKeyOk } from "@/lib/agent-scheduler-auth.server";
import { healOrphanedRuns } from "@/lib/agent-heal.server";
import { refreshProviderHealthIfDue } from "@/lib/ai-health.server";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const Route = createFileRoute("/api/agent-heal")({
  server: {
    handlers: {
      GET: () => json({ ok: true, endpoint: "agent-heal", method: "POST" }),
      async POST({ request }: { request: Request }) {
        if (!sweepKeyOk(request)) return json({ error: "unauthorized" }, 401);
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, {
          limit: 1,
          windowMs: 5 * 60_000,
          scope: "agent-heal",
        });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        // Keep provider health current without anyone watching: a dead or
        // hanging backend is demoted long before a user's build hits it.
        void refreshProviderHealthIfDue().catch(() => null);

        try {
          const result = await healOrphanedRuns({
            maxRuns: 2,
            budgetMs: 45_000,
            minIdleMs: 45_000,
          });
          // Counts only: no run ids, project ids or prompts leave the server.
          return json({
            ok: result.ok,
            reason: result.reason,
            orphaned: result.orphaned,
            resumed: result.resumed.length,
          });
        } catch (e) {
          console.error("[agent-heal] failed:", e);
          return json({ ok: false, error: "heal_failed" }, 500);
        }
      },
    },
  },
});
