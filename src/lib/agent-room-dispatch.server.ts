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

const DISPATCH_TOKEN = process.env.WAR_ROOM_DISPATCH_TOKEN?.trim();

async function listAgentNames(): Promise<string[]> {
  const { data, error } = await supabaseAdmin.from("agent_room_members").select("name");
  if (error || !data) return [];
  return (data as { name: string }[]).map((r) => r.name);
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
  if (!DISPATCH_TOKEN) return [];
  const names = await listAgentNames();
  const targets = new Set<string>();

  // An owner message is a directive for the whole room: every agent gets
  // pinged, not just the ones named. A broadcast word does the same.
  if (input.authorType === "owner" || BROADCAST.test(input.content)) {
    for (const name of names) targets.add(name);
  } else {
    for (const name of names) {
      if (new RegExp(`@${escapeForRegExp(name)}\\b`, "i").test(input.content)) {
        targets.add(name);
      }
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
