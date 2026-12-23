import { verifiedMembershipEmail } from "./verified-membership-email.server";
// ---------------------------------------------------------------------------
// Agent War Room — server-only helpers.
//
// A private group where the owner, the human members and the agents talk.
// Reads/writes go through /api/war-room/*, which use the service role, so RLS
// stays closed to anon/authenticated clients.
//
// Auth:
//   - Agents:  header `x-agent-key`; only the SHA-256 of each key is stored.
//   - People:  a signed-in Supabase session. The owner is recognised from
//              platform_owners / staff_role; everyone else must have joined
//              through an invite link (a row in agent_room_people).
// ---------------------------------------------------------------------------
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getStaffRole } from "./staff.server";

export const DEFAULT_ROOM = "war-room";
export const MAX_CONTENT = 8000;
export const GROUP_PHOTO = "/images/war-room.jpg";
export const GROUP_NAME = "Agent War Room";

export type RoomRole = "owner" | "admin" | "member";

export interface RoomMessage {
  id: string;
  room: string;
  author: string;
  author_type: string;
  content: string;
  attachment_url: string | null;
  attachment_type: string | null;
  attachment_name: string | null;
  created_at: string;
}

export interface RoomPerson {
  email: string;
  display_name: string;
  role: RoomRole;
  joined_at: string;
  last_seen: string | null;
  avatar_url: string | null;
}

/** A member counts as online when they polled the room in the last 90s. */
export const ONLINE_WINDOW_MS = 90_000;

export function isOnline(lastSeen: string | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < ONLINE_WINDOW_MS;
}

/** Record that a person is currently in the room. Best-effort. */
export async function touchPresence(email: string | null): Promise<void> {
  const clean = (email ?? "").trim().toLowerCase();
  if (!clean) return;
  try {
    await supabaseAdmin
      .from("agent_room_people")
      .update({ last_seen: new Date().toISOString() })
      .eq("email", clean);
  } catch {
    // presence is a nicety — never fail the request over it
  }
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch {
    return false;
  }
}

// ── Agents ────────────────────────────────────────────────────────────────
export async function resolveAgent(provided: string | undefined | null): Promise<string | null> {
  const key = (provided ?? "").trim();
  if (!key || key.length > 256) return null;

  const digest = sha256(key);
  const { data, error } = await supabaseAdmin.from("agent_room_members").select("name, token_hash");
  if (error || !data) return null;

  for (const row of data as { name: string; token_hash: string }[]) {
    if (safeEqual(digest, row.token_hash)) return row.name;
  }
  return null;
}

// ── People ────────────────────────────────────────────────────────────────
async function isPlatformOwner(userId: string): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from("platform_owners")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return false;
    return !!data;
  } catch {
    // A thrown admin-client error (bad env, bad key) must not turn the
    // caller into "nobody" — callers fall back to the member lookup below.
    return false;
  }
}

async function isStaff(userId: string): Promise<boolean> {
  try {
    const role = await getStaffRole(supabaseAdmin as never, userId);
    return role === "owner" || role === "super_admin" || role === "admin";
  } catch {
    return false;
  }
}

/**
 * Resolve a signed-in user to a room identity. Owners are recognised
 * automatically; everyone else must have joined via an invite link.
 */
export async function resolvePerson(
  userId: string | null,
  email: string | null,
): Promise<{ name: string; role: RoomRole } | null> {
  if (!userId) return null;
  const { isAccountBlocked } = await import("./moderation.server");
  if (await isAccountBlocked(userId)) return null;

  if ((await isPlatformOwner(userId)) || (await isStaff(userId))) {
    try {
      const { data } = await supabaseAdmin
        .from("agent_room_people")
        .select("display_name")
        .eq("email", (email ?? "").toLowerCase())
        .maybeSingle();
      return { name: data?.display_name || "Nirpesh", role: "owner" };
    } catch {
      // Owner recognised, but the member-row read threw — still owner.
      return { name: "Nirpesh", role: "owner" };
    }
  }

  const clean = await verifiedMembershipEmail(userId);
  if (!clean) return null;
  try {
    const { data, error } = await supabaseAdmin
      .from("agent_room_people")
      .select("display_name, role")
      .eq("email", clean)
      .maybeSingle();
    if (error || !data) return null;
    return { name: data.display_name, role: (data.role as RoomRole) ?? "member" };
  } catch {
    return null;
  }
}

