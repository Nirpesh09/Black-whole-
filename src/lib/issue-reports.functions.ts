// Server function: receive a user-submitted issue report.
//
// Full flow:
// 1. User must be signed in (requireSupabaseAuth).
// 2. Per-user rate limit: max 3 reports per hour (time limit per user).
// 3. Report stored in Supabase with ai_verdict='pending'.
// 4. AI checks the submission: is it a REAL issue or spam/nonsense?
// 5. If verified: owner gets an instant Resend email AND the reporter gets
//    a "your report is real, thanks" confirmation email.
// 6. If rejected: stored with ai_verdict='rejected', no emails.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";

type IssueReportInsert = Database["public"]["Tables"]["issue_reports"]["Insert"];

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
  diagnostics: DiagnosticsSchema,
});

// Max 3 reports per user per hour.
const MAX_PER_HOUR = 3;

async function aiVerifyReport(input: {
  description: string;
  pageUrl: string;
  diagnosis: string;
  recentErrors: string[];
}): Promise<{ verdict: "verified" | "rejected"; reason: string }> {
  const { callGeminiDirect } = await import("./ai-gateway.server");
  const prompt = `You are a triage assistant for Black Whole (blackwhole.online), an AI website builder.
A signed-in user submitted a bug report. Decide if it describes a REAL, actionable website issue.

Report:
- Description: ${JSON.stringify(input.description)}
- Page: ${JSON.stringify(input.pageUrl)}
- Site self-diagnosis: ${JSON.stringify(input.diagnosis)}
- Recent browser errors: ${JSON.stringify(input.recentErrors.slice(0, 8))}

Rules:
- "verified" = describes a specific problem with the website (bug, error, broken feature, confusing behavior). Even short descriptions count if they point at something real.
- "rejected" = spam, gibberish, meaningless text, pure test messages ("test", "hello", "asdf"), or requests unrelated to the website.
- When in doubt, choose "verified" — better to forward a weak report than drop a real one.

Respond with JSON only: {"verdict": "verified" | "rejected", "reason": "one short sentence"}`;

  const raw = await callGeminiDirect({ prompt, jsonMode: true });
  try {
    const parsed = JSON.parse(raw);
    const verdict = parsed.verdict === "rejected" ? "rejected" : "verified";
    const reason =
      typeof parsed.reason === "string" ? parsed.reason.slice(0, 300) : "";
    return { verdict, reason };
  } catch {
    // If the AI response is unparseable, fail open — don't lose a real report.
    return { verdict: "verified", reason: "AI check inconclusive — passed through." };
  }
}

