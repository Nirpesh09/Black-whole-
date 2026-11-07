// Server-only: real device fingerprinting, IP intelligence and email step-up
// verification for admin console access. No values here are simulated — the
// fingerprint is derived from real request headers plus a real client signal,
// the VPN check calls a real IP-intelligence endpoint, and the step-up code is
// a real one-time email code issued by the auth server.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

declare const process: { env: Record<string, string | undefined> };

const STEP_UP_MINUTES = 10;

/** Stable hash of the real device signals we can observe for this request. */
export function fingerprintOf(headers: Headers, clientSignal: string | null): string {
  const parts = [
    headers.get("user-agent") ?? "",
    headers.get("accept-language") ?? "",
    headers.get("sec-ch-ua-platform") ?? "",
    clientSignal ?? "",
  ];
  return createHash("sha256").update(parts.join("|"), "utf8").digest("hex").slice(0, 48);
}

export type IpIntel = {
  ip: string;
  country: string | null;
  city: string | null;
  vpn: boolean;
  proxy: boolean;
  datacenter: boolean;
  tor: boolean;
  checked: boolean;
};

/**
 * Real IP intelligence lookup. Fails open (checked:false) on any network or
 * parse error so a transient outage never locks a legitimate admin out.
 */
export async function ipIntel(ip: string): Promise<IpIntel> {
  const empty: IpIntel = {
    ip,
    country: null,
    city: null,
    vpn: false,
    proxy: false,
    datacenter: false,
    tor: false,
    checked: false,
  };
  if (!ip || ip === "unknown" || ip.startsWith("127.") || ip === "::1") return empty;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://api.ipapi.is/?q=${encodeURIComponent(ip)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return empty;
    const json = (await res.json()) as {
      is_vpn?: boolean;
      is_proxy?: boolean;
      is_datacenter?: boolean;
      is_tor?: boolean;
      location?: { country?: string; city?: string };
    };
    return {
      ip,
      country: json.location?.country ?? null,
      city: json.location?.city ?? null,
      vpn: !!json.is_vpn,
      proxy: !!json.is_proxy,
      datacenter: !!json.is_datacenter,
      tor: !!json.is_tor,
      checked: true,
    };
  } catch {
    return empty;
  }
}

export async function isKnownDevice(userId: string, fingerprint: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("admin_known_devices")
    .select("id")
    .eq("user_id", userId)
    .eq("fingerprint_hash", fingerprint)
    .eq("approved", true)
    .maybeSingle();
  // Fail closed: a lookup error must never be read as "trusted".
  if (error) throw new Error("Device check unavailable");
  return !!data;
}

export async function rememberDevice(
  userId: string,
  fingerprint: string,
  label: string | null,
  ip: string,
  country: string | null,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("admin_known_devices").upsert(
    {
      user_id: userId,
      fingerprint_hash: fingerprint,
      label,
      ip,
      country,
      last_seen: new Date().toISOString(),
      approved: true,
      approved_by: userId,
      approved_at: new Date().toISOString(),
    },
    { onConflict: "user_id,fingerprint_hash" },
  );
}

