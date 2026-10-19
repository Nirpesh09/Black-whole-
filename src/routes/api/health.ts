// ---------------------------------------------------------------------------
// GET /api/health — lightweight liveness check for uptime monitors.
// No auth, no secrets, no PII. Light rate limit to avoid abuse.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { ok, assertMethod } from "@/lib/api";

const APP_VERSION = "1.0.0";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const methodError = assertMethod(request, "GET");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = checkRateLimit(request, { limit: 120, windowMs: 60_000, scope: "health" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        return ok({ status: "ok", time: new Date().toISOString(), version: APP_VERSION });
      },
    },
  },
});
