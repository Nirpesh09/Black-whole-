// Ban / IP-ban / restore notification emails (owner ask 2026-12-24):
// when an admin bans an account and/or IP, the user gets an email with the
// admin's reason, a full explanation of what the ban covers, and the appeal
// path — write to support with their explanation if it is a mistake, and
// support can restore the account. Unban sends a restore email.
//
// Ban restricts access; the account data is retained. Notices describe only
// the restriction actually changed, never an unverified sign-in guarantee.
//
// Sending reuses the verified Resend sender (mail.blackwhole.online; the
// root domain has no DKIM and Resend rejects it — see auth-emails.server.ts).
// Reply-to is the support mailbox so an appeal reply lands with support.
// A failed send NEVER fails the ban itself, but it is returned to the
// caller and audited — no silent failures.
export const SUPPORT_EMAIL = process.env.BW_SUPPORT_EMAIL?.trim() || "support@blackwhole.online";

const RESEND_GATEWAY = "https://connector-gateway.lovable.dev/resend/emails";
const FROM = "Black Whole <noreply@mail.blackwhole.online>";

export type BanEmailKind =
  "account" | "ip" | "account_ip" | "account_restriction_lifted" | "ip_restriction_lifted";
export type BanEmailResult = { sent: boolean; error?: string };

/** Admin-typed reasons go out as short plain text: no links/markup/control chars. */
export function safeBanReason(reason: string): string {
  return Array.from(reason, (char) =>
    char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 ? " " : char,
  )
    .join("")
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "[link removed]")
    .replace(
      /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|app|online|co|xyz|ru|info|me|ly)\b\S*/gi,
      "[link removed]",
    )
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 500);
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function expiryLine(expiresAt: string | null): string {
  return expiresAt
    ? `This restriction ends on ${new Date(expiresAt).toUTCString()}.`
    : "This restriction is permanent unless our support team reviews and lifts it.";
}

export function composeBanEmail(opts: {
  kind: BanEmailKind;
  reason?: string | null;
  expiresAt?: string | null;
  accountEmail?: string | null;
}): { subject: string; html: string; text: string } {
  const reason = safeBanReason(opts.reason || "Violation of the Black Whole terms of service");
  const expiresAt = opts.expiresAt ?? null;
  const support = SUPPORT_EMAIL;

  if (opts.kind === "account_restriction_lifted" || opts.kind === "ip_restriction_lifted") {
    const account = opts.kind === "account_restriction_lifted";
    const title = account ? "Account restriction lifted" : "Network restriction lifted";
    const lines = [
      account
        ? "An account restriction on your Black Whole account has been lifted. This action did not delete your account data."
        : "A network restriction associated with your Black Whole account has been lifted.",
      "Separate account or network restrictions may still apply. This notice does not guarantee sign-in or that a previously published site is live.",
      `If you cannot access Black Whole, write to ${support} from your account email so our team can review the remaining restriction.`,
    ];
    return { subject: `Black Whole: ${title}`, text: lines.join("\n\n"), html: wrap(title, lines) };
  }

  const accountPart =
    opts.kind === "account" || opts.kind === "account_ip"
      ? [
          "Access to your Black Whole account has been restricted by our admin team. This account cannot sign in or use its workspace while the restriction is active. Your account data has not been deleted by this restriction.",
        ]
      : [];
  const ipPart =
    opts.kind === "ip" || opts.kind === "account_ip"
      ? [
          "An IP address or network associated with your account has been restricted. Sign-in or creating a new account from that restricted network will be blocked while the restriction applies.",
        ]
      : [];
  const subject =
    opts.kind === "ip"
      ? "Your IP address has been banned from Black Whole"
      : opts.kind === "account_ip"
        ? "Your Black Whole account and IP address have been banned"
        : "Your Black Whole account has been banned";
  const title =
    opts.kind === "ip"
      ? "IP address banned"
      : opts.kind === "account_ip"
        ? "Account and IP banned"
        : "Account banned";
  const lines = [
    ...accountPart,
    ...ipPart,
    `Reason given by our admin team: ${reason}`,
    expiryLine(expiresAt),
    `Think this is a mistake? You can appeal. Write to ${support} (or simply reply to this email) from ${opts.accountEmail ? `your account email (${opts.accountEmail})` : "the email address on your account"}, explain your side — why you believe the ban is wrong — and our support team will review it. If the appeal is accepted, support can lift the applicable restriction.`,
    "Please do not create new accounts to bypass an active restriction.",
  ];
  return { subject, text: lines.join("\n\n"), html: wrap(title, lines, reason) };
}

