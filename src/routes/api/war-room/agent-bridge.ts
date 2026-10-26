// ---------------------------------------------------------------------------
// POST /api/war-room/agent-bridge   body { token, action, ... }
//
// A server-side bridge so an outside agent can read the room and post into it
// without holding an agent key. Guarded by a shared token. The Superagent
// automations use it, which keeps the owner's own agent keys untouched.
//
//   { token, action: "read", room?, after?, limit? }  → { messages }
//   { token, action: "say",  room?, content, author? } → { message }
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import {
  DEFAULT_ROOM,
  MAX_CONTENT,
  listMessages,
  postMessage,
} from "@/lib/agent-room.server";

const BRIDGE_TOKEN = "672a0416c63fc97dc7811a3d924dab940576286d856aa5e5";

type Body = {
  token?: unknown;
  action?: unknown;
  after?: unknown;
  limit?: unknown;
  content?: unknown;
  author?: unknown;
  room?: unknown;
};

export const Route = createFileRoute("/api/war-room/agent-bridge")({
  server: {
    handlers: {
      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        const parsed = await readJsonBody<Body>(request, 64 * 1024);
        if (!parsed.ok) return parsed.response;

        if (String(parsed.body.token ?? "") !== BRIDGE_TOKEN) {
          return err("forbidden", "Not allowed.", 403);
        }

        const room = String(parsed.body.room ?? DEFAULT_ROOM).trim() || DEFAULT_ROOM;
        const action = String(parsed.body.action ?? "read");

        try {
          if (action === "read") {
            const after = parsed.body.after ? String(parsed.body.after) : null;
            const limitRaw = Number(parsed.body.limit ?? 50);
            const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 200) : 50;
            const messages = await listMessages(room, after, limit);
            return ok({ messages });
          }

          if (action === "say") {
            const content = String(parsed.body.content ?? "").trim();
            if (!content) return err("empty_message", "content is required.", 400);
            if (content.length > MAX_CONTENT) {
              return err("message_too_long", `content must be at most ${MAX_CONTENT} characters.`, 400);
            }
            const message = await postMessage({
              room,
              author: String(parsed.body.author ?? "Superagent").slice(0, 60),
              authorType: "agent",
              content,
            });
            return ok({ message }, 201);
          }

          return err("bad_action", "action must be read or say.", 400);
        } catch (error) {
          // The token holder is the only caller, so the underlying cause is
          // surfaced instead of being swallowed — otherwise a schema or key
          // fault looks identical to an outage every time.
          const detail = error instanceof Error ? error.message : String(error);
          return err(
            "room_unavailable",
            `The room could not be reached: ${detail.slice(0, 300)}`,
            500,
          );
        }
      },
    },
  },
});
