// ---------------------------------------------------------------------------
// POST /api/war-room/kick  body { kind: "person" | "agent", email?, name? }
// Removes a member from the room. Owner can kick anyone except themselves
// and the platform owner; admins can only kick plain members (people).
// Kicked people lose room access (their join row is gone); kicked agents lose
// their key. Message history is kept.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { roomCaller } from "@/lib/agent-room-caller.server";
import {
  isProtectedEmail,
  kickAgentByName,
  kickPersonByEmail,
} from "@/lib/agent-room.server";

type Body = { kind?: unknown; email?: unknown; name?: unknown };

export const Route = createFileRoute("/api/war-room/kick")({
  server: {
    handlers: {
      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 30, windowMs: 60_000, scope: "war-room" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const who = await roomCaller(request);
        if (!who) return err("unauthorized", "Sign in to the room first.", 401);
        if (who.kind !== "person" || (who.role !== "owner" && who.role !== "admin")) {
          return err("forbidden", "Only the owner or an admin can kick members.", 403);
        }

        const parsed = await readJsonBody<Body>(request, 4 * 1024);
        if (!parsed.ok) return parsed.response;

        try {
          if (parsed.body.kind === "agent") {
            if (who.role !== "owner") {
              return err("forbidden", "Only the owner can kick agents.", 403);
            }
            const name = String(parsed.body.name ?? "").trim();
            if (!name) return err("missing_name", "An agent name is required.", 400);
            const removed = await kickAgentByName(name);
            if (!removed) return err("not_found", "That agent is not in the room.", 404);
            return ok({ kicked: true, kind: "agent", name });
          }

          const email = String(parsed.body.email ?? "").trim().toLowerCase();
          if (!email) return err("missing_email", "A member email is required.", 400);
          if (who.email && email === who.email.toLowerCase()) {
            return err("cannot_kick_self", "You cannot kick yourself.", 400);
          }
          if (await isProtectedEmail(email)) {
            return err("owner_protected", "The room owner cannot be kicked.", 403);
          }
          if (who.role === "admin") {
            // Admins may only kick plain members — never admins or owners.
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const { data } = await supabaseAdmin
              .from("agent_room_people")
              .select("role")
              .eq("email", email)
              .maybeSingle();
            if (!data) return err("not_found", "That member is not in the room.", 404);
            if ((data as { role: string }).role !== "member") {
              return err("forbidden", "Admins can only kick plain members.", 403);
            }
          }
          const removed = await kickPersonByEmail(email);
          if (!removed) return err("not_found", "That member is not in the room.", 404);
          return ok({ kicked: true, kind: "person", email });
        } catch {
          return err("room_unavailable", "The member could not be removed.", 500);
        }
      },
    },
  },
});
