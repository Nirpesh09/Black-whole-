// Server-only: real device fingerprinting, IP intelligence and email step-up
// verification for admin console access. No values here are simulated — the
// fingerprint is derived from real request headers plus a real client signal,
// the VPN check calls a real IP-intelligence endpoint, and the step-up code is
// a real one-time email code issued by the auth server.
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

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
  const { data } = await supabaseAdmin
    .from("admin_known_devices")
    .select("id")
    .eq("user_id", userId)
    .eq("fingerprint_hash", fingerprint)
    .maybeSingle();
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
