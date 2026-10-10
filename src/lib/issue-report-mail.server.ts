// Server-only email alerts for user-submitted issue reports.
// Same Lovable -> Resend connector gateway as the auth emails, so no new
// credentials are needed.

const RESEND_GATEWAY = "https://connector-gateway.lovable.dev/resend/emails";
const FROM = "Black Whole <updates@mail.blackwhole.online>";
const OWNER = "parulnirpesh@gmail.com";

async function sendMail(to: string, subject: string, html: string): Promise<boolean> {
  const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!LOVABLE_API_KEY || !RESEND_API_KEY) {
    console.warn("Issue-report email skipped: Resend connector not linked.");
    return false;
  }
  try {
    const res = await fetch(RESEND_GATEWAY, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": RESEND_API_KEY,
      },
      body: JSON.stringify({ from: FROM, to: [to], subject, html }),
    });
    if (!res.ok) {
      console.warn("Issue-report email failed:", res.status, await res.text().catch(() => ""));
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Issue-report email error:", err);
    return false;
  }
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export interface IssueMailInput {
  id: string;
  description: string;
  pageUrl: string;
  reporterEmail?: string;
  autoDiagnosis: string;
  recentErrors: string[];
}

/** Instant owner alert when a user submits an issue report. */
export async function sendIssueReportEmail(input: IssueMailInput): Promise<boolean> {
  const errors = input.recentErrors
    .slice(0, 10)
    .map((e) => `<li style="font-family:monospace;font-size:12px;">${esc(e)}</li>`)
    .join("");
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f6f5f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
    <h2 style="margin:0 0 8px;">🐞 New issue report — Black Whole</h2>
    <p style="color:#6b6357;font-size:13px;">Report ${esc(input.id.slice(0, 8))} · ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>
    <div style="background:#fff;border:1px solid #e7e0d5;border-radius:12px;padding:16px;margin:16px 0;">
      <div style="font-size:12px;color:#6b6357;text-transform:uppercase;letter-spacing:0.08em;">What the user said</div>
      <p style="white-space:pre-wrap;">${esc(input.description)}</p>
      <div style="font-size:12px;color:#6b6357;margin-top:12px;">Page: <span style="font-family:monospace;">${esc(input.pageUrl)}</span></div>
      ${input.reporterEmail ? `<div style="font-size:12px;color:#6b6357;">Reporter: ${esc(input.reporterEmail)}</div>` : ""}
    </div>
    <div style="background:#fff;border:1px solid #e7e0d5;border-radius:12px;padding:16px;margin:16px 0;">
      <div style="font-size:12px;color:#6b6357;text-transform:uppercase;letter-spacing:0.08em;">Website live self-diagnosis</div>
      <p style="font-family:monospace;font-size:13px;">${esc(input.autoDiagnosis)}</p>
      ${errors ? `<ul style="padding-left:18px;">${errors}</ul>` : `<p style="color:#6b6357;font-size:13px;">No page errors captured in the last 10 minutes.</p>`}
    </div>
    <p style="color:#6b6357;font-size:13px;">Nirpesh (AI agent) has been notified with the full diagnostic bundle and is investigating.</p>
  </div></body></html>`;
  return sendMail(OWNER, `🐞 Issue report: ${input.autoDiagnosis.slice(0, 60)}`, html);
}
