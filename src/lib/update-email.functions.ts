import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { assertAdmin } from "./admin.server";

// ─────────────────────────────────────────────────────────────────────────────
// Major-update announcements by email, tiered by trust:
//
//   users      → the headline: what shipped, in plain words, with the banner
//   staff      → everything users see + staff notes (what to watch, how to help)
//   admins     → everything staff see + admin notes (internal context)
//
// The owner (platform_owners) and super_admin/admin land in the admin tier,
// moderators in the staff tier. Nothing is sent from client input other than
// the message content itself — the recipient lists come from the database.
// ─────────────────────────────────────────────────────────────────────────────

type Tier = "user" | "staff" | "admin";

const RESEND_GATEWAY = "https://connector-gateway.lovable.dev/resend/emails";
const FROM = "Black Whole <onboarding@resend.dev>";
const FROM_ADDR = "onboarding@resend.dev"; // bare address for the BCC sender line
const CHUNK = 45; // Resend accepts up to 50 recipients per message; keep headroom.
const BRAND = "#0A0A0A";
const INK = "#1A1A1A";
const MUTED = "#6B6B6B";
const HAIRLINE = "#E5E5E0";

function escapeHtml(s: string): string {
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
    .map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${INK}">${escapeHtml(p).replace(/\n/g, "<br />")}</p>`)
    .join("");
}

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

function emailHtml(input: {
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
  const badge = test ? `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#FEF3C7;color:#92400E;font-size:11px;font-weight:700;letter-spacing:0.06em;vertical-align:middle">TEST PREVIEW</span>` : "";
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

/** Send one email through the Resend connector gateway (best-effort). */
async function sendEmail(opts: {
  subject: string;
  html: string;
  to: string[];
  bcc?: string[];
}): Promise<boolean> {
  const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!LOVABLE_API_KEY || !RESEND_API_KEY) return false;
  const res = await fetch(RESEND_GATEWAY, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "X-Connection-Api-Key": RESEND_API_KEY,
    },
    body: JSON.stringify({
      from: FROM,
      to: opts.to,
      ...(opts.bcc?.length ? { bcc: opts.bcc } : {}),
      subject: opts.subject,
      html: opts.html,
    }),
  });
  if (!res.ok) console.warn("Update email chunk failed:", res.status, await res.text().catch(() => ""));
  return res.ok;
}

/** Every registered user, with their trust tier, straight from the database. */
async function collectRecipients() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const users: { id: string; email: string }[] = [];
  let page = 1;
  while (page <= 10) {
    const { data } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    const batch = data?.users ?? [];
    users.push(...batch.map((u) => ({ id: u.id, email: u.email ?? "" })).filter((u) => u.email));
    if (!data || batch.length < 1000) break;
    page += 1;
  }

  const [{ data: owners }, { data: roles }] = await Promise.all([
    supabaseAdmin.from("platform_owners").select("user_id"),
    supabaseAdmin.from("user_roles").select("user_id, role"),
  ]);
  const ownerIds = new Set((owners ?? []).map((o) => o.user_id));
  const roleOf = new Map((roles ?? []).map((r) => [r.user_id, r.role as string]));

  const tiers: Record<Tier, string[]> = { user: [], staff: [], admin: [] };
  for (const u of users) {
    const role = ownerIds.has(u.id) ? "owner" : (roleOf.get(u.id) ?? "user");
    const tier: Tier =
      role === "owner" || role === "super_admin" || role === "admin"
        ? "admin"
        : role === "moderator"
          ? "staff"
          : "user";
    tiers[tier].push(u.email);
  }
  return { tiers, total: users.length };
}

const announcementInput = z.object({
  title: z.string().min(1).max(120),
  version: z.string().min(1).max(40),
  userSummary: z.string().min(1).max(4000),
  staffNotes: z.string().max(4000).nullish(),
  adminNotes: z.string().max(4000).nullish(),
  bannerUrls: z.array(z.string().url()).max(4).default([]),
  test: z.boolean().default(false),
});

export const sendUpdateEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: Parameters<typeof announcementInput.parse>[0]) => announcementInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId, "admin");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const content = {
      title: data.title,
      version: data.version,
      userSummary: data.userSummary,
      staffNotes: data.staffNotes ?? null,
      adminNotes: data.adminNotes ?? null,
      bannerUrls: data.bannerUrls,
    };

    // ── Test mode: one preview email per tier, to the admin themself. ──
    if (data.test) {
      const { data: me } = await supabaseAdmin.auth.admin.getUserById(context.userId);
      const myEmail = me?.user?.email;
      if (!myEmail) throw new Error("Your account has no email to preview to.");
      let sent = 0;
      for (const tier of ["user", "staff", "admin"] as Tier[]) {
        const ok = await sendEmail({
          subject: `[TEST · ${tier}] Black Whole v${data.version} — ${data.title}`,
          html: emailHtml({ tier, ...content, test: true }),
          to: [myEmail],
        });
        if (ok) sent += 1;
      }
      if (sent === 0) throw new Error("Email connector not linked — link Resend in Lovable first.");
      return { test: true, sentTo: myEmail, sent };
    }

    // ── Real send: three tier variants, chunked BCC to hide recipient lists. ──
    const { tiers, total } = await collectRecipients();
    const subjects: Record<Tier, string> = {
      user: `What's new in Black Whole — ${data.title}`,
      staff: `[Black Whole Staff] v${data.version} — ${data.title}`,
      admin: `[Black Whole Admin] v${data.version} — ${data.title}`,
    };

    const counts: Record<Tier, number> = { user: 0, staff: 0, admin: 0 };
    const failures: Record<Tier, number> = { user: 0, staff: 0, admin: 0 };
    for (const tier of ["user", "staff", "admin"] as Tier[]) {
      const list = tiers[tier];
      if (!list.length) continue;
      const html = emailHtml({ tier, ...content });
      for (let i = 0; i < list.length; i += CHUNK) {
        const bcc = list.slice(i, i + CHUNK);
        const ok = await sendEmail({ subject: subjects[tier], html, to: [FROM_ADDR], bcc });
        if (ok) counts[tier] += bcc.length;
        else failures[tier] += bcc.length;
        await new Promise((r) => setTimeout(r, 400)); // breathe between chunks
      }
    }

    const { supabaseAdmin: admin2 } = await import("@/integrations/supabase/client.server");
    await admin2.from("admin_audit_log").insert({
      admin_id: context.userId,
      action: "update_email",
      target_user_id: null,
      details: {
        title: data.title,
        version: data.version,
        recipients: counts,
        failures,
        banners: data.bannerUrls.length,
      } as never,
    });

    if (counts.user + counts.staff + counts.admin === 0)
      throw new Error("Email connector not linked — link Resend in Lovable first.");

    return { test: false, total, sent: counts, failed: failures };
  });
