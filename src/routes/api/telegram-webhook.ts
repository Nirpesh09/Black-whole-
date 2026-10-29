import { createFileRoute } from "@tanstack/react-router";

/**
 * Telegram webhook — FULLY AUTOMATIC, no polling, no cron.
 *
 * Telegram pushes every update here instantly. We ack 200 immediately and
 * keep processing in the background: link chats via /start CODE, route
 * messages through the user's own Superagent, send replies back via the
 * Bot API, and mirror the exchange into the user's web thread.
 *
 * Scales to any number of users: one bot, per-user codes, zero manual work.
 */

const TG_API = "https://api.telegram.org";

async function tgSend(token: string, chatId: number, text: string) {
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += 4000) chunks.push(text.slice(i, i + 4000));
  for (const chunk of chunks) {
    await fetch(`${TG_API}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: chunk }),
      signal: AbortSignal.timeout(30_000),
    }).catch(() => {});
  }
}

async function tgTyping(token: string, chatId: number) {
  await fetch(`${TG_API}/bot${token}/sendChatAction`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, action: "typing" }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => {});
}

async function processUpdate(update: any) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const bridgeSecret = process.env.TELEGRAM_BRIDGE_SECRET;
  if (!token || !bridgeSecret) return;

  const msg = update?.message;
  if (!msg) return;
  const chatId = msg.chat?.id;
  const text = (msg.text ?? "").trim();
  if (!chatId || !text) return;

  const from = msg.from ?? {};
  const username = (from.username ?? "").replace(/^@/, "");
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ").trim();

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // ── /start CODE → link ──
  if (text.startsWith("/start")) {
    const code = text.split(/\s+/)[1]?.trim().toUpperCase() ?? "";
    if (!code) {
      await tgSend(token, chatId, "Welcome! To connect, open your Black Whole Superagent chat, tap the Telegram button, and open your personal link.");
      return;
    }
    const { data: row } = await supabaseAdmin
      .from("telegram_links")
      .select("user_id")
      .eq("code", code)
      .maybeSingle();
    if (!row) {
      await tgSend(token, chatId, "That code didn't match. Open your personal Telegram link from the Black Whole app and tap Start again.");
      return;
    }
    const { data: user } = await supabaseAdmin.auth.admin.getUserById(row.user_id as string);
    const displayName =
      name ||
      (user?.user?.user_metadata as any)?.full_name ||
      (user?.user?.user_metadata as any)?.name ||
      "there";
    await supabaseAdmin
      .from("telegram_links")
      .update({
        telegram_chat_id: chatId,
        telegram_username: username || null,
        telegram_name: name || null,
        linked_at: new Date().toISOString(),
      })
      .eq("user_id", row.user_id);
    await tgSend(token, chatId, `Connected, ${displayName}! Your Telegram is now linked to your Black Whole Superagent. Just write anything and I'll answer here — the same chat also appears in your browser.`);
    return;
  }

  // ── Code sent alone (user tapped /start then sent code separately) ──
  if (/^[A-Z0-9]{6}$/.test(text.toUpperCase())) {
    const { data: row } = await supabaseAdmin
      .from("telegram_links")
      .select("user_id")
      .eq("code", text.toUpperCase())
      .maybeSingle();
    if (row) {
      const { data: user } = await supabaseAdmin.auth.admin.getUserById(row.user_id as string);
      const displayName =
        name ||
        (user?.user?.user_metadata as any)?.full_name ||
        (user?.user?.user_metadata as any)?.name ||
        "there";
      await supabaseAdmin
        .from("telegram_links")
        .update({
          telegram_chat_id: chatId,
          telegram_username: username || null,
          telegram_name: name || null,
          linked_at: new Date().toISOString(),
        })
        .eq("user_id", row.user_id);
      await tgSend(token, chatId, `Connected, ${displayName}! Your Telegram is now linked to your Black Whole Superagent. Just write anything and I'll answer here — the same chat also appears in your browser.`);
      return;
    }
  }

  // ── Regular message → user's Superagent ──
  const { data: link } = await supabaseAdmin
    .from("telegram_links")
    .select("user_id")
    .eq("telegram_chat_id", chatId)
    .maybeSingle();
  if (!link) {
    await tgSend(token, chatId, "This chat isn't linked yet. Open your personal Telegram link from the Black Whole app first.");
    return;
  }
  const userId = link.user_id as string;

  await tgTyping(token, chatId);

  // Call the Superagent with bridge auth (same-origin).
  const origin = process.env.SITE_URL ?? "https://blackwhole.online";
  let reply = "";
  try {
    const saRes = await fetch(`${origin}/api/superagent-chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-bridge-secret": bridgeSecret,
        "x-bridge-user-id": userId,
      },
      body: JSON.stringify({
        messages: [{ role: "user", parts: [{ type: "text", text: text.slice(0, 4000) }] }],
      }),
      signal: AbortSignal.timeout(240_000),
    });
    if (!saRes.ok) throw new Error(`superagent ${saRes.status}`);

    const reader = saRes.body?.getReader();
    if (reader) {
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (line.startsWith("0:")) {
            try {
              reply += JSON.parse(line.slice(2));
            } catch {
              /* ignore */
            }
          }
        }
      }
    }
  } catch {
    reply = "";
  }
  reply = reply.trim().slice(0, 4000) || "Something went wrong on my end. Try again in a moment.";

  // Mirror into the user's most recent web thread (best-effort).
  try {
    const { data: thread } = await supabaseAdmin
      .from("agent_threads")
      .select("id")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (thread) {
      await supabaseAdmin.from("agent_messages").insert([
        { thread_id: thread.id, user_id: userId, role: "user", content: text.slice(0, 4000) },
        { thread_id: thread.id, user_id: userId, role: "assistant", content: reply },
      ]);
      await supabaseAdmin
        .from("agent_threads")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", thread.id);
    }
  } catch {
    /* best-effort */
  }

  await tgSend(token, chatId, reply);
}

export const Route = createFileRoute("/api/telegram-webhook")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        // Optional shared secret (?secret=) to prove the call is from Telegram.
        const url = new URL(request.url);
        const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
        if (expected && url.searchParams.get("secret") !== expected) {
          return new Response("Forbidden", { status: 403 });
        }
        const update = (await request.json().catch(() => null)) as any;
        // Process synchronously and await: the platform may kill background
        // work after the response is sent. Telegram allows up to ~60s.
        if (update) {
          try {
            await processUpdate(update);
          } catch {
            /* reply already best-effort inside processUpdate */
          }
        }
        return new Response("OK");
      },
    },
  },
});
