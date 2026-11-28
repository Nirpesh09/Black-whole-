// ---------------------------------------------------------------------------
// POST /api/maintenance/link  { minutes?: number }
//
// Mints a time-limited access link for a closed site. Owner only.
//
// Two ways to authorise, both server-side:
//   1. `Authorization: Bearer <supabase access token>` from an owner account.
//   2. `?key=<bypass token>` — the same token used for `?bw_bypass=`, so the
//      owner can mint a link from a phone without signing in.
//
// Links are unlimited in number but each one dies at its own expiry. Duration
// defaults to 30 minutes and is clamped to 5 minutes … 24 hours.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { ok, err, assertMethod, internalError } from "@/lib/api";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { MAINTENANCE } from "@/lib/maintenance";
import {
  ACCESS_DEFAULT_MINUTES,
  OWNER_EMAILS,
  clampMinutes,
  mintAccessToken,
} from "@/lib/maintenance-access.server";

async function isOwnerRequest(request: Request): Promise<boolean> {
  const url = new URL(request.url);
  if (url.searchParams.get("key") === MAINTENANCE.bypassToken) return true;

  const header = request.headers.get("authorization") ?? "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!bearer) return false;

  const { resolveSupabaseEndpoint } = await import("@/lib/supabase-endpoint.server");
  const { url: supaUrl, key } = await resolveSupabaseEndpoint();
  if (!supaUrl || !key) return false;

  try {
    const res = await fetch(`${supaUrl.replace(/\/$/, "")}/auth/v1/user`, {
      headers: { apikey: key, Authorization: `Bearer ${bearer}` },
    });
    if (!res.ok) return false;
    const user = (await res.json()) as { email?: string };
    return typeof user.email === "string" && OWNER_EMAILS.includes(user.email.toLowerCase());
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/maintenance/link")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        const verdict = checkRateLimit(request, {
          limit: 30,
          windowMs: 60_000,
          scope: "maintenance-link",
        });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        try {
          if (!(await isOwnerRequest(request))) {
            return err("forbidden", "Only the site owner can create access links.", 403);
          }

          let body: { minutes?: unknown } = {};
          try {
            body = (await request.json()) as { minutes?: unknown };
          } catch {
            // Empty body is fine: use the default duration.
          }

          const minutes = clampMinutes(body.minutes ?? ACCESS_DEFAULT_MINUTES);
          const expiresAt = Date.now() + minutes * 60_000;
          const token = mintAccessToken(expiresAt);

          const origin = new URL(request.url).origin;
          return ok({
            url: `${origin}/?access=${encodeURIComponent(token)}`,
            minutes,
            expiresAt: new Date(expiresAt).toISOString(),
          });
        } catch {
          return internalError("link_failed");
        }
      },
    },
  },
});
