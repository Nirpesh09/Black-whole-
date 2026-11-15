// GET /api/admin-device-approve?token=<signed token>
//
// One click, one browser. The signed link in the admin-browser-alert email
// approves exactly the device row it was minted for, then sends the person to
// the console. Previously the email pointed at /secure-admin-access, which is
// the owner's console page: a newly added super admin opening it approved
// nothing, so their browser stayed "waiting" forever.
//
// Safety: the token is an HMAC over the device id and an expiry (7 days) using
// the server-derived secret, so it cannot be guessed, reused for another
// device, or minted off-platform. It grants the same thing the owner's Approve
// button grants and nothing more.

import { createFileRoute } from "@tanstack/react-router";
import { verifyApprovalToken } from "@/lib/admin-device.server";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";

const CONSOLE = "https://blackwhole.online/secure-admin-access";

const redirect = (query: string) =>
  new Response(null, { status: 302, headers: { Location: `${CONSOLE}?${query}` } });

export const Route = createFileRoute("/api/admin-device-approve")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        // Shared rate limit (audit 6.1): this route had none, so the
        // signed approval token could be probed without limit. 10/min
        // per IP is generous for a one-click email link and stops
        // token-guessing floods.
        const verdict = await checkRateLimitShared(request, {
          scope: "admin-device-approve",
          limit: 10,
          windowMs: 60_000,
        });
        if (!verdict.ok) {
          return new Response("Too many attempts. Try again in a minute.", {
            status: 429,
            headers: { "Retry-After": "60", "Content-Type": "text/plain" },
          });
        }
        const token = new URL(request.url).searchParams.get("token") ?? "";
        const verified = await verifyApprovalToken(token);
        if (!verified) return redirect("device=invalid");

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: device } = await supabaseAdmin
            .from("admin_known_devices")
            .select("id, user_id, approved, label")
            .eq("id", verified.deviceId)
            .maybeSingle();
          if (!device) return redirect("device=missing");

          if (!device.approved) {
            await supabaseAdmin
              .from("admin_known_devices")
              .update({
                approved: true,
                // The approval came from the owner's emailed link, so the
                // device's own account is credited as the approved party.
                approved_by: device.user_id,
                approved_at: new Date().toISOString(),
                last_seen: new Date().toISOString(),
              })
              .eq("id", verified.deviceId);
          }
          console.log(
            `[admin-device-approve] approved ${verified.deviceId} (${device.label ?? "unknown browser"})`,
          );
          return redirect("device=approved");
        } catch (e) {
          console.error("[admin-device-approve] failed", e);
          return redirect("device=error");
        }
      },
    },
  },
});