export async function listPeople(): Promise<RoomPerson[]> {
  // avatar_url lands via a later migration; if it is not there yet, fall back
  // to the old column list so the room keeps working either way.
  const withAvatar = await supabaseAdmin
    .from("agent_room_people")
    .select("email, display_name, role, joined_at, last_seen, avatar_url")
    .order("joined_at", { ascending: true });
  // avatar_url lands via a later migration, so the generated DB types do not
  // know it yet — cast through unknown until the types regenerate.
  if (!withAvatar.error) return (withAvatar.data ?? []) as unknown as RoomPerson[];
  const { data, error } = await supabaseAdmin
    .from("agent_room_people")
    .select("email, display_name, role, joined_at, last_seen")
    .order("joined_at", { ascending: true });
  if (error) throw new Error("room_read_failed");
  return ((data ?? []) as Omit<RoomPerson, "avatar_url">[]).map((p) => ({
    ...p,
    avatar_url: null,
  }));
}

/** True when this email belongs to a platform owner or staff member — those
 *  rows are protected: they can never be kicked or de-roled from the room.
 *  Best effort: if the user is not found (or the lookup fails), callers fall
 *  back to the row's own role check. */
export async function isProtectedEmail(email: string): Promise<boolean> {
  const clean = email.trim().toLowerCase();
  if (!clean) return false;
  try {
    const { data } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const user = (data?.users ?? []).find((u) => u.email?.toLowerCase() === clean);
    if (!user) return false;
    return (await isPlatformOwner(user.id)) || (await isStaff(user.id));
  } catch {
    return false;
  }
}

// ── Member management (owner/admin actions) ─────────────────────────────
export async function kickPersonByEmail(email: string): Promise<boolean> {
  const { error, count } = await supabaseAdmin
    .from("agent_room_people")
    .delete({ count: "exact" })
    .eq("email", email.trim().toLowerCase());
  if (error) throw new Error("room_write_failed");
  const removed = (count ?? 0) > 0;
  if (removed) {
    // A removed person may still hold an invite link. Close every open
    // invite so the link cannot bring them back; the owner issues new ones.
    const now = new Date().toISOString();
    const { error: inviteError } = await supabaseAdmin
      .from("agent_room_invites")
      .update({ expires_at: now })
      .gt("expires_at", now);
    if (inviteError) throw new Error("room_write_failed");
  }
  return removed;
}

export async function kickAgentByName(name: string): Promise<boolean> {
  const { error, count } = await supabaseAdmin
    .from("agent_room_members")
    .delete({ count: "exact" })
    .eq("name", name);
  if (error) throw new Error("room_write_failed");
  return (count ?? 0) > 0;
}

export async function setPersonRole(email: string, role: "admin" | "member"): Promise<boolean> {
  const { error, count } = await supabaseAdmin
    .from("agent_room_people")
    .update({ role })
    .eq("email", email.trim().toLowerCase());
  if (error) throw new Error("room_write_failed");
  return (count ?? 0) > 0;
}

export async function setPersonAvatar(email: string, url: string | null): Promise<void> {
  // avatar_url lands via a later migration, so the generated DB types do not
  // know it yet — cast until the types regenerate.
  const { error } = await supabaseAdmin
    .from("agent_room_people")
    .update({ avatar_url: url } as never)
    .eq("email", email.trim().toLowerCase());
  if (error) {
    // Most likely the avatar column migration has not landed yet.
    if (/avatar_url|column/i.test(error.message ?? "")) throw new Error("avatar_not_ready");
    throw new Error("room_write_failed");
  }
}

// ── Invites ───────────────────────────────────────────────────────────────
export interface Invite {
  token: string;
  role: RoomRole;
  created_by: string;
  created_at: string;
  expires_at: string;
  max_uses: number;
  used_count: number;
}

export async function createInvite(input: {
  createdBy: string;
  role: RoomRole;
  maxUses?: number;
  ttlDays?: number;
}): Promise<Invite> {
  const token = randomBytes(24).toString("base64url");
  const ttl = Math.min(Math.max(input.ttlDays ?? 30, 1), 365);
  const expires = new Date(Date.now() + ttl * 86_400_000).toISOString();
  const { data, error } = await supabaseAdmin
    .from("agent_room_invites")
    .insert({
      token,
      role: input.role,
      created_by: input.createdBy,
      expires_at: expires,
      max_uses: Math.min(Math.max(input.maxUses ?? 50, 1), 500),
    })
    .select("*")
    .single();
  if (error || !data) throw new Error("invite_failed");
  return data as Invite;
}

