import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PageShell, Section, P } from "@/components/site/PageShell";
import { submitIssueReport } from "@/lib/issue-reports.functions";
import { supabase } from "@/integrations/supabase/client";
import {
  runLiveSelfCheck,
  type LiveDiagnosis,
} from "@/lib/issue-diagnostics";

const searchSchema = z.object({
  from: z.string().optional(),
  msg: z.string().optional(),
  url: z.string().optional(),
});

export const Route = createFileRoute("/issue")({
  validateSearch: (s: Record<string, unknown>) => searchSchema.parse(s),
  head: () => ({
    meta: [
      { title: "Report an issue — Black Whole" },
      {
        name: "description",
        content:
          "Found a bug on Black Whole? Report it here. The site runs a live self-diagnosis first, then sends your report with the analysis to the team.",
      },
      { property: "og:title", content: "Report an issue — Black Whole" },
      { property: "og:url", content: "https://blackwhole.online/issue" },
      { property: "og:type", content: "website" },
      // Signed-in-only report form with no content worth indexing.
      // Keep it out of the index.
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/issue" }],
  }),
  component: ReportIssuePage,
});

function ReportIssuePage() {
  const { from, msg, url } = Route.useSearch();
  const navigate = useNavigate();
  const doSubmit = useServerFn(submitIssueReport);

  const [description, setDescription] = useState(
    from === "error" && msg ? `I saw the "Something went wrong" screen.\n\nError shown: ${msg}\n\nWhat I was doing: ` : "",
  );
  const [pageUrl, setPageUrl] = useState(url || "");
  const [diag, setDiag] = useState<LiveDiagnosis | null>(null);
  const [sending, setSending] = useState(false);
  const [doneId, setDoneId] = useState<string | null>(null);
  const [aiVerdict, setAiVerdict] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Sign-in is required to report an issue.
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      if (!data.session) {
        navigate({ to: "/auth", search: { redirect: "/issue" } });
        return;
      }
      setCheckingAuth(false);
    });
    return () => { alive = false; };
  }, [navigate]);

  // The website analyses itself live, before the user submits anything.
  useEffect(() => {
    let alive = true;
    if (!pageUrl) {
      try {
        setPageUrl(window.location.href.replace(/\/issue.*$/, "") || window.location.origin);
      } catch {
        /* ignore */
      }
    }
    runLiveSelfCheck()
      .then((d) => alive && setDiag(d))
      .catch(() => alive && setDiag(null));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const brief = description.trim();
    if (brief.length < 10) {
      setError("Please describe the issue in a little more detail (at least 10 characters).");
      return;
    }
    setSending(true);
    try {
      const d = diag ?? (await runLiveSelfCheck());
      const res = await doSubmit({
        data: {
          description: brief.slice(0, 2000),
          pageUrl: (pageUrl || d.pageUrl).slice(0, 500),
          diagnostics: {
            summary: d.summary,
            pageUrl: d.pageUrl,
            userAgent: d.userAgent,
            viewport: d.viewport,
            online: d.online,
            apiHealth: d.apiHealth,
            recentErrors: d.recentErrors.slice(0, 20),
            failedRequests: d.failedRequests.slice(0, 20),
          },
        },
      });
      setDoneId(res.id);
      setAiVerdict(res.aiVerdict ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the report. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (doneId) {
    return (
      <PageShell eyebrow="Issue reported" title="Thanks — we've got it." intro="Your report and the site's live diagnosis were reviewed by our AI.">
        <Section title="What happens next">
          <p style={{ color: P.muted, lineHeight: 1.7 }}>
            Reference <strong style={{ color: P.text }}>{doneId.slice(0, 8)}</strong>. The site's
            self-diagnosis was attached automatically.
            {aiVerdict === "verified" ? (
              <> Our AI confirmed this as a real issue — the team has been notified and you'll get a confirmation email shortly.</>
            ) : (
              <> Our AI couldn't confirm this as a website issue, so it was logged but the team wasn't notified. If you believe this is a mistake, please add more detail and submit again.</>
            )}
          </p>
          <button
            onClick={() => navigate({ to: "/" })}
            style={{
              marginTop: 16, padding: "0.75rem 1.75rem", borderRadius: 10, border: "none",
              background: P.orange, color: "#fff", fontWeight: 700, cursor: "pointer",
            }}
          >
            Back to home
          </button>
        </Section>
      </PageShell>
    );
  }

  if (checkingAuth) {
    return (
      <PageShell eyebrow="Report an issue" title="Checking sign-in…" intro="">
        <p style={{ color: P.muted }}>Please wait…</p>
      </PageShell>
    );
  }

  return (
    <PageShell
      eyebrow="Report an issue"
      title="Something broken? Tell us."
      intro="Describe what happened below. This page runs a live self-diagnosis first, then our AI reviews your report — if it's confirmed as a real issue, the team is notified instantly and you'll get a confirmation email. Sign-in is required · max 3 reports per hour."
    >
      <Section title="Live self-diagnosis">
        {!diag ? (
          <p style={{ color: P.muted }}>Running the site's self-check…</p>
        ) : (
          <div
            style={{
              background: P.card, border: `1px solid ${P.border}`, borderRadius: 12,
              padding: "1rem 1.25rem", fontSize: "0.9rem", color: P.muted, lineHeight: 1.7,
            }}
          >
            <div style={{ color: P.text, fontWeight: 600, marginBottom: 4 }}>{diag.summary}</div>
            {diag.recentErrors.length > 0 && (
              <details style={{ marginTop: 8 }}>
                <summary style={{ cursor: "pointer" }}>
                  {diag.recentErrors.length} recent page error(s) — details
                </summary>
                <ul style={{ marginTop: 8, paddingLeft: 18 }}>
                  {diag.recentErrors.slice(0, 8).map((e, i) => (
                    <li key={i} style={{ fontFamily: "monospace", fontSize: "0.78rem" }}>
                      [{e.kind}] {e.message}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div style={{ marginTop: 8, fontSize: "0.8rem" }}>
              Page: <span style={{ fontFamily: "monospace" }}>{diag.pageUrl}</span>
            </div>
          </div>
        )}
      </Section>

      <Section title="Your report">
        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 640 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.9rem", fontWeight: 600 }}>
            What happened?
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              placeholder="e.g. The homepage shows 'Something went wrong' every time I open it…"
              style={{
                padding: "0.75rem", borderRadius: 10, border: `1px solid ${P.border}`,
                background: P.card, color: P.text, fontSize: "0.95rem", fontWeight: 400, resize: "vertical",
              }}
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.9rem", fontWeight: 600 }}>
            Page where it happened
            <input
              value={pageUrl}
              onChange={(e) => setPageUrl(e.target.value)}
              style={{
                padding: "0.75rem", borderRadius: 10, border: `1px solid ${P.border}`,
                background: P.card, color: P.text, fontSize: "0.95rem", fontWeight: 400,
              }}
            />
          </label>
          {error && <p style={{ color: "#c2410c", fontSize: "0.9rem" }}>{error}</p>}
          <button
            type="submit"
            disabled={sending}
            style={{
              padding: "0.85rem 2rem", borderRadius: 10, border: "none",
              background: sending ? P.muted : P.orange, color: "#fff",
              fontWeight: 700, cursor: sending ? "wait" : "pointer", alignSelf: "flex-start",
            }}
          >
            {sending ? "Sending with diagnosis…" : "Send report with live diagnosis"}
          </button>
        </form>
      </Section>
    </PageShell>
  );
}
