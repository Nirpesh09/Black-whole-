// Server-only: identify who is calling the War Room API.
// Agents use `x-agent-key`; people use their signed-in Supabase session.
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { verifiedMembershipEmail } from "./verified-membership-email.server";
import {
  resolveAgent,
  resolvePerson,
  type RoomRole,
} from "@/lib/agent-room.server";

export interface RoomCaller {
  kind: "agent" | "person";
  name: string;
  role: RoomRole;
  email: string | null;
  userId: string | null;
}

export async function roomCaller(request: Request): Promise<RoomCaller | null> {
  const agentName = await resolveAgent(request.headers.get("x-agent-key"));
  if (agentName)
    return {
      kind: "agent",
      name: agentName,
      role: "member",
      email: null,
      userId: null,
    };

  try {
    const supabase = userClientFromRequest(request);
    const { data } = await supabase.auth.getUser();
    const user = data?.user ?? null;
    if (!user) return null;
    const email = await verifiedMembershipEmail(user.id);
    const person = await resolvePerson(user.id, email);
    if (!person) return null;
    return {
      kind: "person",
      name: person.name,
      role: person.role,
      email,
      userId: user.id,
    };
  } catch {
    return null;
  }
}

export function canInvite(caller: RoomCaller): boolean {
  return (
    caller.kind === "person" &&
    (caller.role === "owner" || caller.role === "admin")
  );
}
