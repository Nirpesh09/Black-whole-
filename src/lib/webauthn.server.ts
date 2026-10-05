// Server-only WebAuthn (Face ID / Touch ID / Windows Hello) helpers.
import { getRequest } from "@tanstack/react-start/server";

export const RP_NAME = "Black Whole";
const CHALLENGE_TTL_MS = 5 * 60_000;

/** Expected origin + relying-party id, derived from the live request. */
export function rpFromRequest(): { origin: string; rpID: string } {
  const request = getRequest();
  const headerOrigin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";

  let origin = headerOrigin ?? "";
  if (!origin && referer) {
    try {
      origin = new URL(referer).origin;
    } catch {
      /* malformed referer — fall through */
    }
  }
  if (!origin && forwardedHost) origin = `${forwardedProto}://${forwardedHost}`;
  if (!origin) origin = new URL(request.url).origin;

  return { origin, rpID: new URL(origin).hostname };
}


export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="));
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export async function saveChallenge(userId: string, purpose: string, challenge: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("webauthn_challenges").delete().eq("user_id", userId).eq("purpose", purpose);
  await supabaseAdmin.from("webauthn_challenges").insert({
    user_id: userId,
    purpose,
    challenge,
    expires_at: new Date(Date.now() + CHALLENGE_TTL_MS).toISOString(),
  });
}

/** Reads and consumes a stored challenge; null when missing or expired. */
export async function takeChallenge(userId: string, purpose: string): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("webauthn_challenges")
    .select("id, challenge, expires_at")
    .eq("user_id", userId)
    .eq("purpose", purpose)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  await supabaseAdmin.from("webauthn_challenges").delete().eq("id", data.id);
  if (new Date(data.expires_at).getTime() < Date.now()) return null;
  return data.challenge;
}

export async function listCredentials(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("webauthn_credentials")
    .select("id, credential_id, public_key, counter, transports, device_label, last_used_at")
    .eq("user_id", userId);
  return data ?? [];
}
