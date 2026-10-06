import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { assertAdmin } from "./admin.server";
import {
  announcementInputSchema,
  collectRecipients,
  sendPreview,
  sendToAudience,
} from "./update-email.server";

export type UpdateEmailResult =
  | { test: true; sentTo: string; sent: number; errors: string[] }
  | {
      test: false;
      total: number;
      sent: Record<"user" | "staff" | "admin", number>;
      failed: Record<"user" | "staff" | "admin", number>;
      errors: string[];
    };

export const sendUpdateEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: Parameters<typeof announcementInputSchema.parse>[0]) =>
    z
      .object({
        ...announcementInputSchema.shape,
        test: z.boolean().default(false),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<UpdateEmailResult> => {
    await assertAdmin(context.supabase, context.userId, "admin");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const content = {
      title: data.title,
      version: data.version,
      userSummary: data.userSummary,
      staffNotes: data.staffNotes ?? null,
      adminNotes: data.adminNotes ?? null,
      bannerUrls: data.bannerUrls,
      audience: data.audience,
    };

    if (data.test) {
      const { data: me } = await supabaseAdmin.auth.admin.getUserById(context.userId);
      const myEmail = me?.user?.email;
      if (!myEmail) throw new Error("Your account has no email to preview to.");
      const r = await sendPreview(content, myEmail, data.audience);
      if (r.sent === 0)
        throw new Error(r.errors[0] ?? "Email connector not linked — link Resend in Lovable first.");
      return { test: true, sentTo: myEmail, ...r };
    }

    const r = await sendToAudience(content, data.audience);
    if (r.sent.user + r.sent.staff + r.sent.admin === 0)
      throw new Error(r.errors[0] ?? "Email connector not linked — link Resend in Lovable first.");

    const { supabaseAdmin: admin2 } = await import("@/integrations/supabase/client.server");
    await admin2.from("admin_audit_log").insert({
      admin_id: context.userId,
      action: "update_email",
      target_user_id: null,
      details: {
        title: data.title,
        version: data.version,
        audience: data.audience,
        recipients: r.sent,
        failures: r.failed,
        banners: data.bannerUrls.length,
      } as never,
    });

    return { test: false, ...r };
  });

/** Recipient counts per tier, so the admin composer can show who will get what. */
export const updateEmailAudienceCounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ user: number; staff: number; admin: number; total: number }> => {
    await assertAdmin(context.supabase, context.userId, "admin");
    const { tiers, total } = await collectRecipients();
    return {
      user: tiers.user.length,
      staff: tiers.staff.length,
      admin: tiers.admin.length,
      total,
    };
  });
