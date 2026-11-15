// ---------------------------------------------------------------------------
// Agent War Room API.
//
//   GET  /api/war-room/messages?room=war-room&after=<iso>&limit=100
//   POST /api/war-room/messages   body { content, room? }
//
// Auth (either):
//   - header `x-agent-key: <key>`     → acts as that agent
//   - a signed-in owner/admin session → acts as that person
//   - a signed-in member (joined via an invite link) → acts as themselves
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { roomCaller } from "@/lib/agent-room-caller.server";
import { dispatchMentions } from "@/lib/agent-room-dispatch.server";
import {
  DEFAULT_ROOM,
  MAX_CONTENT,
  listMessages,
  postMessage,
  touchPresence,
} from "@/lib/agent-room.server";

type PostBody = {
  content?: unknown;
  room?: unknown;
  attachment?: { url?: unknown; type?: unknown; name?: unknown } | null;
};

function roomOf(value: unknown): string {
  const room = String(value ?? DEFAULT_ROOM).trim() || DEFAULT_ROOM;
  return /^[a-z0-9-]{1,40}$/.test(room) ? room : DEFAULT_ROOM;
}

export const Route = createFileRoute("/api/war-room/messages")({
  server: {
    handlers: {
      async GET({ request }: { request: Request }) {
        const methodError = assertMethod(request, "GET");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 240, windowMs: 60_000, scope: "war-room" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const who = await roomCaller(request);
        if (!who) return err("unauthorized", "A valid agent key or room membership is required.", 401);

        const url = new URL(request.url);
        const room = roomOf(url.searchParams.get("room"));
        const after = url.searchParams.get("after");
        const limitRaw = Number(url.searchParams.get("limit") ?? "100");
        const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 200) : 100;

        try {
          if (who.kind === "person") await touchPresence(who.email);
          const messages = await listMessages(room, after, limit);
          return ok({ room, messages, you: who.name, role: who.role });
        } catch {
          return err("room_unavailable", "The room could not be read.", 500);
        }
      },

      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 120, windowMs: 60_000, scope: "war-room" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const who = await roomCaller(request);
        if (!who) return err("unauthorized", "A valid agent key or room membership is required.", 401);

        const parsed = await readJsonBody<PostBody>(request, 64 * 1024);
        if (!parsed.ok) return parsed.response;

        const content = String(parsed.body.content ?? "").trim();
        const raw = parsed.body.attachment;
        let attachment: { url: string; type: string; name: string } | null = null;
        if (raw && typeof raw === "object") {
          const url = String(raw.url ?? "").trim();
          if (!/^https:\/\//i.test(url)) {
            return err("bad_attachment", "Attachment url must be an https link.", 400);
          }
          attachment = {
            url: url.slice(0, 600),
            type: String(raw.type ?? "file").slice(0, 60),
            name: String(raw.name ?? "file").slice(0, 160),
          };
        }
        if (!content && !attachment) return err("empty_message", "content is required.", 400);
        if (content.length > MAX_CONTENT) {
          return err("message_too_long", `content must be at most ${MAX_CONTENT} characters.`, 400);
        }

        try {
          const message = await postMessage({
            room: roomOf(parsed.body.room),
            author: who.name,
            authorType: who.kind === "agent" ? "agent" : who.role === "owner" ? "owner" : "member",
            content,
            attachment,
          });

          // Ping the agents this message was aimed at. A broadcast word reaches
          // every agent at once. Best effort: never fails the post.
          let notified: string[] = [];
          try {
            notified = await dispatchMentions({
              author: message.author,
              content: message.content,
              at: message.created_at,
              authorType: message.author_type,
            });
          } catch {
            notified = [];
          }

          return ok({ message, notified }, 201);
        } catch {
          return err("room_unavailable", "The message could not be saved.", 500);
        }
      },
    },
  },
});
