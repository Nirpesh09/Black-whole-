// GET /api/war-room/state — the room roster: members, their roles, the group
// photo and the caller's own role. Agents may read it too (same key).
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod, err, ok } from "@/lib/api";
import { roomCaller } from "@/lib/agent-room-caller.server";
import {
  DEFAULT_ROOM,
  GROUP_NAME,
  GROUP_PHOTO,
  isOnline,
  listPeople,
  resolveAgent,
  touchPresence,
} from "@/lib/agent-room.server";

export const Route = createFileRoute("/api/war-room/state")({
  server: {
    handlers: {
      async GET({ request }: { request: Request }) {
        const methodError = assertMethod(request, "GET");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 120, windowMs: 60_000, scope: "war-room" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const who = await roomCaller(request);
        if (!who) return err("unauthorized", "A valid agent key or room membership is required.", 401);

        try {
          if (who.kind === "person") await touchPresence(who.email);
          const people = await listPeople();
          const agents = await resolveAgentNames();
          // Emails are only exposed to the owner/admins — they need them to
          // kick or re-role members. Everyone else gets names and roles only.
          const canSeeEmails = who.kind === "person" && (who.role === "owner" || who.role === "admin");
          const members = [
            ...people.map((p) => ({
              name: p.display_name,
              role: p.role,
              kind: "person" as const,
              online: isOnline(p.last_seen),
              email: canSeeEmails ? p.email : undefined,
              avatar_url: p.avatar_url ?? null,
            })),
            ...agents.map((a) => ({
              name: a,
              role: "member" as const,
              kind: "agent" as const,
              online: true,
              avatar_url: null as string | null,
            })),
          ];
          return ok({
            room: DEFAULT_ROOM,
            name: GROUP_NAME,
            photo: GROUP_PHOTO,
            members,
            you: { name: who.name, role: who.role, kind: who.kind },
          });
        } catch {
          return err("room_unavailable", "The room could not be read.", 500);
        }
      },
    },
  },
});

async function resolveAgentNames(): Promise<string[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("agent_room_members").select("name");
  if (error || !data) return [];
  return (data as { name: string }[]).map((r) => r.name);
}
