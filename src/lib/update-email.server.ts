// Server-only core of the update-announcement email system.
// Shared by the admin server function (session auth) and the automation
// API route (secret auth) so both paths send the exact same emails.
import { z } from "zod";
import {
  type Audience,
  type Tier,
  emailHtml,
  subjectFor,
  tiersForAudience,
} from "./update-email-template";

export { emailHtml, subjectFor, tiersForAudience } from "./update-email-template";
export type { Audience, Tier } from "./update-email-template";

const RESEND_GATEWAY = "https://connector-gateway.lovable.dev/resend/emails";
const FROM = "Black Whole <updates@mail.blackwhole.online>";
/** Reserved/fake domains that Resend rejects; never mail them. */
const DEAD_DOMAINS = new Set([
  "example.com", "example.org", "example.net", "test.com", "test.com.br",
  "fake.com", "domain.com", "email.com", "sample.com", "mailinator.com",
  "lorem.com", "user.com", "users.com", "foo.com", "bar.com", "baz.com",
]);

function isDeliverable(email: string): boolean {
  const domain = email.split("@")[1] ?? "";
  return domain.includes(".") && !DEAD_DOMAINS.has(domain);
}

const FROM_ADDR = "updates@mail.blackwhole.online"; // bare address for the BCC sender line
const CHUNK = 45; // Resend accepts up to 50 recipients per message; keep headroom.

export const announcementInputSchema = z.object({
  title: z.string().min(1).max(120),
  version: z.string().min(1).max(40),
  userSummary: z.string().min(1).max(4000),
  staffNotes: z.string().max(4000).nullish(),
  adminNotes: z.string().max(4000).nullish(),
  bannerUrls: z.array(z.string().url()).max(4).default([]),
  audience: z.enum(["users", "admins", "all"]).default("all"),
});

export type AnnouncementContent = z.infer<typeof announcementInputSchema>;

/** Send one email through the Resend connector gateway.
 *  Returns the gateway status and body so callers can diagnose failures. */
export async function sendEmail(opts: {
  subject: string;
  html: string;
  to: string[];
  bcc?: string[];
}): Promise<{ ok: boolean; status: number; body: string }> {
  const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!LOVABLE_API_KEY || !RESEND_API_KEY)
    return { ok: false, status: 0, body: "Email connector not linked: LOVABLE_API_KEY/RESEND_API_KEY missing." };
  try {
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
    const body = await res.text().catch(() => "");
    if (!res.ok) console.warn("Update email chunk failed:", res.status, body);
    return { ok: res.ok, status: res.status, body };
  } catch (e) {
    return { ok: false, status: 0, body: e instanceof Error ? e.message : String(e) };
  }
}

/** Every registered user, with their trust tier, straight from the database. */
export async function collectRecipients() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const users: { id: string; email: string }[] = [];
  let page = 1;
  while (page <= 10) {
    const { data } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    const batch = data?.users ?? [];
    users.push(
      ...batch
        .map((u) => ({ id: u.id, email: (u.email ?? "").trim().toLowerCase() }))
        .filter((u) => u.email && isDeliverable(u.email)),
    );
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

/** Preview mode: one email per tier of the chosen audience, to a single address. */
export async function sendPreview(
  content: AnnouncementContent,
  previewTo: string,
  audience: Audience = "all",
): Promise<{ sent: number; errors: string[] }> {
  let sent = 0;
  const errors: string[] = [];
  for (const tier of tiersForAudience(audience)) {
    const r = await sendEmail({
      subject: `[TEST · ${tier}] Black Whole v${content.version} — ${content.title}`,
      html: emailHtml({ tier, ...content, test: true }),
      to: [previewTo],
    });
    if (r.ok) sent += 1;
    else errors.push(`${tier}: ${r.status} ${r.body.slice(0, 300)}`);
  }
  return { sent, errors };
}

/** Real send: tier variants for the chosen audience, chunked BCC to hide lists. */
export async function sendToAudience(
  content: AnnouncementContent,
  audience: Audience,
): Promise<{
  total: number;
  sent: Record<Tier, number>;
  failed: Record<Tier, number>;
  errors: string[];
}> {
  const { tiers, total } = await collectRecipients();
  const counts: Record<Tier, number> = { user: 0, staff: 0, admin: 0 };
  const failures: Record<Tier, number> = { user: 0, staff: 0, admin: 0 };
  const errors: string[] = [];
  for (const tier of tiersForAudience(audience)) {
    const list = tiers[tier];
    if (!list.length) continue;
    const html = emailHtml({ tier, ...content });
    for (let i = 0; i < list.length; i += CHUNK) {
      const bcc = list.slice(i, i + CHUNK);
      const r = await sendEmail({
        subject: subjectFor(tier, content.title, content.version),
        html,
        to: [FROM_ADDR],
        bcc,
      });
      if (r.ok) counts[tier] += bcc.length;
      else {
        failures[tier] += bcc.length;
        errors.push(`${tier} chunk ${Math.floor(i / CHUNK)}: ${r.status} ${r.body.slice(0, 300)}`);
      }
      await new Promise((r2) => setTimeout(r2, 400)); // breathe between chunks
    }
  }
  return { total, sent: counts, failed: failures, errors };
}
