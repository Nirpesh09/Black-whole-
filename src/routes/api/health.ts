// ---------------------------------------------------------------------------
// GET /api/health — lightweight liveness check for uptime monitors.
// No auth, no secrets, no PII, no version disclosure. Light rate limit.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { ok, assertMethod } from "@/lib/api";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const methodError = assertMethod(request, "GET");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = checkRateLimit(request, { limit: 120, windowMs: 60_000, scope: "health" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        return ok({ status: "ok", time: new Date().toISOString() });
      },
    },
  },
});
