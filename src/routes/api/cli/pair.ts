import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { configuredServiceRoleKey, configuredSupabasePair } from "@/lib/supabase-endpoint.server";

/**
 * POST /api/cli/pair  { code, cli, token }
 *
 * The local connect script posts the CLI's own credential file here. The code
 * was minted for a signed-in user and expires in 15 minutes, so this endpoint
 * needs no browser session — and no token is ever typed by hand.
 */
export const Route = createFileRoute("/api/cli/pair")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { code?: string; cli?: string; token?: string };
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return Response.json({ error: "Send JSON." }, { status: 400 });
        }
        const { verifyPairCode } = await import("@/lib/cli-pair.server");
        const verdict = verifyPairCode(String(body.code ?? ""));
        if ("error" in verdict) return Response.json({ error: verdict.error }, { status: 400 });

        const cli = String(body.cli ?? "").toLowerCase();
        if (!["codex", "antigravity", "cortex"].includes(cli)) {
          return Response.json({ error: "Unknown CLI." }, { status: 400 });
        }

        const { url } = configuredSupabasePair();
        const key = configuredServiceRoleKey();
        if (!url || !key) return Response.json({ error: "Server not configured." }, { status: 500 });
        const db = createClient(url, key, { auth: { persistSession: false } });

        try {
          const { saveCliConnectionForUser } = await import("@/lib/cli-connections.functions");
          const saved = await saveCliConnectionForUser(
            db,
            verdict.userId,
            cli as "codex" | "antigravity" | "cortex",
            String(body.token ?? ""),
          );
          return Response.json({ ok: true, cli: saved.cli, account: saved.account, models: saved.models });
        } catch (e) {
          const message = e instanceof Error ? e.message : "Could not save that connection.";
          return Response.json({ error: message }, { status: 400 });
        }
      },
    },
  },
});
