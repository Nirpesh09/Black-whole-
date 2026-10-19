// Server-only alert mailer for the 24/7 site watcher and real-user error reports.
// Same Lovable -> Resend connector gateway as the other site emails.
//
// IMPORTANT: Resend only sends from verified domains. The verified domain is
// error.blackwhole.online, so the sender uses that subdomain.

const RESEND_GATEWAY = "https://connector-gateway.lovable.dev/resend/emails";
const FROM_ALERTS = "black whole <alerts@error.blackwhole.online>";
const OWNER = "parulnirpesh@gmail.com";

/** Minimum gap before the SAME problem set is emailed again. */
export const REALERT_AFTER_MS = 6 * 60 * 60 * 1000;

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function sendOwnerAlert(subject: string, html: string): Promise<boolean> {
  const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!LOVABLE_API_KEY || !RESEND_API_KEY) {
    console.warn("Site alert email skipped: Resend connector not linked.");
    return false;
  }
  try {
    const res = await fetch(RESEND_GATEWAY, {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": RESEND_API_KEY,
      },
      body: JSON.stringify({ from: FROM_ALERTS, to: [OWNER], subject, html }),
    });
    if (!res.ok) {
      console.warn("Site alert email failed:", res.status, await res.text().catch(() => ""));
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Site alert email error:", err);
    return false;
  }
}

export interface UserErrorMail {
  fingerprint: string;
  count: number;
  message: string;
  kind: string;
  pageUrl: string;
  userAgent: string;
  viewport: string;
  stack?: string;
  userEmail?: string | null;
  recent: string[];
}

/** One email per distinct user-facing error, with everything needed to fix it. */
export async function sendUserErrorEmail(e: UserErrorMail): Promise<boolean> {
  const recent = e.recent
    .slice(0, 8)
    .map((r) => `<li style="font-family:monospace;font-size:12px;">${esc(r)}</li>`)
    .join("");
  const html = `<!doctype html><html><body style="margin:0;background:#f6f5f2;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="max-width:620px;margin:0 auto;padding:28px 20px;">
    <h2 style="margin:0 0 6px;">⚠️ A visitor hit an error on black whole</h2>
    <p style="color:#6b6357;font-size:13px;margin:0 0 16px;">${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST · seen ${e.count} time(s) · type: ${esc(e.kind)}</p>
    <div style="background:#fff;border:1px solid #e7e0d5;border-radius:12px;padding:16px;margin:12px 0;">
      <div style="font-size:11px;color:#6b6357;text-transform:uppercase;letter-spacing:.08em;">Error</div>
      <p style="font-family:monospace;font-size:13px;white-space:pre-wrap;margin:6px 0;">${esc(e.message)}</p>
      ${e.stack ? `<pre style="font-size:11px;color:#6b6357;white-space:pre-wrap;margin:8px 0 0;">${esc(e.stack.slice(0, 1500))}</pre>` : ""}
    </div>
    <div style="background:#fff;border:1px solid #e7e0d5;border-radius:12px;padding:16px;margin:12px 0;font-size:13px;line-height:1.7;">
      <div><b>Page:</b> <span style="font-family:monospace;">${esc(e.pageUrl)}</span></div>
      <div><b>Browser:</b> ${esc(e.userAgent)}</div>
      <div><b>Screen:</b> ${esc(e.viewport)}</div>
      ${e.userEmail ? `<div><b>Signed-in user:</b> ${esc(e.userEmail)}</div>` : "<div><b>Signed-in user:</b> not signed in</div>"}
    </div>
    ${recent ? `<div style="background:#fff;border:1px solid #e7e0d5;border-radius:12px;padding:16px;margin:12px 0;"><div style="font-size:11px;color:#6b6357;text-transform:uppercase;letter-spacing:.08em;">What else happened just before</div><ul style="padding-left:18px;margin:8px 0 0;">${recent}</ul></div>` : ""}
    <p style="color:#6b6357;font-size:12px;">Forward this email to your assistant to get it fixed. The same error will not be emailed again for 6 hours (the count above keeps growing in the log).</p>
  </div></body></html>`;
  return sendOwnerAlert(`⚠️ User error: ${e.message.slice(0, 70)}`, html);
}
