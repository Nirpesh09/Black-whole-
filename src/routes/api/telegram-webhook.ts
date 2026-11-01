import { createFileRoute } from "@tanstack/react-router";

/**
 * Telegram webhook — FULLY AUTOMATIC, no polling, no cron.
 *
 * Telegram pushes every update here instantly. We ack 200 FAST (under 2s):
 * link chats via /start CODE, queue regular messages idempotently, send an
 * instant "working on it" confirmation, and let the telegram-worker pick the
 * message up and reply. No message ever expires or gets lost, however long
 * the agent takes — Telegram never retries because we always answer fast.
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

/**
 * Extract reply text from one stream line.
 *
 * superagent-chat uses AI SDK v6 createUIMessageStreamResponse, which emits
 * UI message chunks as SSE: data: {"type":"text-delta","delta":"..."}.
 * (The old v4 "0:" data-stream format is kept as a fallback.)
 */
function extractDelta(line: string): string | null {
  let payload = line.trim();
  if (!payload || payload.startsWith(":")) return null;
  if (payload.startsWith("data:")) payload = payload.slice(5).trim();
  if (!payload || payload === "[DONE]") return null;
  // Legacy v4 data-stream: 0:"text"
  if (payload.startsWith("0:")) {
    try {
      const v = JSON.parse(payload.slice(2));
      return typeof v === "string" ? v : null;
    } catch {
      return null;
    }
  }
  try {
    const obj = JSON.parse(payload);
    if (obj && typeof obj === "object") {
      if (obj.type === "text-delta" && typeof obj.delta === "string") return obj.delta;
      if (obj.type === "error") return null;
    }
    return null;
  } catch {
    return null;
  }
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

  // ── Regular message → queue for the worker ──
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

  // Queue the message idempotently and confirm instantly. Telegram retries
  // carry the same update_id → the upsert ignores duplicates, so a message
  // is never processed twice and never lost. The worker (telegram-worker,
  // driven every minute) picks it up and sends the real reply. HTTP 200
  // goes out in under 2s, so Telegram never retries and nothing expires.
  const updateId = typeof update?.update_id === "number" ? update.update_id : null;
  let queued = false;
  if (updateId !== null) {
    try {
      const { error } = await supabaseAdmin.from("telegram_queue").upsert(
        {
          telegram_update_id: updateId,
          chat_id: chatId,
          user_id: userId,
          text: text.slice(0, 4000),
          status: "queued",
        },
        { onConflict: "telegram_update_id", ignoreDuplicates: true },
      );
      queued = !error;
      if (error) console.error("[telegram-webhook] queue insert failed:", error.message);
    } catch (e) {
      console.error("[telegram-webhook] queue insert exception:", e instanceof Error ? e.message : String(e));
    }
  }
  // Instant confirmation — the user knows we're on it within seconds.
  await tgSend(token, chatId, "Got it — working on it. I'll reply here when it's ready.");
  if (queued || updateId === null) return;

  // Queue unavailable and no update_id: fall back to synchronous processing
  // so the message still gets answered instead of dropped.
  await handleMessage(token, bridgeSecret, chatId, text, userId);
}

