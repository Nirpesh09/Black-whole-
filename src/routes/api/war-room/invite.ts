// ---------------------------------------------------------------------------
// Invite links.
//   POST /api/war-room/invite  → create an invite, returns the join link
//   GET  /api/war-room/invite  → list recent invites
// Only the owner and admins can invite. Members joining through a link are the
// only way in besides being the owner.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { canInvite, roomCaller } from "@/lib/agent-room-caller.server";
import { createInvite, listInvites, type RoomRole } from "@/lib/agent-room.server";

type Body = { role?: unknown; maxUses?: unknown; ttlDays?: unknown };

function joinLink(token: string): string {
  return `https://blackwhole.online/join-room?t=${token}`;
}

export const Route = createFileRoute("/api/war-room/invite")({
  server: {
    handlers: {
      async GET({ request }: { request: Request }) {
        const methodError = assertMethod(request, "GET");
        if (methodError) return methodError;
        const who = await roomCaller(request);
        if (!who) return err("unauthorized", "Sign in to the room first.", 401);
        if (!canInvite(who) || !who.userId || !who.email) return err("forbidden", "Only verified owners or admins can invite.", 403);
        try {
          const invites = await listInvites();
          return ok({ invites: invites.map((i) => ({ ...i, link: joinLink(i.token) })) });
        } catch {
          return err("room_unavailable", "Invites could not be read.", 500);
        }
      },

      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 30, windowMs: 60_000, scope: "war-room" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const who = await roomCaller(request);
        if (!who) return err("unauthorized", "Sign in to the room first.", 401);
        if (!canInvite(who) || !who.userId || !who.email) return err("forbidden", "Only verified owners or admins can invite.", 403);

        const parsed = await readJsonBody<Body>(request, 4 * 1024);
        if (!parsed.ok) return parsed.response;

        const role: RoomRole = parsed.body.role === "admin" ? "admin" : "member";
        // Clamp: an unbounded invite is a standing open door. Caps match
        // the values createInvite already treats as sane defaults.
        const maxUsesRaw = Number(parsed.body.maxUses);
        const ttlDaysRaw = Number(parsed.body.ttlDays);
        const maxUses = Number.isFinite(maxUsesRaw)
          ? Math.min(Math.max(Math.floor(maxUsesRaw), 1), 100)
          : 50;
        const ttlDays = Number.isFinite(ttlDaysRaw)
          ? Math.min(Math.max(Math.floor(ttlDaysRaw), 1), 90)
          : 30;

        try {
          const invite = await createInvite({
            createdBy: who.userId,
            role,
            maxUses,
            ttlDays,
          });
          return ok({ invite: { ...invite, link: joinLink(invite.token) } }, 201);
        } catch {
          return err("invite_failed", "The invite could not be created.", 500);
        }
      },
    },
  },
});
