/**
 * Super Memory chapter API.
 *
 * POST { threadId } — generate (or refresh) the permanent chapter summary
 * for one of the user's threads. Called by the client when a thread goes
 * quiet, or by the agent itself via the save_chapter tool.
 *
 * GET ?q=... — search the user's chapters by keyword relevance.
 * Lets the agent (or UI) pull cross-conversation memory on demand.
 */
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  generateChapterSummary,
  getRelevantChapters,
} from "@/lib/superagent-memory.server";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { telegramLinks } from "@/lib/telegram-links.server";

async function authedUserId(request: Request): Promise<string | null> {
  // Telegram bridge or normal session — same trust as superagent-chat.
  const bSec = process.env.TELEGRAM_BRIDGE_SECRET;
  const rBSec = request.headers.get("x-bridge-secret");
  const rBUser = request.headers.get("x-bridge-user-id");
  if (bSec && rBSec && rBUser && rBSec === bSec) {
    const { data: link } = await telegramLinks(supabaseAdmin)
      .select("user_id")
      .eq("user_id", rBUser)
      .not("telegram_chat_id", "is", null)
      .maybeSingle();
    if (link) return rBUser;
  }
  const supabase = userClientFromRequest(request);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export const Route = createFileRoute("/api/superagent-chapter")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const userId = await authedUserId(request);
        if (!userId) return new Response("Unauthorized", { status: 401 });
        const body = (await request.json().catch(() => null)) as {
          threadId?: string;
        } | null;
        const threadId = body?.threadId?.trim();
        if (!threadId)
          return Response.json({ ok: false, error: "threadId required" }, { status: 400 });
        const result = await generateChapterSummary(supabaseAdmin, userId, threadId);
        return Response.json(result);
      },
      GET: async ({ request }: { request: Request }) => {
        const userId = await authedUserId(request);
        if (!userId) return new Response("Unauthorized", { status: 401 });
        const q = new URL(request.url).searchParams.get("q") ?? "";
        const chapters = await getRelevantChapters(supabaseAdmin, userId, q, 10);
        return Response.json({
          ok: true,
          chapters: chapters.map((c) => ({
            id: c.id,
            title: c.title,
            thread_id: c.thread_id,
            created_at: c.created_at,
            preview: c.content.slice(0, 300),
          })),
        });
      },
    },
  },
});
