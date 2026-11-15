// POST /api/ai-health
//
// Probe every AI backend and report which ones actually answer. Results are fed
// into the router's health table, so this doubles as the "learn the truth"
// button: after it runs, runs are served by the providers that answered.
//
// Safety: fixed prompt, no user input, no user data, 1 call per IP per 5 min.

import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { probeAllProviders, loadPersistedHealth } from "@/lib/ai-health.server";
import { routeRequest } from "@/lib/ai-router.server";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const Route = createFileRoute("/api/ai-health")({
  server: {
    handlers: {
      GET: () => json({ ok: true, endpoint: "ai-health", method: "POST" }),
      async POST({ request }: { request: Request }) {
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, {
          limit: 1,
          windowMs: 5 * 60_000,
          scope: "ai-health",
        });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        await loadPersistedHealth();
        const results = await probeAllProviders();
        const working = results.filter((r) => r.ok).map((r) => r.id);

        // What a real build run will try now that health decides the order.
        const routed = routeRequest({
          prompt: "Build me a landing page for a coffee shop with hours, menu and contact.",
          hasFiles: false,
          priorTurns: 0,
          access: { isPro: true, isPremium: true, isOwner: true },
        });
        return json({
          ok: working.length > 0,
          working,
          configured: results.filter((r) => r.configured).map((r) => r.id),
          build_chain: routed.chain,
          build_head_ok: routed.chain.slice(0, 3).map((id) => {
            const r = results.find((x) => x.id === id);
            return { id, ok: !!r?.ok, ms: r?.ms ?? 0 };
          }),
          results,
        });
      },
    },
  },
});