function publicAuthClient() {
  const url = process.env["SUPABASE_URL"]!;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"]!;
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

/** Sends a real one-time email code and records the pending step-up. */
export async function startStepUp(args: {
  userId: string;
  email: string;
  fingerprint: string;
  reason: string;
  ip: string;
}): Promise<{ sent: boolean; error?: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("admin_step_up").insert({
    user_id: args.userId,
    fingerprint_hash: args.fingerprint,
    reason: args.reason,
    ip: args.ip,
    expires_at: new Date(Date.now() + STEP_UP_MINUTES * 60_000).toISOString(),
  });
  const { error } = await publicAuthClient().auth.signInWithOtp({
    email: args.email,
    options: { shouldCreateUser: false },
  });
  if (error) return { sent: false, error: error.message };
  return { sent: true };
}

/** Verifies the real emailed code and, on success, trusts this device. */
export async function verifyStepUp(args: {
  userId: string;
  email: string;
  code: string;
  fingerprint: string;
  ip: string;
  country: string | null;
  label: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: pending } = await supabaseAdmin
    .from("admin_step_up")
    .select("id, expires_at")
    .eq("user_id", args.userId)
    .eq("fingerprint_hash", args.fingerprint)
    .is("verified_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!pending) return { ok: false, error: "No pending verification. Request a new code." };
  if (new Date(pending.expires_at).getTime() < Date.now()) {
    return { ok: false, error: "That code has expired. Request a new one." };
  }

  const { error } = await publicAuthClient().auth.verifyOtp({
    email: args.email,
    token: args.code.trim(),
    type: "email",
  });
  if (error) return { ok: false, error: "Incorrect or expired code." };

  await supabaseAdmin
    .from("admin_step_up")
    .update({ verified_at: new Date().toISOString() })
    .eq("id", pending.id);
  await rememberDevice(args.userId, args.fingerprint, args.label, args.ip, args.country);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// One-click browser approval.
//
// The alert email used to link to /secure-admin-access, which is the owner's
// console page: a super-admin opening it proved nothing and approved nothing,
// so a newly added admin stayed "waiting" no matter how many times the link was
// clicked. The link now carries a signed, expiring token for THAT device row, so
// one click approves that one browser and nothing else.
//
// Signed with the same derived secret the guardian uses, so no new env var and
// no migration are needed.
// ---------------------------------------------------------------------------

const APPROVE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

async function approvalKey(): Promise<string | null> {
  try {
    const { derivedGuardianSecret } = await import("./guardian-auth.server");
    return await derivedGuardianSecret();
  } catch {
    return null;
  }
}

function signApproval(secret: string, deviceId: string, exp: number): string {
  return createHmac("sha256", secret)
    .update(`approve-device|${deviceId}|${exp}`)
    .digest("hex")
    .slice(0, 40);
}

/** Signed approval token for one pending device row. */
export async function deviceApprovalToken(deviceId: string): Promise<string | null> {
  const secret = await approvalKey();
  if (!secret) return null;
  const exp = Date.now() + APPROVE_TTL_MS;
  return `${deviceId}.${exp}.${signApproval(secret, deviceId, exp)}`;
}

/** Verifies the token from the email link; returns the device id it authorises. */
export async function verifyApprovalToken(
  token: string,
): Promise<{ deviceId: string } | null> {
  const parts = (token ?? "").trim().split(".");
  if (parts.length !== 3) return null;
  const [deviceId, expRaw, mac] = parts;
  const exp = Number(expRaw);
  if (!deviceId || !Number.isFinite(exp) || exp < Date.now()) return null;
  const secret = await approvalKey();
  if (!secret) return null;
  const expected = signApproval(secret, deviceId, exp);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(mac, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { deviceId };
}

/** Admin access is only served on the real custom domain (plus local dev). */
const ADMIN_HOSTS = ["blackwhole.online", "www.blackwhole.online"];
export function isAllowedAdminHost(headers: Headers): boolean {
  const raw = (headers.get("x-forwarded-host") ?? headers.get("host") ?? "").toLowerCase();
  const host = raw.split(",")[0]!.trim().split(":")[0]!;
  if (ADMIN_HOSTS.includes(host)) return true;
  return process.env["NODE_ENV"] !== "production" && (host === "localhost" || host === "127.0.0.1");
}

/** Records a browser as waiting for owner approval (never downgrades an approved one). */
async function requestApproval(
  userId: string, fingerprint: string, label: string | null, ip: string,
  country: string | null, extra?: { email: string | null; city: string | null; vpn: boolean },
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: existing } = await supabaseAdmin
    .from("admin_known_devices")
    .select("id")
    .eq("user_id", userId)
    .eq("fingerprint_hash", fingerprint)
    .maybeSingle();
  if (existing) {
    await supabaseAdmin
      .from("admin_known_devices")
      .update({ last_seen: new Date().toISOString(), ip, country, label })
      .eq("id", existing.id);
    return;
  }
  const { data: inserted } = await supabaseAdmin
    .from("admin_known_devices")
    .insert({ user_id: userId, fingerprint_hash: fingerprint, label, ip, country, approved: false })
    .select("id")
    .maybeSingle();
  // Alert the owner by email about the brand-new browser (never blocks the gate).
  try {
    const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
    // A one-click link for THIS device: the emailed link is the only approval
    // path that works without the owner being logged in on that browser.
    const approvalToken = inserted?.id ? await deviceApprovalToken(inserted.id) : null;
    const approveUrl = approvalToken
      ? `https://blackwhole.online/api/admin-device-approve?token=${encodeURIComponent(approvalToken)}`
      : "https://blackwhole.online/secure-admin-access";
    await sendTemplateEmail("admin-browser-alert", "parulnirpesh@gmail.com", {
      replyTo: "support@blackwhole.online",
      templateData: {
        email: extra?.email ?? undefined,
        ip,
        city: extra?.city ?? undefined,
        country: country ?? undefined,
        browser: label ?? undefined,
        time: new Date().toISOString().replace("T", " ").slice(0, 16),
        vpn: extra?.vpn ? "Detected" : "Not detected",
        verifyUrl: approveUrl,
      },
      idempotencyKey: `admin-browser-alert-${inserted?.id ?? `${userId}-${fingerprint}`}`,
    });
  } catch (e) {
    console.error("admin browser alert email failed", e instanceof Error ? e.message : e);
  }
}

export type GateResult =
  | { ok: true; bootstrap: boolean; intel: IpIntel; fingerprint: string }
  | {
      ok: false;
      reason: "host" | "vpn" | "pending" | "allowlist";
      error: string;
      intel: IpIntel | null;
    };

/**
 * Hard gate run before any admin unlock: correct domain, no VPN/proxy/Tor,
 * and an owner-approved browser. The owner's very first browser is allowed to
 * bootstrap through the emailed step-up code.
 */
export async function enforceAdminGate(args: {
  headers: Headers;
  userId: string;
  email: string | null;
  isOwner: boolean;
  clientSignal: string | null;
  log?: boolean;
}): Promise<GateResult> {
  const admin = await import("./admin-session.server");
  const ip = admin.clientIpOf(args.headers);
  const ua = args.headers.get("user-agent");
  const log = args.log !== false;

  if (!isAllowedAdminHost(args.headers)) {
    if (log) await admin.logAttempt({ userId: args.userId, email: args.email, ip, ua, outcome: "blocked", detail: "wrong domain" });
    return { ok: false, reason: "host", error: "Admin access is only available on blackwhole.online.", intel: null };
  }

  // Explicit server-side allowlist. ADMIN_EMAIL_ALLOWLIST is a comma-separated
  // list; when it is set, an account outside it never reaches an approval email
  // or any admin data. Empty means "any verified staff member", which the staff
  // role check above already enforces.
  const allowlist = (process.env["ADMIN_EMAIL_ALLOWLIST"] ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  if (
    allowlist.length > 0 &&
    !args.isOwner &&
    (!args.email || !allowlist.includes(args.email.toLowerCase()))
  ) {
    if (log) {
      await admin.logAttempt({
        userId: args.userId,
        email: args.email,
        ip,
        ua,
        outcome: "blocked",
        detail: "account not in ADMIN_EMAIL_ALLOWLIST",
      });
    }
    return {
      ok: false,
      reason: "allowlist",
      error: "This account is not permitted to open the admin console.",
      intel: null,
    };
  }

  const intel = await ipIntel(ip);
  if (intel.vpn || intel.proxy || intel.tor) {
    const kind = [intel.vpn && "VPN", intel.proxy && "proxy", intel.tor && "Tor"].filter(Boolean).join("/");
    if (args.isOwner) {
      // The owner is never hard-locked out of their own console by an
      // IP-intelligence flag: carrier CGNAT ranges are routinely mis-flagged
      // as proxy/VPN exits. A flagged owner is routed through the bootstrap
      // trust path instead — the biometric path still demands a verified
      // passkey before a grant is minted, and the code path still demands
      // the emailed step-up. Everyone else keeps the hard block below.
      const fingerprint = fingerprintOf(args.headers, args.clientSignal);
      if (log) {
        await admin.logAttempt({
          userId: args.userId, email: args.email, ip, ua, outcome: "denied",
          detail: `ALERT: owner on flagged ${kind} exit — routed to step-up${intel.country ? ` · ${intel.country}` : ""}${intel.city ? `, ${intel.city}` : ""}`,
        });
      }
      return { ok: true, bootstrap: true, intel, fingerprint };
    }
    if (log) {
      await admin.logAttempt({
        userId: args.userId, email: args.email, ip, ua, outcome: "blocked",
        detail: `ALERT: ${kind} blocked${intel.country ? ` · ${intel.country}` : ""}${intel.city ? `, ${intel.city}` : ""}`,
      });
    }
    return { ok: false, reason: "vpn", error: `${kind} detected. Turn it off to access the admin console.`, intel };
  }

  const fingerprint = fingerprintOf(args.headers, args.clientSignal);
  let known = false;
  try {
    known = await isKnownDevice(args.userId, fingerprint);
  } catch {
    return { ok: false, reason: "pending", error: "Browser check is unavailable. Try again shortly.", intel };
  }
  if (known) return { ok: true, bootstrap: false, intel, fingerprint };

  // The owner already proved themselves with password + 2FA to get here, so a
  // new/unknown browser is never a permanent lockout: they always get the
  // emailed step-up code, never the "wait for owner approval" dead end.
  if (args.isOwner) {
    return { ok: true, bootstrap: true, intel, fingerprint };
  }

  // Cap the alert email per network so a stranger hammering the page cannot
  // flood the owner's inbox with approval requests.
  let recentApprovalRequests = 0;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 15 * 60_000).toISOString();
    const { count } = await supabaseAdmin
      .from("admin_login_log")
      .select("id", { count: "exact", head: true })
      .eq("ip_address", ip)
      .gte("created_at", since)
      .ilike("detail", "%awaiting owner approval%");
    recentApprovalRequests = count ?? 0;
  } catch {
    /* a counting failure must never lock anyone out */
  }
  if (recentApprovalRequests < 3) {
    await requestApproval(args.userId, fingerprint, ua, ip, intel.country, {
      email: args.email, city: intel.city, vpn: intel.vpn || intel.proxy || intel.tor,
    });
  }
  if (log) await admin.logAttempt({ userId: args.userId, email: args.email, ip, ua, outcome: "denied", detail: "browser awaiting owner approval" });
  return {
    ok: false,
    reason: "pending",
    error:
      "This browser is waiting for approval. The account owner gets an email with a one-click approve link — opening that link once is enough.",
    intel,
  };
}
