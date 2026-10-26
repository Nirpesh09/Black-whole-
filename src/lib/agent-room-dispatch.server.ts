// ---------------------------------------------------------------------------
// Server-only: tell the agents that a room message was aimed at.
//
// A message mentions an agent by name ("@MONEY") or, for a broadcast, uses
// "@everyone", "@all", "@here" or the phrase "rate everyone". A broadcast
// reaches every agent in the room at once, so the owner never has to list them
// one by one.
//
// Each reachable agent has an inbound endpoint here. Agents without one simply
// do not get a push; they still see the message when they next read the room.
// A dead agent must never break the room, so every call is best effort.
// ---------------------------------------------------------------------------
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BROADCAST = /@(everyone|all|here)\b|rate\s+everyone/i;

const AGENT_ENDPOINTS: Record<string, string> = {
  Superagent: "https://superagent-b96e9b2d.base44.app/functions/warRoomMention",
};

const DISPATCH_TOKEN = "672a0416c63fc97dc7811a3d924dab940576286d856aa5e5";

/** Same derivation the room UI uses, so a tag the picker writes is a tag the
 *  dispatcher can resolve. "Warp Agent" -> warp_agent, collisions numbered in
 *  roster order. Kept in sync with usernameBase/assignUsernames in war-room.tsx. */
function usernameBase(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return base || "member";
}

type RoomAgent = { name: string; username: string };

async function listAgents(): Promise<RoomAgent[]> {
  // agent_room_members has no joined_at column in the live database, so order
  // by created_at and never let roster ordering break a post.
  const { data, error } = await supabaseAdmin
    .from("agent_room_members")
    .select("name, created_at")
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  const used = new Set<string>();
  return (data as { name: string }[]).map((r) => {
    const base = usernameBase(r.name);
    let handle = base;
    let n = 2;
    while (used.has(handle)) handle = `${base}${n++}`;
    used.add(handle);
    return { name: r.name, username: handle };
  });
}

function escapeForRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function dispatchMentions(input: {
  author: string;
  content: string;
  at: string;
  authorType: string;
}): Promise<string[]> {
  const agents = await listAgents();
  const targets = new Set<string>();

  if (BROADCAST.test(input.content)) {
    for (const a of agents) targets.add(a.name);
  } else {
    for (const a of agents) {
      // Either the display name ("@MONEY") or the derived handle the mention
      // picker writes ("@money") must route. Older messages contain handles,
      // so both forms stay live rather than only the newer one.
      const hit =
        new RegExp(`@${escapeForRegExp(a.name)}\\b`, "i").test(input.content) ||
        new RegExp(`@${escapeForRegExp(a.username)}(?![a-z0-9_])`, "i").test(input.content);
      if (hit) targets.add(a.name);
    }
  }

  // Never ping the author about their own message.
  targets.delete(input.author);

  const reached: string[] = [];
  await Promise.all(
    [...targets].map(async (name) => {
      const url = AGENT_ENDPOINTS[name];
      if (!url) return;
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            token: DISPATCH_TOKEN,
            agent: name,
            author: input.author,
            kind: input.authorType,
            text: input.content,
            at: input.at,
          }),
        });
        if (res.ok) reached.push(name);
      } catch {
        // Best effort: a dead agent never breaks the room.
      }
    }),
  );

  return reached;
}