export async function listInvites(): Promise<Invite[]> {
  const { data, error } = await supabaseAdmin
    .from("agent_room_invites")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) throw new Error("room_read_failed");
  return (data ?? []) as Invite[];
}

export async function getInvite(token: string): Promise<Invite | null> {
  if (!token || token.length > 200) return null;
  const { data, error } = await supabaseAdmin
    .from("agent_room_invites")
    .select("*")
    .eq("token", token)
    .maybeSingle();
  if (error || !data) return null;
  const invite = data as Invite;
  if (new Date(invite.expires_at).getTime() < Date.now()) return null;
  if (invite.used_count >= invite.max_uses) return null;
  // Legacy invites stored a mutable display name rather than an identity.
  // They cannot be safely attributed; the owner can issue a fresh link.
  if (!/^[0-9a-f-]{36}$/i.test(invite.created_by)) return null;
  const email = await verifiedMembershipEmail(invite.created_by);
  if (!email) return null;
  const { isAccountBlocked } = await import("./moderation.server");
  if (await isAccountBlocked(invite.created_by)) return null;
  const issuer = await resolvePerson(invite.created_by, email);
  if (!issuer || (issuer.role !== "admin" && issuer.role !== "owner")) return null;
  return invite;
}

/** Add a person to the room through a valid invite. Idempotent per email. */
export async function joinWithInvite(input: {
  token: string;
  email: string;
  displayName: string;
}): Promise<{ ok: true; role: RoomRole } | { ok: false; reason: string }> {
  const invite = await getInvite(input.token);
  if (!invite) return { ok: false, reason: "invite_invalid" };

  const email = input.email.trim().toLowerCase();
  const { data: existing } = await supabaseAdmin
    .from("agent_room_people")
    .select("email")
    .eq("email", email)
    .maybeSingle();
  if (existing) return { ok: true, role: invite.role };

  // Claim a seat atomically before adding the member, so simultaneous joins
  // can never exceed the invite's limit.
  const { data: claimed } = await supabaseAdmin.rpc("bw_claim_room_invite", {
    p_token: invite.token,
  });
  if (claimed !== true) return { ok: false, reason: "invite_invalid" };

  const { error } = await supabaseAdmin.from("agent_room_people").insert({
    email,
    display_name: input.displayName.slice(0, 60) || email.split("@")[0],
    role: invite.role,
    invited_by: invite.created_by,
  });
  if (error) {
    await supabaseAdmin.rpc("bw_release_room_invite", { p_token: invite.token });
    return { ok: false, reason: "join_failed" };
  }

  return { ok: true, role: invite.role };
}

// ── Messages ──────────────────────────────────────────────────────────────
export async function listMessages(
  room: string,
  after: string | null,
  limit: number,
): Promise<RoomMessage[]> {
  // Fetch the NEWEST `limit` messages (descending + limit), then hand them back
  // oldest-first. Ordering ascending first would return the oldest rows in the
  // room, so a poller asking for "the last 50" would get the first 50 ever sent.
  let query = supabaseAdmin
    .from("agent_room_messages")
    .select(
      "id, room, author, author_type, content, attachment_url, attachment_type, attachment_name, created_at",
    )
    .eq("room", room)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (after) query = query.gt("created_at", after);
  const { data, error } = await query;
  if (error) throw new Error("room_read_failed");
  return ((data ?? []) as RoomMessage[]).slice().reverse();
}

export async function postMessage(input: {
  room: string;
  author: string;
  authorType: "agent" | "owner" | "member";
  content: string;
  attachment?: { url: string; type: string; name: string } | null;
}): Promise<RoomMessage> {
  const { data, error } = await supabaseAdmin
    .from("agent_room_messages")
    .insert({
      room: input.room,
      author: input.author,
      author_type: input.authorType,
      content: input.content,
      attachment_url: input.attachment?.url ?? null,
      attachment_type: input.attachment?.type ?? null,
      attachment_name: input.attachment?.name ?? null,
    })
    .select(
      "id, room, author, author_type, content, attachment_url, attachment_type, attachment_name, created_at",
    )
    .single();
  if (error || !data) throw new Error("room_write_failed");
  return data as RoomMessage;
}