export const submitIssueReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => ReportSchema.parse(data))
  .handler(async ({ data, context }) => {
    const userId = (context as { userId?: string }).userId;
    const claims = (context as { claims?: Record<string, unknown> }).claims;
    if (!userId) throw new Error("Please sign in to report an issue.");
    const userEmail =
      typeof claims?.email === "string" ? (claims.email as string) : null;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Detect whether the AI-verdict migration (user_id, ai_verdict columns)
    // has been applied yet. If not, run in compatibility mode: auth still
    // required, AI check + emails still run, per-user limit is skipped until
    // the columns exist.
    let hasNewColumns = true;
    {
      const { error: probeErr } = await supabaseAdmin
        .from("issue_reports")
        .select("user_id", { head: true })
        .limit(0);
      if (probeErr && /user_id/i.test(probeErr.message || "")) {
        hasNewColumns = false;
        console.warn("[issue-reports] user_id column missing — running in compatibility mode until the migration applies.");
      }
    }

    // Per-user time limit: max 3 reports per hour (when the column exists).
    // Fail-open: a limit check must never block a genuine report.
    if (hasNewColumns) {
      try {
        const hourAgo = new Date(Date.now() - 60 * 60_000).toISOString();
        const { count, error: countErr } = await supabaseAdmin
          .from("issue_reports")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .gte("created_at", hourAgo);
        if (countErr) {
          console.warn("[issue-reports] rate-limit check failed, allowing submission:", countErr.message);
        } else if ((count ?? 0) >= MAX_PER_HOUR) {
          throw new Error(
            `You've reached the limit of ${MAX_PER_HOUR} reports per hour. Please wait a bit and try again.`
          );
        }
      } catch (e) {
        if (e instanceof Error && e.message.includes("reached the limit")) throw e;
        console.warn("[issue-reports] rate-limit check threw, allowing submission:", e);
      }
    }

    const pageUrl =
      data.pageUrl.startsWith("http") || data.pageUrl.startsWith("/")
        ? data.pageUrl
        : `https://blackwhole.online${data.pageUrl.startsWith("/") ? "" : "/"}${data.pageUrl}`;

    const insertPayload: IssueReportInsert = {
      description: data.description,
      page_url: pageUrl,
      reporter_email: userEmail,
      diagnostics: data.diagnostics,
      auto_diagnosis: data.diagnostics.summary,
      status: "new",
    };
    if (hasNewColumns) {
      insertPayload.user_id = userId;
      insertPayload.ai_verdict = "pending";
    }

    let row: { id: string } | null = null;
    try {
      const { data, error } = await supabaseAdmin
        .from("issue_reports")
        .insert(insertPayload)
        .select("id")
        .single();
      if (error) {
        console.warn("[issue-reports] insert failed, will email directly:", error.message);
      } else {
        row = data;
      }
    } catch (e) {
      console.warn("[issue-reports] insert threw, will email directly:", e);
    }
    // Fallback ID when the DB is unreachable — the report still goes out by email.
    const reportId = row?.id ?? `direct-${Date.now().toString(36)}`;

    // AI verification: real issue or spam?
    let verdict: "verified" | "rejected" = "verified";
    let reason = "";
    try {
      const ai = await aiVerifyReport({
        description: data.description,
        pageUrl,
        diagnosis: data.diagnostics.summary,
        recentErrors: [
          ...data.diagnostics.recentErrors.map((e) => `[${e.kind}] ${e.message}`),
          ...data.diagnostics.failedRequests.map((e) => `[${e.kind}] ${e.message}`),
        ],
      });
      verdict = ai.verdict;
      reason = ai.reason;
    } catch {
      // AI down: fail open so real reports aren't lost.
      verdict = "verified";
      reason = "AI check unavailable — passed through.";
    }

    if (hasNewColumns && row) {
      await supabaseAdmin
        .from("issue_reports")
        .update({ ai_verdict: verdict, ai_reason: reason })
        .eq("id", reportId);
    }

    let ownerEmailed = false;
    let userEmailed = false;

    if (verdict === "verified") {
      try {
        const {
          sendIssueReportEmail,
          sendReportConfirmedEmail,
        } = await import("./issue-report-mail.server");
        const recentErrors = [
          ...data.diagnostics.recentErrors.map((e) => `[${e.kind}] ${e.message}`),
          ...data.diagnostics.failedRequests.map((e) => `[${e.kind}] ${e.message}`),
        ];
        ownerEmailed = await sendIssueReportEmail({
          id: reportId,
          description: data.description,
          pageUrl,
          reporterEmail: userEmail ?? undefined,
          autoDiagnosis: data.diagnostics.summary,
          recentErrors,
          aiReason: reason,
        });
        if (userEmail) {
          userEmailed = await sendReportConfirmedEmail({
            to: userEmail,
            reportId,
            description: data.description,
          });
        }
      } catch {
        ownerEmailed = false;
        userEmailed = false;
      }
      if (row) {
        await supabaseAdmin
          .from("issue_reports")
          .update({ notify_email_sent: ownerEmailed })
          .eq("id", reportId);
      }
    }

    return {
      ok: true as const,
      id: reportId,
      aiVerdict: verdict,
      ownerEmailed,
      userEmailed,
    };
  });
