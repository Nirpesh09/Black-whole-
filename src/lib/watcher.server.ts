// Server-only Watcher helpers: IP hashing, client IP extraction, UA parsing,
// and email sending via the Lovable -> Resend connector gateway.
// IPs are NEVER stored raw — only SHA-256 hashes + masked display versions.

import { createHash } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { configuredServiceRoleKey, configuredSupabasePair } from "@/lib/supabase-endpoint.server";

const RESEND_GATEWAY = "https://connector-gateway.lovable.dev/resend/emails";
const FROM_ALERTS = "Black Whole <alerts@error.blackwhole.online>";
const OWNER = "parulnirpesh@gmail.com";

let _db: SupabaseClient | null = null;

/** Service-role DB client for Watcher tables (bypasses RLS; server-only). */
export function watcherDb(): SupabaseClient {
  if (_db) return _db;
  const { url } = configuredSupabasePair();
  const key = configuredServiceRoleKey();
  if (!url || !key) throw new Error("Watcher: Supabase URL / service-role key not configured");
  _db = createClient(url, key);
  return _db;
}

/** One-way SHA-256 hash of an IP address. */
export function hashIp(ip: string): string {
  return createHash("sha256").update(`watcher:${ip.trim().toLowerCase()}`).digest("hex");
}

/** Mask an IP for display, e.g. "192.168.1.xxx" / "2001:db8::xxx". */
export function maskIp(ip: string): string {
  const clean = ip.trim();
  if (clean.includes(".")) {
    const parts = clean.split(".");
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.${parts[2]}.xxx`;
  }
  if (clean.includes(":")) {
    const parts = clean.split(":");
    return parts.slice(0, 3).join(":") + "::xxx";
  }
  return "xxx";
}

/** Extract the real client IP from request headers (CF / proxies aware). */
export function getClientIp(req: Request): string {
  const h = (n: string) => req.headers.get(n)?.trim() || "";
  // Only Cloudflare's edge-set header is trusted; X-Forwarded-For and
  // X-Real-IP are client-controlled and would let callers pick an identity.
  const cf = h("cf-connecting-ip");
  if (cf) return cf.split(",")[0].trim();
  return "unknown";
}

export interface ParsedUA {
  browser: string;
  os: string;
  device: string;
}

/** Lightweight UA parser — no dependency needed. */
export function parseUserAgent(ua: string): ParsedUA {
  const u = ua || "";
  let browser = "Unknown";
  if (/edg/i.test(u)) browser = "Edge";
  else if (/opr\/|opera/i.test(u)) browser = "Opera";
  else if (/chrome|chromium|crios/i.test(u)) browser = "Chrome";
  else if (/firefox|fxios/i.test(u)) browser = "Firefox";
  else if (/safari/i.test(u) && !/chrome/i.test(u)) browser = "Safari";
  else if (/msie|trident/i.test(u)) browser = "IE";

  let os = "Unknown";
  if (/windows nt 10/i.test(u)) os = "Windows 10/11";
  else if (/windows/i.test(u)) os = "Windows";
  else if (/android/i.test(u)) os = "Android";
  else if (/iphone|ipad|ipod/i.test(u)) os = "iOS";
  else if (/mac os x/i.test(u)) os = "macOS";
  else if (/linux/i.test(u)) os = "Linux";

  let device = "Desktop";
  if (/mobile|android|iphone|ipod/i.test(u)) device = "Mobile";
  else if (/tablet|ipad/i.test(u)) device = "Tablet";

  return { browser, os, device };
}

/**
 * Escape text for interpolation into an HTML email body. Security
 * (warning, 2026-12-03): watcher alerts interpolate caller-supplied
 * text (error messages, URLs, reasons) into HTML mail — unescaped,
 * anyone could inject markup into the owner's alert emails.
 */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function esc(s: string): string {
  return escapeHtml(s);
}

async function sendMail(from: string, to: string, subject: string, html: string): Promise<boolean> {
  const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!LOVABLE_API_KEY || !RESEND_API_KEY) {
    console.warn("Watcher email skipped: Resend connector not linked.");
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
      body: JSON.stringify({ from, to: [to], subject, html }),
    });
    if (!res.ok) {
      console.warn("Watcher email failed:", res.status, await res.text().catch(() => ""));
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Watcher email error:", err);
    return false;
  }
}

/** Alert the owner about a critical watcher event. */
export async function sendWatcherAlert(subject: string, htmlBody: string): Promise<boolean> {
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f6f5f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
    <h2 style="margin:0 0 8px;">👁️ Watcher alert — Black Whole</h2>
    <p style="color:#6b6357;font-size:13px;">${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>
    <div style="background:#fff;border:1px solid #e7e0d5;border-radius:12px;padding:16px;margin:16px 0;">${htmlBody}</div>
  </div></body></html>`;
  return sendMail(FROM_ALERTS, OWNER, subject, html);
}

/** Notify a banned visitor by email (when their email is known). */
export async function sendBanEmail(toEmail: string, reason: string, expiresAt: string | null): Promise<boolean> {
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#0a0a0f;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:48px 24px;color:#e8e8ec;">
    <div style="text-align:center;margin-bottom:24px;">
      <div style="width:64px;height:64px;border:2px solid #ff4444;border-radius:50%;margin:0 auto;display:flex;align-items:center;justify-content:center;font-size:28px;">⛔</div>
    </div>
    <h2 style="margin:0 0 8px;text-align:center;color:#fff;">Your access to Black Whole has been restricted</h2>
    <p style="color:#a0a0a8;font-size:14px;text-align:center;">Our automated Watcher system flagged activity from your connection.</p>
    <div style="background:#14141c;border:1px solid #2a2a35;border-radius:12px;padding:16px;margin:24px 0;">
      <div style="font-size:12px;color:#888;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:8px;">Reason</div>
      <p style="margin:0;color:#e8e8ec;">${esc(reason)}</p>
      ${expiresAt ? `<p style="margin:12px 0 0;color:#888;font-size:13px;">Restriction lifts: ${esc(expiresAt)}</p>` : `<p style="margin:12px 0 0;color:#888;font-size:13px;">This restriction is permanent unless reviewed.</p>`}
    </div>
    <p style="color:#888;font-size:13px;text-align:center;">If you believe this is a mistake, contact <a href="mailto:support@blackwhole.online" style="color:#7c6cf0;">support@blackwhole.online</a>.</p>
  </div></body></html>`;
  return sendMail(FROM_ALERTS, toEmail, "Your access to Black Whole has been restricted", html);
}
