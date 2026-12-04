// ---------------------------------------------------------------------------
// POST /api/maintenance/link  { minutes?: number }
//
// Mints a time-limited access link for a closed site. Owner only.
//
// One way to authorise, server-side:
//   `Authorization: Bearer <supabase access token>` from an owner account.
//   (A previous `?key=<bypass token>` path was removed 2026-12-03: the
//   bypass token is a static string in the client bundle, so it proved
//   nothing — anyone could mint links with it.)
//
// Links are unlimited in number but each one dies at its own expiry. Duration
// defaults to 30 minutes and is clamped to 5 minutes … 24 hours.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { ok, err, assertMethod, internalError } from "@/lib/api";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import {
  ACCESS_DEFAULT_MINUTES,
  OWNER_EMAILS,
  clampMinutes,
  mintAccessToken,
} from "@/lib/maintenance-access.server";

async function isOwnerRequest(request: Request): Promise<boolean> {
  // Security (warning, 2026-12-03): minting used to also accept
  // `?key=<bypass token>`, and that token is a static string shipped in
  // the client bundle ("bw-owner-look-2026"), so anyone who read it could
  // mint maintenance access links with no account at all. Minting now
  // requires a signed-in owner account ONLY — a Bearer token whose email
  // (verified server-side against Supabase Auth) is an owner email.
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
    const user = (await res.json()) as { id?: string; email?: string; email_confirmed_at?: string | null };
    // A claimed address is not proof: require a confirmed mailbox AND a
    // platform_owners row for the account id.
    if (!user.id || !user.email_confirmed_at) return false;
    if (typeof user.email !== "string" || !OWNER_EMAILS.includes(user.email.toLowerCase())) return false;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ownerRow } = await supabaseAdmin
      .from("platform_owners")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    return !!ownerRow;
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
