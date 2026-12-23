// Admin issue-report management: three-stage workflow (pending/confirmed/denied).
// AI triages first (ai_verdict); admin makes the final call (admin_status).
// Every status change emails the reporter; admin can also email directly.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { assertAdmin } from "./admin.server";

export type AdminIssueReport = {
  id: string;
  description: string;
  page_url: string;
  reporter_email: string | null;
  user_id: string | null;
  auto_diagnosis: string | null;
  ai_verdict: string;
  ai_reason: string;
  admin_status: string;
  admin_notes: string;
  admin_action_at: string | null;
  status: string;
  created_at: string;
  notify_email_sent: boolean;
};

async function requireAdmin(context: unknown) {
  const ctx = context as { userId?: string; supabase?: any };
  if (!ctx.userId || !ctx.supabase) throw new Error("Please sign in.");
  await assertAdmin(ctx.supabase, ctx.userId);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return { supabaseAdmin, adminId: ctx.userId };
}

/** List all issue reports for the admin panel, optionally filtered by stage. */
export const listIssueReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ stage: z.enum(["pending", "confirmed", "denied", "all"]).default("all") }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await requireAdmin(context);
    let q = supabaseAdmin
      .from("issue_reports")
      .select(
        "id, description, page_url, reporter_email, user_id, auto_diagnosis, ai_verdict, ai_reason, admin_status, admin_notes, admin_action_at, status, created_at, notify_email_sent",
      )
      .order("created_at", { ascending: false })
      .limit(200);
    if (data.stage !== "all") q = q.eq("admin_status", data.stage);
    const { data: rows, error } = await q;
    if (error) throw new Error("Could not load reports.");
    return { reports: (rows ?? []) as AdminIssueReport[] };
  });

/** Admin confirms or denies a report. Emails the reporter about the decision. */
export const setIssueAdminStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        reportId: z.string().uuid(),
        status: z.enum(["confirmed", "denied"]),
        notes: z.string().max(1000).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, adminId } = await requireAdmin(context);

    const { data: report, error: fetchErr } = await supabaseAdmin
      .from("issue_reports")
      .select("id, description, reporter_email, ai_reason")
      .eq("id", data.reportId)
      .single();
    if (fetchErr || !report) throw new Error("Report not found.");

    const { data: updated, error: updErr } = await supabaseAdmin
      .from("issue_reports")
      .update({
        admin_status: data.status,
        admin_notes: data.notes,
        admin_action_at: new Date().toISOString(),
        admin_action_by: adminId,
      })
      .eq("id", data.reportId)
      .eq("admin_status", "pending")
      .select("id")
      .maybeSingle();
    if (updErr || !updated) throw new Error("Could not update the report.");

    // Notify the reporter by email.
    let emailed = false;
    if (report.reporter_email) {
      try {
        const { sendIssueStatusEmail } = await import("./issue-report-mail.server");
        emailed = await sendIssueStatusEmail({
          to: report.reporter_email,
          reportId: report.id,
          description: report.description,
          status: data.status,
          notes: data.notes,
        });
      } catch {
        emailed = false;
      }
    }
    return { ok: true as const, emailed };
  });

/** One-click direct email from admin to the reporter, via Resend. */
export const emailIssueReporter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        reportId: z.string().uuid(),
        subject: z.string().min(1).max(200),
        message: z.string().min(1).max(5000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await requireAdmin(context);

    const { data: report, error } = await supabaseAdmin
      .from("issue_reports")
      .select("id, reporter_email, description")
      .eq("id", data.reportId)
      .single();
    if (error || !report) throw new Error("Report not found.");
    if (!report.reporter_email) throw new Error("This report has no reporter email address.");

    const { sendAdminDirectEmail } = await import("./issue-report-mail.server");
    const sent = await sendAdminDirectEmail({
      to: report.reporter_email,
      reportId: report.id,
      subject: data.subject,
      message: data.message,
    });
    if (!sent) throw new Error("Email could not be sent. Check the Resend setup.");
    return { ok: true as const };
  });

/** Counts per stage for the admin dashboard badges. */
export const issueStageCounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await requireAdmin(context);
    const { data, error } = await supabaseAdmin
      .from("issue_reports")
      .select("admin_status");
    if (error) throw new Error("Could not load counts.");
    const counts = { pending: 0, confirmed: 0, denied: 0 };
    for (const r of data ?? []) {
      const s = (r as { admin_status: string }).admin_status;
      if (s === "pending") counts.pending++;
      else if (s === "confirmed") counts.confirmed++;
      else if (s === "denied") counts.denied++;
    }
    return counts;
  });
