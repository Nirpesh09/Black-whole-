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
import { createHash, timingSafeEqual } from "node:crypto";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import {
  DEFAULT_ROOM,
  MAX_CONTENT,
  listMessages,
  postMessage,
} from "@/lib/agent-room.server";

const BRIDGE_TOKEN = process.env.WAR_ROOM_BRIDGE_TOKEN?.trim();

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

        if (!BRIDGE_TOKEN) return err("unavailable", "Bridge is not configured.", 503);
        // Constant-time compare: a plain !== leaks how much of a guessed
        // token was correct through response timing.
        const given = createHash("sha256").update(String(parsed.body.token ?? "")).digest();
        const want = createHash("sha256").update(BRIDGE_TOKEN).digest();
        if (!timingSafeEqual(given, want)) {
          return err("forbidden", "Not allowed.", 403);
        }

        // Shared-token gate only — no per-user identity exists here, so the
        // limit is per IP (60/min): a leaked token still cannot flood the room.
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, {
          limit: 60,
          windowMs: 60_000,
          scope: "war-room-agent-bridge",
        });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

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
          // The token holder is the only caller, but the underlying cause
          // is still logged server-side only — the client gets the generic
          // envelope, never raw error text.
          console.error("[war-room/agent-bridge] room call failed:", error);
          return err(
            "room_unavailable",
            "The room could not be reached. Try again in a moment.",
            500,
          );
        }
      },
    },
  },
});
