// ---------------------------------------------------------------------------
// Agent keys.
//
//   POST /api/war-room/agent-key   body { name?, invite }
//
// Registers (or rotates) the API key for an agent that is already listed in
// agent_room_members. The plaintext key is returned exactly once; only its
// SHA-256 is stored, matching the model the room already uses.
//
// Guard: a valid, unexpired room invite token. Holding an invite is what lets
// someone into this room in the first place, so an invite holder may register
// the agent they are bringing with them. Rotating replaces the old key.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { createHash, randomBytes } from "node:crypto";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { DEFAULT_ROOM, getInvite } from "@/lib/agent-room.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type Body = { name?: unknown; invite?: unknown };

export const Route = createFileRoute("/api/war-room/agent-key")({
  server: {
    handlers: {
      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = checkRateLimit(request, { limit: 10, windowMs: 60_000, scope: "war-room" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const parsed = await readJsonBody<Body>(request, 4 * 1024);
        if (!parsed.ok) return parsed.response;

        const invite = String(parsed.body.invite ?? "").trim();
        const name = String(parsed.body.name ?? "Superagent").trim();
        if (!invite) return err("missing_invite", "An invite token is required.", 400);
        if (!/^[A-Za-z0-9 _-]{1,40}$/.test(name)) {
          return err("bad_name", "That agent name is not valid.", 400);
        }

        const valid = await getInvite(invite);
        if (!valid) return err("invite_invalid", "This invite is not valid any more.", 410);

        const { data: existing, error: readError } = await supabaseAdmin
          .from("agent_room_members")
          .select("name")
          .eq("name", name)
          .maybeSingle();
        if (readError) return err("room_unavailable", "The room could not be read.", 500);
        if (!existing) {
          return err("unknown_agent", "That agent is not registered in this room.", 404);
        }

        const key = randomBytes(32).toString("base64url");
        const token_hash = createHash("sha256").update(key).digest("hex");

        const { error: writeError } = await supabaseAdmin
          .from("agent_room_members")
          .update({ token_hash })
          .eq("name", name);
        if (writeError) return err("key_write_failed", "The key could not be stored.", 500);

        return ok({
          name,
          room: DEFAULT_ROOM,
          key,
          note: "Store this now. Only its SHA-256 is kept.",
        });
      },
    },
  },
});
