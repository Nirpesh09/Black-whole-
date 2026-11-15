// ---------------------------------------------------------------------------
// POST /api/war-room/avatar  body { url: string }
// Lets a signed-in person change their own room photo. The client uploads the
// image to the war-room storage bucket first and posts the public https URL
// here; an empty url clears the photo back to initials. Needs the
// agent_room_people.avatar_url column — until that migration lands this
// returns 503 avatar_not_ready and nothing breaks.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { roomCaller } from "@/lib/agent-room-caller.server";
import { setPersonAvatar } from "@/lib/agent-room.server";

type Body = { url?: unknown };

export const Route = createFileRoute("/api/war-room/avatar")({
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
        if (who.kind !== "person" || !who.email) {
          return err("forbidden", "Only signed-in members can set a photo.", 403);
        }

        const parsed = await readJsonBody<Body>(request, 4 * 1024);
        if (!parsed.ok) return parsed.response;
        const url = String(parsed.body.url ?? "").trim();
        if (url && !/^https:\/\//i.test(url)) {
          return err("bad_url", "Photo url must be an https link.", 400);
        }

        try {
          await setPersonAvatar(who.email, url ? url.slice(0, 600) : null);
          return ok({ avatar_url: url || null });
        } catch (e) {
          if ((e as Error)?.message === "avatar_not_ready") {
            return err("avatar_not_ready", "Photo storage is still being set up. Try again shortly.", 503);
          }
          return err("room_unavailable", "The photo could not be saved.", 500);
        }
      },
    },
  },
});
