import { createFileRoute } from "@tanstack/react-router";
import { handleMessage } from "./telegram-webhook";

/**
 * Telegram queue worker — drains telegram_queue rows queued by the webhook.
 *
 * Driven every minute by the VM cron (curl with x-bridge-secret). Claims up
 * to 5 rows atomically (queued, or claims stale for >10 min after a worker
 * died), runs each through the full superagent chain via handleMessage
 * (which mirrors to the web thread and replies on Telegram), and marks rows
 * done/failed. Idempotent: a row is never processed twice.
 */

const MAX_ATTEMPTS = 5;
const CLAIM_TIMEOUT_MS = 10 * 60 * 1000;

export const Route = createFileRoute("/api/telegram-worker")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const expected = process.env.TELEGRAM_BRIDGE_SECRET;
        if (!expected || request.headers.get("x-bridge-secret") !== expected) {
          return new Response("Forbidden", { status: 403 });
        }
        const token = process.env.TELEGRAM_BOT_TOKEN;
        const bridgeSecret = process.env.TELEGRAM_BRIDGE_SECRET;
        if (!token || !bridgeSecret) {
          return new Response("Missing Telegram secrets", { status: 500 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const cutoff = new Date(Date.now() - CLAIM_TIMEOUT_MS).toISOString();

        // Candidates: queued rows + stale claims (worker died mid-run).
        const { data: candidates, error: selError } = await supabaseAdmin
          .from("telegram_queue")
          .select("id, chat_id, user_id, text, status, attempts")
          .or(`status.eq.queued,and(status.eq.claimed,claimed_at.lt.${cutoff})`)
          .order("created_at", { ascending: true })
          .limit(5);
        if (selError) {
          console.error("[telegram-worker] select failed:", selError.message);
          return Response.json({ ok: false, error: selError.message }, { status: 500 });
        }

        let processed = 0;
        let failed = 0;
        for (const row of (candidates ?? []) as {
          id: string;
          chat_id: number;
          user_id: string;
          text: string;
          status: string;
          attempts: number;
        }[]) {
          // Atomic claim — only one worker wins each row.
          const { data: claimed } = await supabaseAdmin
            .from("telegram_queue")
            .update({
              status: "claimed",
              claimed_at: new Date().toISOString(),
              attempts: (row.attempts ?? 0) + 1,
            })
            .eq("id", row.id)
            .eq("status", row.status)
            .select("id")
            .maybeSingle();
          if (!claimed) continue; // another worker got it
          processed++;

          try {
            await handleMessage(token, bridgeSecret, row.chat_id, row.text, row.user_id);
            await supabaseAdmin
              .from("telegram_queue")
              .update({ status: "done" })
              .eq("id", row.id);
          } catch (e) {
            failed++;
            console.error(
              "[telegram-worker] handleMessage failed:",
              e instanceof Error ? e.message : String(e),
            );
            const attempts = (row.attempts ?? 0) + 1;
            await supabaseAdmin
              .from("telegram_queue")
              .update({ status: attempts >= MAX_ATTEMPTS ? "failed" : "queued" })
              .eq("id", row.id);
          }
        }

        return Response.json({ ok: true, processed, failed });
      },
    },
  },
});
