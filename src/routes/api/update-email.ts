// Automation hook for update-announcement emails.
//
// POST /api/update-email  with header `x-update-secret: <UPDATE_EMAIL_SECRET>`
//
// The secret lives in the Lovable environment (UPDATE_EMAIL_SECRET) and is
// compared in constant time. Only Nirpesh's Superagent automation calls this:
// the weekly digest agent composes the announcement and fires it here, so
// the email goes out without anyone opening the admin console.
//
// Body: { title, version, userSummary, staffNotes?, adminNotes?, bannerUrls?,
//         audience?: "users" | "admins" | "all", test?: boolean, previewTo?: string }
//
//   test:true  + previewTo → the tier variants for the audience, sent to previewTo only.
//   test:false               → the real send to the chosen audience.
import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod, readJsonBody } from "@/lib/api";
import {
  announcementInputSchema,
  sendPreview,
  sendToAudience,
} from "@/lib/update-email.server";

function secretOk(provided: string | undefined): boolean {
  const expected = process.env.UPDATE_EMAIL_SECRET ?? "";
  if (!expected || !provided || provided.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/update-email")({
  server: {
    handlers: {
      async GET() {
        return new Response(JSON.stringify({ error: "method_not_allowed", message: "Method GET is not allowed for this endpoint." }), {
          status: 405,
          headers: { "Content-Type": "application/json", Allow: "POST" },
        });
      },
      async POST({ request }: { request: Request }) {
      const methodError = assertMethod(request, "POST");
      if (methodError) return methodError;

      try {
      // A secret-holder could otherwise spam audience mailing lists at will.
      sweepRateLimitBuckets();
      const verdict = await checkRateLimitShared(request, { limit: 10, windowMs: 60_000, scope: "update-email" });
      if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

      const provided = request.headers.get("x-update-secret") ?? undefined;
      if (!secretOk(provided)) {
        return new Response(JSON.stringify({ error: "unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }

      const bodyResult = await readJsonBody<Record<string, unknown>>(request);
      if (!bodyResult.ok) return bodyResult.response;
      const body = bodyResult.body ?? {};

      const test = body.test === true;
      const previewTo = typeof body.previewTo === "string" && body.previewTo.includes("@") ? body.previewTo : null;

      const parsed = announcementInputSchema.safeParse({
        title: body.title,
        version: body.version,
        userSummary: body.userSummary,
        staffNotes: (body.staffNotes as string | null | undefined) ?? null,
        adminNotes: (body.adminNotes as string | null | undefined) ?? null,
        bannerUrls: Array.isArray(body.bannerUrls) ? body.bannerUrls : [],
        audience: body.audience ?? "all",
      });

      if (!parsed.success) {
        return new Response(JSON.stringify({ error: "invalid input", issues: parsed.error.issues }), {
          status: 422,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (test && previewTo) {
        // A preview only ever goes to the platform's own people (owner and
        // admins) or the support inbox, never to an address the caller picks.
        const { collectRecipients } = await import("@/lib/update-email.server");
        const { tiers } = await collectRecipients();
        const wanted = previewTo.trim().toLowerCase();
        const allowed =
          wanted === "support@blackwhole.online" ||
          tiers.admin.some((e) => e.toLowerCase() === wanted);
        if (!allowed) {
          return new Response(
            JSON.stringify({ error: "previewTo must be an owner or admin address" }),
            { status: 403, headers: { "Content-Type": "application/json" } },
          );
        }
        const r = await sendPreview(parsed.data, previewTo, parsed.data.audience);
        return new Response(JSON.stringify({ test: true, sentTo: previewTo, ...r }), {
          status: r.sent > 0 ? 200 : 502,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (test && !previewTo) {
        return new Response(
          JSON.stringify({ error: "test requires previewTo (an email address)" }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        );
      }

      const r = await sendToAudience(parsed.data, parsed.data.audience);
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      // Attribute the automation's audit entry to the platform owner it acts for.
      const { data: owner } = await supabaseAdmin
        .from("platform_owners")
        .select("user_id")
        .limit(1)
        .maybeSingle();
      await supabaseAdmin.from("admin_audit_log").insert({
        admin_id: owner?.user_id ?? "00000000-0000-0000-0000-000000000000",
        action: "update_email_automation",
        target_user_id: null,
        details: {
          title: parsed.data.title,
          version: parsed.data.version,
          audience: parsed.data.audience,
          recipients: r.sent,
          failures: r.failed,
          banners: parsed.data.bannerUrls.length,
        } as never,
      });
      const anySent = r.sent.user + r.sent.staff + r.sent.admin > 0;
      return new Response(JSON.stringify({ test: false, ...r }), {
        status: anySent ? 200 : 502,
        headers: { "Content-Type": "application/json" },
      });
      } catch (err) {
        console.error("[update-email] unhandled error:", err);
        return new Response(JSON.stringify({ error: "internal_error", message: "An unexpected error occurred." }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    },
    },
  },
});
