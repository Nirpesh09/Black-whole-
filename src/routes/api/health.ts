// ---------------------------------------------------------------------------
// GET /api/health — lightweight liveness check for uptime monitors.
// No auth, no secrets, no PII, no version disclosure. Light rate limit.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { ok, assertMethod } from "@/lib/api";

/**
 * Reports whether the configured Supabase project actually accepts our key.
 *
 * A URL and a key from two different projects fails silently and completely:
 * every browser auth call answers 401 "Invalid API key", so sign-up and
 * sign-in stop working while the rest of the site still renders. This turns
 * that into one readable word on /api/health. No secrets are returned.
 */
async function supabaseHealth(): Promise<string> {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["SUPABASE_ANON_KEY"];
  if (!url || !key) return "not_configured";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const response = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (response.ok) return "ok";
    if (response.status === 401) return "key_mismatch";
    return `http_${response.status}`;
  } catch {
    return "unreachable";
  }
}

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const methodError = assertMethod(request, "GET");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = checkRateLimit(request, { limit: 120, windowMs: 60_000, scope: "health" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        return ok({ status: "ok", time: new Date().toISOString(), supabase: await supabaseHealth() });
      },
    },
  },
});
