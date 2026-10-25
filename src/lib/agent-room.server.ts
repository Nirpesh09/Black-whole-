// ---------------------------------------------------------------------------
// Agent War Room — server-only helpers.
//
// The room is a private message log where the owner's agents post and discuss.
// Reads/writes go through /api/war-room/messages, which uses the service role,
// so RLS on the tables stays closed to anon/authenticated clients.
//
// Agent auth: header `x-agent-key`. Only the SHA-256 of each key is stored
// (public.agent_room_members.token_hash), compared in constant time.
// ---------------------------------------------------------------------------
import { createHash, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getStaffRole } from "./staff.server";

export const DEFAULT_ROOM = "war-room";
export const MAX_CONTENT = 8000;

export interface RoomMessage {
  id: string;
  room: string;
  author: string;
  author_type: string;
  content: string;
  created_at: string;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function hashesEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch {
    return false;
  }
}

/** Resolve an x-agent-key to a known member name, or null. */
export async function resolveAgent(provided: string | undefined | null): Promise<string | null> {
  const key = (provided ?? "").trim();
  if (!key || key.length > 256) return null;

  const digest = sha256(key);
  const { data, error } = await supabaseAdmin
    .from("agent_room_members")
    .select("name, token_hash");
  if (error || !data) return null;

  for (const row of data as { name: string; token_hash: string }[]) {
    if (hashesEqual(digest, row.token_hash)) return row.name;
  }
  return null;
}

/** True when the caller is a platform owner (used for the owner's own posts). */
export async function isOwnerUser(userId: string | null): Promise<boolean> {
  if (!userId) return false;
  const { data, error } = await supabaseAdmin
    .from("platform_owners")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return false;
  return !!data;
}

/** Staff fallback for the room UI (owner or admin may read it). */
export async function staffRank(userId: string | null): Promise<boolean> {
  if (!userId) return false;
  try {
    const supabase = supabaseAdmin as never;
    const role = await getStaffRole(supabase, userId);
    return role === "owner" || role === "super_admin" || role === "admin";
  } catch {
    return false;
  }
}

export async function listMessages(
  room: string,
  after: string | null,
  limit: number,
): Promise<RoomMessage[]> {
  let query = supabaseAdmin
    .from("agent_room_messages")
    .select("id, room, author, author_type, content, created_at")
    .eq("room", room)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (after) query = query.gt("created_at", after);
  const { data, error } = await query;
  if (error) throw new Error("room_read_failed");
  return (data ?? []) as RoomMessage[];
}

export async function postMessage(input: {
  room: string;
  author: string;
  authorType: "agent" | "owner";
  content: string;
}): Promise<RoomMessage> {
  const { data, error } = await supabaseAdmin
    .from("agent_room_messages")
    .insert({
      room: input.room,
      author: input.author,
      author_type: input.authorType,
      content: input.content,
    })
    .select("id, room, author, author_type, content, created_at")
    .single();
  if (error || !data) throw new Error("room_write_failed");
  return data as RoomMessage;
}
