import { createFileRoute } from "@tanstack/react-router";
import { err, readJsonBody } from "@/lib/api";
import { telegramLinks } from "@/lib/telegram-links.server";

/**
 * Telegram <-> Superagent bridge (server side).
 *
 * Called ONLY by the user's own VM poller (shared TELEGRAM_BRIDGE_SECRET).
 * Two actions:
 *  - { action: "link", code, chat_id, username, name } → links the Telegram
 *    chat to the Black Whole user who owns the code.
 *  - { action: "message", chat_id, text } → runs the text through the user's
 *    Superagent and returns { reply }. The exchange is also appended to the
 *    user's most recent agent thread so it shows in the web chat too.
 */

export const Route = createFileRoute("/api/telegram-bridge")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const expected = process.env.TELEGRAM_BRIDGE_SECRET;
        const got = request.headers.get("x-bridge-secret");
        if (!expected || !got || got !== expected) {
          return err("forbidden", "Bad bridge secret.", 403);
        }

        const body = (await readJsonBody(request).catch(() => null)) as any;
        if (!body || typeof body.action !== "string") {
          return err("bad_request", "Missing action.", 400);
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // ── Link a Telegram chat to a user via their unique code ──
        if (body.action === "link") {
          const code = String(body.code ?? "").trim().toUpperCase();
          const chatId = Number(body.chat_id);
          if (!code || !Number.isFinite(chatId)) {
            return err("bad_request", "Missing code or chat_id.", 400);
          }
          const { data: row } = await telegramLinks(supabaseAdmin)
            .select("user_id")
            .eq("code", code)
            .maybeSingle();
          if (!row) return Response.json({ ok: false, error: "Invalid code." });

          const { data: user } = await supabaseAdmin.auth.admin.getUserById(row.user_id as string);
          const name =
            String(body.name ?? "").trim() ||
            (user?.user?.user_metadata as any)?.full_name ||
            (user?.user?.user_metadata as any)?.name ||
            "there";

          await telegramLinks(supabaseAdmin)
            .update({
              telegram_chat_id: chatId,
              telegram_username: String(body.username ?? "").replace(/^@/, "") || null,
              telegram_name: String(body.name ?? "").trim() || null,
              linked_at: new Date().toISOString(),
            })
            .eq("user_id", row.user_id);

          return Response.json({ ok: true, name });
        }

        // ── Run a message through the user's Superagent ──
        if (body.action === "message") {
          const chatId = Number(body.chat_id);
          const text = String(body.text ?? "").trim().slice(0, 4000);
          if (!Number.isFinite(chatId) || !text) {
            return err("bad_request", "Missing chat_id or text.", 400);
          }
          const { data: link } = await telegramLinks(supabaseAdmin)
            .select("user_id")
            .eq("telegram_chat_id", chatId)
            .maybeSingle();
          if (!link) return Response.json({ ok: false, error: "Chat not linked." });
          const userId = link.user_id as string;

          // Call the Superagent on the same origin with bridge auth.
          const origin = new URL(request.url).origin;
          const saRes = await fetch(`${origin}/api/superagent-chat`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-bridge-secret": expected,
              "x-bridge-user-id": userId,
            },
            body: JSON.stringify({
              messages: [{ role: "user", parts: [{ type: "text", text }] }],
            }),
            signal: AbortSignal.timeout(240_000),
          });
          if (!saRes.ok) {
            return Response.json({ ok: false, error: `Superagent error ${saRes.status}.` });
          }

          // Collect the streamed text.
          const reader = saRes.body?.getReader();
          let reply = "";
          if (reader) {
            const decoder = new TextDecoder();
            let buf = "";
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              buf += decoder.decode(value, { stream: true });
              // Extract text deltas from the UI message stream (0:"..." chunks).
              let idx: number;
              while ((idx = buf.indexOf("\n")) >= 0) {
                const line = buf.slice(0, idx).trim();
                buf = buf.slice(idx + 1);
                if (line.startsWith("0:")) {
                  try {
                    reply += JSON.parse(line.slice(2));
                  } catch {
                    /* ignore malformed chunk */
                  }
                }
              }
            }
          }
          reply = reply.trim().slice(0, 4000) || "I couldn't generate a response. Try again.";

          // Mirror into the user's most recent web thread so it shows in the browser too.
          try {
            const { data: thread } = await supabaseAdmin
              .from("agent_threads")
              .select("id, agent_id")
              .eq("user_id", userId)
              .order("updated_at", { ascending: false })
              .limit(1)
              .maybeSingle();
            const agentId = thread?.agent_id;
            if (thread && agentId) {
              await supabaseAdmin.from("agent_messages").insert([
                { thread_id: thread.id, agent_id: agentId, user_id: userId, role: "user", content: text },
                { thread_id: thread.id, agent_id: agentId, user_id: userId, role: "assistant", content: reply },
              ]);
              await supabaseAdmin
                .from("agent_threads")
                .update({ updated_at: new Date().toISOString() })
                .eq("id", thread.id);
            }
          } catch {
            /* mirroring is best-effort */
          }

          return Response.json({ ok: true, reply });
        }

        return err("bad_request", "Unknown action.", 400);
      },
    },
  },
});
