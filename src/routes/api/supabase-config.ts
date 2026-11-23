// ---------------------------------------------------------------------------
// GET /api/supabase-config — the Supabase project the server actually uses.
//
// The browser bundle bakes VITE_SUPABASE_* at build time. When those values
// drift from the server's (a stale key left over from a previous project is
// the case we hit on 2026-11-22), the client authenticates against a project
// that rejects its key: every auth call answers 401 "Invalid API key" while
// the rest of the site still renders. Sign-up dies silently.
//
// These two values are public by design — they already ship inside the client
// bundle — so serving them is not a disclosure. The server env stays the one
// source of truth and the browser adopts it at runtime.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { ok, assertMethod } from "@/lib/api";

export const Route = createFileRoute("/api/supabase-config")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const methodError = assertMethod(request, "GET");
        if (methodError) return methodError;

        const verdict = checkRateLimit(request, { limit: 240, windowMs: 60_000, scope: "supabase-config" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        // Verified pair: if the configured URL rejects the key (the drift that
        // broke sign-in), hand the browser the project the key really belongs to.
        const { resolveSupabaseEndpoint } = await import("@/lib/supabase-endpoint.server");
        const { url, key, verified } = await resolveSupabaseEndpoint();

        if (!url || !key) {
          // Nothing to hand out: the browser keeps whatever the build baked in.
          return ok({ configured: false });
        }

        return ok({ configured: true, url, key, verified });
      },
    },
  },
});
