// POST /api/agent-heal
//
// A deliberately small, secret-free nudge used by the outside scheduler that
// keeps agent runs alive on our servers. It cannot start, read or cancel a run
// and returns no user data — it can only re-attach a drain to runs that are
// ALREADY running for their own owner and have had no server working them for
// five minutes. Resuming them is exactly what the product already wants to
// happen, so an unauthenticated caller gains nothing except making a stuck run
// unstick slightly sooner.
//
// Hard caps keep it from becoming a drain on credits or a way to hammer the
// platform: one call per IP per 5 minutes, at most 2 runs per call, and a 90s
// hold per call. The authenticated twin (/api/agent-scheduler) is the one to
// use whenever a real secret is available.

import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { healOrphanedRuns } from "@/lib/agent-heal.server";
import { refreshProviderHealthIfDue } from "@/lib/ai-health.server";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const Route = createFileRoute("/api/agent-heal")({
  server: {
    handlers: {
      GET: () => json({ ok: true, endpoint: "agent-heal", method: "POST" }),
      async POST({ request }: { request: Request }) {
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
            origin: new URL(request.url).origin,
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