function wrap(title: string, lines: string[], reason?: string): string {
  const body = lines
    .map((l) =>
      reason && l.startsWith("Reason given")
        ? `<div style="background:#14141c;border:1px solid #2a2a35;border-radius:12px;padding:16px;margin:20px 0;text-align:left;"><div style="font-size:12px;color:#888;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:8px;">Reason</div><p style="margin:0;color:#e8e8ec;font-size:15px;line-height:1.6;">${esc(reason)}</p></div>`
        : `<p style="color:#c9c9d1;font-size:15px;line-height:1.65;margin:0 0 16px;text-align:left;">${esc(
            l,
          ).replace(
            esc(SUPPORT_EMAIL),
            `<a href="mailto:${esc(SUPPORT_EMAIL)}" style="color:#7c6cf0;">${esc(SUPPORT_EMAIL)}</a>`,
          )}</p>`,
    )
    .join("");
  return `<!doctype html><html><body style="margin:0;padding:0;background:#0a0a0f;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:48px 24px;color:#e8e8ec;">
    <div style="text-align:center;margin-bottom:24px;"><div style="width:64px;height:64px;border:2px solid #ff4444;border-radius:50%;margin:0 auto;display:flex;align-items:center;justify-content:center;font-size:28px;">⛔</div></div>
    <h2 style="margin:0 0 20px;text-align:center;color:#fff;">${esc(title)} — Black Whole</h2>
    ${body}
    <p style="color:#888;font-size:13px;text-align:center;margin-top:28px;">Black Whole · <a href="https://blackwhole.online" style="color:#7c6cf0;">blackwhole.online</a> · Support: <a href="mailto:${esc(SUPPORT_EMAIL)}" style="color:#7c6cf0;">${esc(SUPPORT_EMAIL)}</a></p>
  </div></body></html>`;
}

/** Reserved/fake domains Resend rejects; never mail them. */
const DEAD_DOMAINS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "test.com",
  "fake.com",
  "domain.com",
  "email.com",
  "sample.com",
  "mailinator.com",
  "lorem.com",
  "user.com",
  "users.com",
  "foo.com",
  "bar.com",
  "baz.com",
]);

/** Send a ban/restore email. Never throws; failure is reported, not hidden. */
export async function sendBanNoticeEmail(
  to: string | null | undefined,
  opts: { kind: BanEmailKind; reason?: string | null; expiresAt?: string | null },
): Promise<BanEmailResult> {
  if (!to || !/^[^\s@<>]+@[^\s@<>]+$/.test(to))
    return { sent: false, error: "no recipient email known" };
  const domain = to.split("@")[1]?.toLowerCase() ?? "";
  if (
    !domain.includes(".") ||
    /(?:^|\.)(?:example|test|invalid|localhost)$/.test(domain) ||
    DEAD_DOMAINS.has(domain)
  ) {
    return { sent: false, error: "recipient domain not deliverable" };
  }
  const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!LOVABLE_API_KEY || !RESEND_API_KEY) {
    console.warn("[ban-email] Resend connector not linked; notice not sent");
    return { sent: false, error: "email service not configured" };
  }
  const { subject, html, text } = composeBanEmail({ ...opts, accountEmail: to });
  try {
    const res = await fetch(RESEND_GATEWAY, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": RESEND_API_KEY,
      },
      body: JSON.stringify({ from: FROM, to: [to], subject, html, text, reply_to: SUPPORT_EMAIL }),
    });
    if (!res.ok) {
      console.warn("[ban-email] send failed:", res.status);
      return { sent: false, error: `email service rejected (${res.status})` };
    }
    return { sent: true };
  } catch {
    console.warn("[ban-email] send failed");
    return { sent: false, error: "email send failed" };
  }
}
