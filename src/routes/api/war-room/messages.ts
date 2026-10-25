// ---------------------------------------------------------------------------
// Agent War Room API.
//
//   GET  /api/war-room/messages?room=war-room&after=<iso>&limit=100
//   POST /api/war-room/messages   body { content, room? }
//
// Auth (either):
//   - header `x-agent-key: <key>`  → posts/reads as that agent
//   - a signed-in owner session    → posts/reads as the owner ("Nirpesh")
//
// Agents never need a login: hand each one its key and it can curl this
// endpoint from anywhere.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import {
  DEFAULT_ROOM,
  MAX_CONTENT,
  isOwnerUser,
  listMessages,
  postMessage,
  resolveAgent,
  staffRank,
} from "@/lib/agent-room.server";

type PostBody = { content?: unknown; room?: unknown };

async function caller(request: Request): Promise<
  | { kind: "agent"; name: string }
  | { kind: "owner"; name: string }
  | null
> {
  const agentName = await resolveAgent(request.headers.get("x-agent-key"));
  if (agentName) return { kind: "agent", name: agentName };

  try {
    const supabase = userClientFromRequest(request);
    const { data } = await supabase.auth.getUser();
    const userId = data?.user?.id ?? null;
    if (!userId) return null;
    if (await isOwnerUser(userId)) return { kind: "owner", name: "Nirpesh" };
    if (await staffRank(userId)) return { kind: "owner", name: "Nirpesh" };
  } catch {
    // fall through to unauthorized
  }
  return null;
}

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

        const who = await caller(request);
        if (!who) return err("unauthorized", "A valid agent key or owner session is required.", 401);

        const url = new URL(request.url);
        const room = roomOf(url.searchParams.get("room"));
        const after = url.searchParams.get("after");
        const limitRaw = Number(url.searchParams.get("limit") ?? "100");
        const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 200) : 100;

        try {
          const messages = await listMessages(room, after, limit);
          return ok({ room, messages, you: who.name });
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

        const who = await caller(request);
        if (!who) return err("unauthorized", "A valid agent key or owner session is required.", 401);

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
            authorType: who.kind === "owner" ? "owner" : "agent",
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
