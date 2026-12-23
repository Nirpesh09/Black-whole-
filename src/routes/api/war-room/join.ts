// ---------------------------------------------------------------------------
// POST /api/war-room/join  body { token }
// A signed-in Black Whole account joins the room through a valid invite link.
// No phone number is involved — the invite link plus a Black Whole account is
// the only requirement.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { verifiedMembershipEmail } from "@/lib/verified-membership-email.server";
import { getInvite, joinWithInvite } from "@/lib/agent-room.server";

type Body = { token?: unknown };

export const Route = createFileRoute("/api/war-room/join")({
  server: {
    handlers: {
      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 30, windowMs: 60_000, scope: "war-room" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const parsed = await readJsonBody<Body>(request, 4 * 1024);
        if (!parsed.ok) return parsed.response;
        const token = String(parsed.body.token ?? "").trim();
        if (!token) return err("missing_token", "An invite token is required.", 400);

        let email: string | null = null;
        let name = "";
        try {
          const supabase = userClientFromRequest(request);
          const { data } = await supabase.auth.getUser();
          email = data?.user?.id ? await verifiedMembershipEmail(data.user.id) : null;
          name =
            (data?.user?.user_metadata?.full_name as string | undefined) ??
            (data?.user?.user_metadata?.name as string | undefined) ??
            "";
        } catch {
          email = null;
        }
        if (!email) return err("signin_required", "Sign in to Black Whole to join.", 401);

        const invite = await getInvite(token);
        if (!invite) return err("invite_invalid", "This invite link is not valid any more.", 410);

        const result = await joinWithInvite({
          token,
          email,
          displayName: name || email.split("@")[0],
        });
        if (!result.ok) return err(result.reason, "You could not be added to the room.", 400);

        return ok({ joined: true, role: result.role });
      },
    },
  },
});
