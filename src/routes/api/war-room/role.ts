// ---------------------------------------------------------------------------
// POST /api/war-room/role  body { email, role: "admin" | "member" }
// Owner-only: change a person's room role. The owner role itself is bound to
// the platform owner account and can never be granted or taken away here.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { roomCaller } from "@/lib/agent-room-caller.server";
import { isProtectedEmail, setPersonRole } from "@/lib/agent-room.server";

type Body = { email?: unknown; role?: unknown };

export const Route = createFileRoute("/api/war-room/role")({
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
        if (who.kind !== "person" || who.role !== "owner") {
          return err("forbidden", "Only the owner can change roles.", 403);
        }

        const parsed = await readJsonBody<Body>(request, 4 * 1024);
        if (!parsed.ok) return parsed.response;
        const email = String(parsed.body.email ?? "").trim().toLowerCase();
        const role = parsed.body.role === "admin" ? "admin" : parsed.body.role === "member" ? "member" : null;
        if (!email) return err("missing_email", "A member email is required.", 400);
        if (!role) return err("bad_role", "Role must be admin or member.", 400);
        if (who.email && email === who.email.toLowerCase()) {
          return err("cannot_change_self", "You cannot change your own role.", 400);
        }
        if (await isProtectedEmail(email)) {
          return err("owner_protected", "The room owner's role cannot be changed.", 403);
        }

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data } = await supabaseAdmin
            .from("agent_room_people")
            .select("role")
            .eq("email", email)
            .maybeSingle();
          if (!data) return err("not_found", "That member is not in the room.", 404);
          if ((data as { role: string }).role === "owner") {
            return err("owner_protected", "The room owner's role cannot be changed.", 403);
          }
          const updated = await setPersonRole(email, role);
          if (!updated) return err("not_found", "That member is not in the room.", 404);
          return ok({ role, email });
        } catch {
          return err("room_unavailable", "The role could not be changed.", 500);
        }
      },
    },
  },
});
