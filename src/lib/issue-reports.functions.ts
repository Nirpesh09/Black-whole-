// Server function: receive a user-submitted issue report.
//
// Flow: the report page first runs the website's live self-diagnosis in the
// browser (page errors, failed requests, API health) and sends it along.
// Here we validate, rate-limit, store the report in Supabase, and instantly
// email the owner. The 24/7 monitor picks up new reports and hands them to
// the AI agent for root-cause investigation and fixing.

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { checkRateLimit } from "./rate-limit";

const DiagEventSchema = z.object({
  t: z.number(),
  kind: z.string(),
  message: z.string(),
});

const DiagnosticsSchema = z.object({
  summary: z.string().max(1000),
  pageUrl: z.string().max(500),
  userAgent: z.string().max(300),
  viewport: z.string().max(30),
  online: z.boolean(),
  apiHealth: z.object({ ok: z.boolean(), ms: z.number() }).nullable(),
  recentErrors: z.array(DiagEventSchema).max(25),
  failedRequests: z.array(DiagEventSchema).max(25),
});

const ReportSchema = z.object({
  description: z.string().min(10).max(2000),
  pageUrl: z.string().max(500),
  email: z.string().email().max(200).optional(),
  diagnostics: DiagnosticsSchema,
});

export const submitIssueReport = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => ReportSchema.parse(data))
  .handler(async ({ data }) => {
    // Rate-limit: max 5 reports per 10 minutes per IP (spam protection).
    try {
      const req = getRequest();
      const verdict = checkRateLimit(req as Request, {
        limit: 5,
        windowMs: 10 * 60_000,
        scope: "report-issue",
      });
      if (!verdict.ok) throw new Error("Too many reports — please wait a few minutes and try again.");
    } catch (e) {
      if (e instanceof Error && e.message.startsWith("Too many")) throw e;
      // If rate-limit plumbing fails, continue (fail-open for bug reports).
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const pageUrl =
      data.pageUrl.startsWith("http") || data.pageUrl.startsWith("/")
        ? data.pageUrl
        : `https://blackwhole.online${data.pageUrl.startsWith("/") ? "" : "/"}${data.pageUrl}`;

    const { data: row, error } = await supabaseAdmin
      .from("issue_reports")
      .insert({
        description: data.description,
        page_url: pageUrl,
        reporter_email: data.email ?? null,
        diagnostics: data.diagnostics,
        auto_diagnosis: data.diagnostics.summary,
        status: "new",
      })
      .select("id")
      .single();

    if (error || !row) throw new Error("Could not save the report. Please try again.");

    // Instant owner email with the live diagnosis. If it fails, the 24/7
    // monitor will email as a backup when it picks up the new report.
    let emailSent = false;
    try {
      const { sendIssueReportEmail } = await import("./issue-report-mail.server");
      emailSent = await sendIssueReportEmail({
        id: row.id,
        description: data.description,
        pageUrl,
        reporterEmail: data.email,
        autoDiagnosis: data.diagnostics.summary,
        recentErrors: [
          ...data.diagnostics.recentErrors.map((e) => `[${e.kind}] ${e.message}`),
          ...data.diagnostics.failedRequests.map((e) => `[${e.kind}] ${e.message}`),
        ],
      });
    } catch {
      emailSent = false;
    }

    if (!emailSent) {
      await supabaseAdmin.from("issue_reports").update({ notify_email_sent: false }).eq("id", row.id);
    } else {
      await supabaseAdmin.from("issue_reports").update({ notify_email_sent: true }).eq("id", row.id);
    }

    return { ok: true as const, id: row.id as string, emailSent };
  });
