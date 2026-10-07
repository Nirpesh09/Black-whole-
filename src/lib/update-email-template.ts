// Shared, client-safe template for the update-announcement email.
// Pure functions only — imported by the server sender AND the admin
// composer's live preview, so what the admin sees is exactly what sends.

export type Tier = "user" | "staff" | "admin";
export type Audience = "users" | "admins" | "all";

export const TIERS: Tier[] = ["user", "staff", "admin"];

/** Which tier variants an audience maps to. */
export function tiersForAudience(a: Audience): Tier[] {
  if (a === "users") return ["user"];
  if (a === "admins") return ["admin"];
  return ["user", "staff", "admin"];
}

const BRAND = "#0A0A0A";
const INK = "#1A1A1A";
const MUTED = "#6B6B6B";
const HAIRLINE = "#E5E5E0";

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function paragraphs(s: string): string {
  return s
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${INK}">${escapeHtml(p).replace(/\n/g, "<br />")}</p>`,
    )
    .join("");
}

const LOGO_URL =
  "https://base44.app/api/apps/6a6701a282ff3c2def939306/files/mp/public/6a6701a282ff3c2def939306/d5df6bdcd_bw-email-logo.png";

function banners(urls: string[]): string {
  if (!urls.length) return "";
  const imgs = urls
    .map(
      (u) =>
        `<img src="${escapeHtml(u)}" alt="Black Whole update banner" width="600" style="display:block;width:100%;max-width:600px;height:auto;border-radius:12px;margin:0 0 14px;border:1px solid ${HAIRLINE}" />`,
    )
    .join("");
  return `<div style="margin:0 0 20px">${imgs}</div>`;
}

function section(title: string, body: string, accent: string): string {
  return `
  <div style="margin:24px 0;padding:18px 20px;border-left:3px solid ${accent};background:#FAFAF8;border-radius:0 12px 12px 0">
    <p style="margin:0 0 10px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${accent}">${escapeHtml(title)}</p>
    ${paragraphs(body)}
  </div>`;
}

export function emailHtml(input: {
  tier: Tier;
  title: string;
  version: string;
  userSummary: string;
  staffNotes?: string | null;
  adminNotes?: string | null;
  bannerUrls: string[];
  test?: boolean;
}): string {
  const { tier, title, version, userSummary, staffNotes, adminNotes, bannerUrls, test } = input;
  const badge = test
    ? `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#FEF3C7;color:#92400E;font-size:11px;font-weight:700;letter-spacing:0.06em;vertical-align:middle">TEST PREVIEW</span>`
    : "";
  const staffBlock =
    tier !== "user" && staffNotes ? section("Staff notes", staffNotes, "#4F46E5") : "";
  const adminBlock =
    tier === "admin" && adminNotes ? section("Admin notes — internal", adminNotes, "#DC2626") : "";
  const tierLabel = { user: "User update", staff: "Staff update", admin: "Admin update" }[tier];

  return `<div style="margin:0;padding:0;background:#F5F5F2">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F2;padding:28px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid ${HAIRLINE}">
        <tr><td style="padding:28px 32px 0 32px">
          <img src="${LOGO_URL}" alt="Black Whole logo" width="64" height="64" style="display:block;width:64px;height:64px;margin:0 0 14px;border-radius:12px" />
          <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${MUTED}">Black Whole · ${escapeHtml(tierLabel)} ${badge}</p>
          <h1 style="margin:0 0 4px 0;font-size:24px;line-height:1.25;color:${BRAND}">${escapeHtml(title)}</h1>
          <p style="margin:0;font-size:13px;color:${MUTED}">Version ${escapeHtml(version)}</p>
        </td></tr>
        <tr><td style="padding:22px 32px 8px 32px">
          ${banners(bannerUrls)}
          ${paragraphs(userSummary)}
          ${staffBlock}
          ${adminBlock}
        </td></tr>
        <tr><td style="padding:20px 32px 28px 32px;border-top:1px solid ${HAIRLINE}">
          <p style="margin:0;font-size:12px;color:${MUTED}">You are receiving this because you have a Black Whole account. Try it at <a href="https://blackwhole.online" style="color:#4F46E5">blackwhole.online</a>.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</div>`;
}

export function subjectFor(tier: Tier, title: string, version: string): string {
  if (tier === "user") return `What's new in Black Whole — ${title}`;
  if (tier === "staff") return `[Black Whole Staff] v${version} — ${title}`;
  return `[Black Whole Admin] v${version} — ${title}`;
}
