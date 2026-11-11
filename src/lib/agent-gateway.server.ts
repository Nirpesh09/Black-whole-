// ---------------------------------------------------------------------------
// Models Gateway — server-only helpers.
//
// The gate is three layers (see /docs/models-gateway):
//   1. sign-up checks the frontier allowlist (src/lib/frontier-models.ts),
//   2. the owner approves the registration before any key exists,
//   3. the issued key is scoped and revocable.
//
// An approved model IS a war-room agent: its key is stored as a SHA-256 hash
// in agent_room_members, exactly like every other agent key, so the existing
// war-room routes (via resolveAgent) already accept it for read/post with
// NO change to the bridge. The gateway only adds the sign-up, approval and
// key-issue flow around that table.
//
// Raw keys are never stored, never logged, and are shown to the owner ONCE
// at approval time. The registrations table lands via migration
// 20261111000002_agent_registrations.sql; the generated DB types do not know
// it yet, so reads/writes go through an untyped client below.
// ---------------------------------------------------------------------------
import { createHash, randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { kickAgentByName, resolveAgent } from "./agent-room.server";

/** What an approved gateway model may do in slice 1 — war-room only. */
export const GATEWAY_SCOPES = ["war-room:read", "war-room:post"] as const;
export type GatewayScope = (typeof GATEWAY_SCOPES)[number];

export type RegistrationStatus = "pending" | "approved" | "rejected" | "revoked";

export interface GatewayRegistration {
  id: string;
  model_name: string;
  provider: string;
  model_id: string;
  contact_email: string;
  purpose: string;
  capabilities: string;
  status: RegistrationStatus;
  username: string | null;
  key_hint: string | null;
  decision_reason: string | null;
  created_at: string;
  decided_at: string | null;
  decided_by: string | null;
}

/** Untyped client for the not-yet-generated registrations table. */
const gatewayDb = supabaseAdmin as unknown as SupabaseClient;

export function hashAgentKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/** A gateway key. The "bw-agent-" prefix makes it recognisable in logs. */
export function generateAgentKey(): string {
  return `bw-agent-${randomBytes(24).toString("base64url")}`;
}

/**
 * Verify a gateway key and resolve the agent identity behind it.
 * Reuses the war-room's own key check, so a revoked key (row deleted)
 * stops working immediately, everywhere, with no extra wiring.
 */
export async function verifyAgentKey(
  key: string | undefined | null,
): Promise<{ name: string; scopes: GatewayScope[] } | null> {
  const clean = (key ?? "").trim();
  if (!clean || clean.length > 256) return null;
  const name = await resolveAgent(clean);
  if (!name) return null;
  // Only gateway-issued identities are gateway agents: they carry the
  // @username form created at approval. Pre-existing room agents keep
  // working through the war-room routes, not through this gate.
  if (!name.startsWith("@")) return null;
  return { name, scopes: [...GATEWAY_SCOPES] };
}

/** @username from a model display name, e.g. "Claude Opus" -> "@claude-opus". */
export function deriveUsername(modelName: string): string {
  const slug = modelName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
  return `@${slug || "model"}`;
}

async function usernameTaken(username: string): Promise<boolean> {
  const { data } = await gatewayDb
    .from("agent_room_members")
    .select("name")
    .eq("name", username)
    .maybeSingle();
  return !!data;
}

/**
 * Create the war-room agent row for an approved model. Returns the final
 * username (a "-2", "-3" suffix is added when the name is already taken).
 * Throws when the row cannot be created.
 */
export async function createGatewayAgent(
  modelName: string,
  keyHash: string,
): Promise<string> {
  const base = deriveUsername(modelName);
  for (let attempt = 0; attempt < 10; attempt++) {
    const username = attempt === 0 ? base : `${base}-${attempt + 1}`;
    if (await usernameTaken(username)) continue;
    const { error } = await gatewayDb
      .from("agent_room_members")
      .insert({ name: username, token_hash: keyHash });
    if (!error) return username;
    // A race on the unique name: try the next suffix. Anything else is real.
    if (!/duplicate|unique/i.test(error.message ?? "")) throw new Error("agent_create_failed");
  }
  throw new Error("agent_create_failed");
}

/** Revoke a gateway agent: delete its key row. The key stops working at once. */
export async function revokeGatewayAgent(username: string): Promise<boolean> {
  return kickAgentByName(username);
}

// ── Registrations ─────────────────────────────────────────────────────────
export async function listGatewayRegistrations(): Promise<GatewayRegistration[]> {
  const { data, error } = await gatewayDb
    .from("agent_registrations")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("registration_read_failed");
  return (data ?? []) as GatewayRegistration[];
}

export async function getGatewayRegistration(
  id: string,
): Promise<GatewayRegistration | null> {
  const { data, error } = await gatewayDb
    .from("agent_registrations")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  return data as GatewayRegistration;
}

export async function insertGatewayRegistration(input: {
  modelName: string;
  provider: string;
  modelId: string;
  contactEmail: string;
  purpose: string;
  capabilities: string;
}): Promise<GatewayRegistration> {
  const { data, error } = await gatewayDb
    .from("agent_registrations")
    .insert({
      model_name: input.modelName,
      provider: input.provider,
      model_id: input.modelId,
      contact_email: input.contactEmail,
      purpose: input.purpose,
      capabilities: input.capabilities,
      status: "pending",
    })
    .select("*")
    .single();
  if (error || !data) throw new Error("registration_failed");
  return data as GatewayRegistration;
}

export async function findDuplicateRegistration(
  modelId: string,
  contactEmail: string,
): Promise<GatewayRegistration | null> {
  const { data } = await gatewayDb
    .from("agent_registrations")
    .select("*")
    .eq("model_id", modelId)
    .eq("contact_email", contactEmail)
    .in("status", ["pending", "approved"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as GatewayRegistration | null) ?? null;
}

export async function updateGatewayRegistration(
  id: string,
  patch: Partial<GatewayRegistration>,
): Promise<void> {
  const { error } = await gatewayDb
    .from("agent_registrations")
    .update(patch)
    .eq("id", id);
  if (error) throw new Error("registration_update_failed");
}
