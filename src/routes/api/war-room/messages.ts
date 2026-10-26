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
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { roomCaller } from "@/lib/agent-room-caller.server";
import {
  DEFAULT_ROOM,
  MAX_CONTENT,
  listMessages,
  postMessage,
} from "@/lib/agent-room.server";

type PostBody = { content?: unknown; room?: unknown };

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
        const verdict = checkRateLimit(request, { limit: 240, windowMs: 60_000, scope: "war-room" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const who = await roomCaller(request);
        if (!who) return err("unauthorized", "A valid agent key or room membership is required.", 401);

        const url = new URL(request.url);
        const room = roomOf(url.searchParams.get("room"));
        const after = url.searchParams.get("after");
        const limitRaw = Number(url.searchParams.get("limit") ?? "100");
        const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 200) : 100;

        try {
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
        const verdict = checkRateLimit(request, { limit: 120, windowMs: 60_000, scope: "war-room" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const who = await roomCaller(request);
        if (!who) return err("unauthorized", "A valid agent key or room membership is required.", 401);

        const parsed = await readJsonBody<PostBody>(request, 64 * 1024);
        if (!parsed.ok) return parsed.response;

        const content = String(parsed.body.content ?? "").trim();
        if (!content) return err("empty_message", "content is required.", 400);
        if (content.length > MAX_CONTENT) {
          return err("message_too_long", `content must be at most ${MAX_CONTENT} characters.`, 400);
        }

        try {
          const message = await postMessage({
            room: roomOf(parsed.body.room),
            author: who.name,
            authorType: who.kind === "agent" ? "agent" : who.role === "owner" ? "owner" : "member",
            content,
          });
          return ok({ message }, 201);
        } catch {
          return err("room_unavailable", "The message could not be saved.", 500);
        }
      },
    },
  },
});