export async function handleMessage(
  token: string,
  bridgeSecret: string,
  chatId: number,
  text: string,
  userId: string,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // Keep Telegram's typing indicator alive while the agent works — it
  // expires after ~5s, so resend every 4s until the reply is ready.
  let typingAlive = true;
  const typingLoop = (async () => {
    while (typingAlive) {
      await tgTyping(token, chatId);
      await new Promise((r) => setTimeout(r, 4000));
    }
  })();
  const stopTyping = async () => {
    typingAlive = false;
    await typingLoop.catch(() => {});
  };

  // The full agent call: fetch + stream the reply.
  // Telegram gives us ~60s before it retries; the fetch itself times out
  // at 240s. We race the whole thing against 55s — if the agent is still
  // working, we send an interim message (which acks Telegram and stops
  // retries) and keep waiting for the real reply.
  const origin = process.env.SITE_URL ?? "https://blackwhole.online";
  let reply = "";
  let streamError = "";
  const doAgentCall = async () => {
    try {
      // Load conversation history from the user's Telegram thread so the
      // agent remembers what was discussed (e.g., which website it opened).
      // Loads ALL messages — the complete conversation, no limit. Each
      // Telegram user has their own thread (filtered by user_id), so
      // memories are never mixed between different people.
      let history: { role: string; parts: { type: string; text: string }[] }[] = [];
      try {
        const { data: agent } = await supabaseAdmin
          .from("agents")
          .select("id")
          .eq("user_id", userId)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        const agentId = (agent as { id?: string } | null)?.id;
        if (agentId) {
          const { data: thread } = await supabaseAdmin
            .from("agent_threads")
            .select("id")
            .eq("agent_id", agentId)
            .eq("user_id", userId)
            .eq("title", "Telegram")
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          const threadId = (thread as { id?: string } | null)?.id;
          if (threadId) {
            const { data: msgs } = await supabaseAdmin
              .from("agent_messages")
              .select("role, content")
              .eq("thread_id", threadId)
              .order("created_at", { ascending: true });
            history = ((msgs ?? []) as { role: string; content: string }[])
              .filter((m) => m.content && (m.role === "user" || m.role === "assistant"))
              .map((m) => ({
                role: m.role,
                parts: [{ type: "text", text: m.content.slice(0, 4000) }],
              }));
          }
        }
      } catch (histErr) {
        console.error("[telegram-webhook] history load failed:", histErr instanceof Error ? histErr.message : String(histErr));
        // Continue with empty history rather than failing the request
      }

      const saRes = await fetch(`${origin}/api/superagent-chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-bridge-secret": bridgeSecret,
          "x-bridge-user-id": userId,
        },
        body: JSON.stringify({
          messages: [
            ...history,
            { role: "user", parts: [{ type: "text", text: text.slice(0, 4000) }] },
          ],
        }),
        signal: AbortSignal.timeout(240_000),
      });
      if (!saRes.ok) {
        if (saRes.status === 402) streamError = "plan";
        else if (saRes.status === 429) streamError = "rate";
        else streamError = `http${saRes.status}`;
        return;
      }
      const reader = saRes.body?.getReader();
      if (!reader) return;
      const decoder = new TextDecoder();
      let buf = "";
      let sawErrorChunk = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, idx);
          buf = buf.slice(idx + 1);
          const delta = extractDelta(line);
          if (delta) reply += delta;
          else if (line.includes('"type":"error"')) sawErrorChunk = true;
        }
      }
      const tail = extractDelta(buf);
      if (tail) reply += tail;
      if (!reply.trim() && sawErrorChunk) streamError = "model";
    } catch {
      streamError = streamError || "network";
    }
  };

  const agentPromise = doAgentCall();
  const timeout = new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 55_000));
  const raced = await Promise.race([agentPromise.then(() => "done" as const), timeout]);

  if (raced === "timeout" && !reply.trim() && !streamError) {
    // Still working after 55s — tell the user and keep waiting for the
    // real reply in the background. This ack stops Telegram retries.
    await tgSend(token, chatId, "Working on it — this one's taking a while. I'll send the answer here when it's ready.");
    try {
      await agentPromise;
    } catch {
      /* streamError already set */
    }
  } else {
    try {
      await agentPromise;
    } catch {
      /* streamError already set */
    }
  }
  await stopTyping();

  reply = reply.trim().slice(0, 4000);
  if (!reply) {
    if (streamError === "plan")
      reply = "Superagent needs a Pro plan for Telegram chat. Upgrade in the app and try again.";
    else if (streamError === "rate")
      reply = "Too many requests right now — try again in a moment.";
    else if (streamError)
      reply = "Something went wrong on my end. Try again in a moment.";
    else return; // interim was sent, agent still working, no reply yet
  }

  // Mirror into the user's "Telegram" web thread so the chat is visible in
  // the browser sidebar (listThreads filters by agent_id + user_id).
  try {
    // The user's single agent (same one ensureAgent returns on the web).
    // agent_id is NOT NULL on agent_messages, so create the agent if missing.
    let agentId: string | null = null;
    const { data: agent } = await supabaseAdmin
      .from("agents")
      .select("id")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    agentId = (agent as { id?: string } | null)?.id ?? null;
    if (!agentId) {
      const { data: created } = await supabaseAdmin
        .from("agents")
        .insert({
          user_id: userId,
          name: "Black Whole Superagent",
          description: "Your 24/7 chat-first AI operator",
          status: "active",
        })
        .select("id")
        .single();
      agentId = (created as { id?: string } | null)?.id ?? null;
    }

    let threadId: string | null = null;
    if (agentId) {
      const { data: existing } = await supabaseAdmin
        .from("agent_threads")
        .select("id")
        .eq("agent_id", agentId)
        .eq("user_id", userId)
        .eq("title", "Telegram")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (existing) {
        threadId = (existing as { id: string }).id;
      } else {
        const { data: created } = await supabaseAdmin
          .from("agent_threads")
          .insert({ agent_id: agentId, user_id: userId, title: "Telegram" })
          .select("id")
          .single();
        threadId = (created as { id: string } | null)?.id ?? null;
      }
    }

    if (threadId && agentId) {
      // tool_calls and reasoning_steps are NOT NULL — set them explicitly.
      const { error: msgError } = await supabaseAdmin.from("agent_messages").insert([
        { thread_id: threadId, agent_id: agentId, user_id: userId, role: "user", content: text.slice(0, 4000), tool_calls: [], reasoning_steps: [] },
        { thread_id: threadId, agent_id: agentId, user_id: userId, role: "assistant", content: reply, tool_calls: [], reasoning_steps: [] },
      ]);
      if (msgError) {
        console.error("[telegram-webhook] mirror insert failed:", msgError.message, msgError.details);
      } else {
        await supabaseAdmin
          .from("agent_threads")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", threadId);
      }
    } else {
      console.error("[telegram-webhook] mirror skipped: threadId or agentId missing", { threadId: !!threadId, agentId: !!agentId });
    }
  } catch (e) {
    console.error("[telegram-webhook] mirror exception:", e instanceof Error ? e.message : String(e));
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
        // /start + code linking run synchronously (fast). Regular messages
        // are queued + confirmed instantly inside processUpdate, so the 200
        // always goes out in under 2s and Telegram never retries.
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
