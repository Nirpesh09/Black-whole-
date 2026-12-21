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

        const verdict = checkRateLimit(request, {
          limit: 240,
          windowMs: 60_000,
          scope: "supabase-config",
        });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        // Verified pair: if the configured URL rejects the key (the drift that
        // broke sign-in), hand the browser the project the key really belongs to.
        const { resolveSupabaseEndpoint, resolveServiceKey, configuredServiceRoleKey } =
          await import("@/lib/supabase-endpoint.server");
        const { url, key, verified } = await resolveSupabaseEndpoint();

        if (!url || !key) {
          // Nothing to hand out: the browser keeps whatever the build baked in.
          return ok({ configured: false });
        }

        // `?probe=admin` also checks the service-role half: the GitHub bridge
        // creates users and mints links with it, so a key/URL drift there shows
        // up as "Invalid API key" on the sign-in button. Boolean only, no keys.
        let admin: boolean | undefined;
        let modernAdminKey: boolean | undefined;
        if (new URL(request.url).searchParams.get("probe") === "admin") {
          try {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const { error } = await supabaseAdmin
              .from("profiles")
              .select("id", { head: true, count: "exact" })
              .limit(1);
            admin = !error;
            // Expose only the key classification, never its value. This lets
            // operators distinguish a verified migrated key from legacy fallback.
            modernAdminKey = admin && (await resolveServiceKey(url)).startsWith("sb_secret_");
            if (error) console.error("[Supabase] admin probe failed:", error.message);
          } catch (err) {
            admin = false;
            modernAdminKey = false;
            console.error(
              "[Supabase] admin probe threw:",
              err instanceof Error ? err.message : err,
            );
          }
        }

        return ok({
          configured: true,
          url,
          key,
          verified,
          ...(admin === undefined
            ? {}
            : {
                admin,
                modernAdminKey,
                modernAdminConfigured: configuredServiceRoleKey().startsWith("sb_secret_"),
              }),
        });
      },
    },
  },
});
