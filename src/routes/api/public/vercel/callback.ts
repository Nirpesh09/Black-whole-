import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod } from "@/lib/api";

/**
 * Vercel integration OAuth callback.
 *
 * Exchanges the real `code` for a real access token and stores it encrypted
 * against the user recorded in the one-time state row.
 */
export const Route = createFileRoute("/api/public/vercel/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const methodError = assertMethod(request, "GET");
        if (methodError) return methodError;

        // Public URL: bound the rate so stolen/guessed `state` values can't be
        // brute-forced at speed.
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 30, windowMs: 60_000, scope: "vercel-callback" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const teamId = url.searchParams.get("teamId");
        const back = `${url.origin}/settings?vercel=`;

        if (!code || !state) return Response.redirect(`${back}missing_code`, 302);

        const clientId = process.env["VERCEL_CLIENT_ID"];
        const clientSecret = process.env["VERCEL_CLIENT_SECRET"];
        if (!clientId || !clientSecret) return Response.redirect(`${back}not_configured`, 302);

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: stateRow } = await supabaseAdmin
          .from("vercel_oauth_states")
          .select("state, user_id, created_at")
          .eq("state", state)
          .maybeSingle();
        if (!stateRow) return Response.redirect(`${back}bad_state`, 302);
        await supabaseAdmin.from("vercel_oauth_states").delete().eq("state", state);

        const res = await fetch("https://api.vercel.com/v2/oauth/access_token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            code,
            redirect_uri: `${url.origin}/api/public/vercel/callback`,
          }),
          // A hung Vercel API must not hang this route forever.
          signal: AbortSignal.timeout(30_000),
        });
        const json = (await res.json()) as {
          access_token?: string;
          team_id?: string | null;
          error?: string;
        };
        if (!res.ok || !json.access_token) {
          return Response.redirect(`${back}${encodeURIComponent(json.error ?? "exchange_failed")}`, 302);
        }

        let accountName: string | null = null;
        try {
          const who = await fetch("https://api.vercel.com/v2/user", {
            headers: { Authorization: `Bearer ${json.access_token}` },
            signal: AbortSignal.timeout(30_000),
          });
          if (who.ok) {
            const u = (await who.json()) as { user?: { username?: string; name?: string } };
            accountName = u.user?.username ?? u.user?.name ?? null;
          }
        } catch {
          /* the connection still works without a display name */
        }

        const { encryptSecret } = await import("@/lib/provider-crypto.server");
        await supabaseAdmin.from("vercel_connections").upsert(
          {
            user_id: stateRow.user_id,
            encrypted_token: encryptSecret(json.access_token),
            team_id: json.team_id ?? teamId ?? null,
            account_name: accountName,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );

        return Response.redirect(`${back}connected`, 302);
      },
    },
  },
});
