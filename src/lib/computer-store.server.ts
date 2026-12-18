import type { SupabaseClient } from "@supabase/supabase-js";

type Lease = { user_id: string; session_id: string; manual: boolean; expires_at: string };
type ComputerSchema = {
  public: {
    Tables: {
      agent_computers: { Row: Lease; Insert: Lease; Update: Partial<Lease>; Relationships: [] };
    };
    Views: {};
    Functions: {};
  };
};

export const sharedComputer = () => process.env.BW_SHARED_COMPUTER === "1";
async function table() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return (supabaseAdmin as unknown as SupabaseClient<ComputerSchema>).from("agent_computers");
}

const unavailable = () => new Error("Could not confirm computer ownership. Reconnect and retry.");
export async function readComputer(userId: string) {
  const { data, error } = await (await table()).select("*").eq("user_id", userId).maybeSingle();
  if (error) throw unavailable();
  if (data && Date.parse(data.expires_at) <= Date.now()) {
    await removeComputer(userId, data.session_id);
    return null;
  }
  return data;
}
export async function claimComputer(userId: string, id: string, ttl: number) {
  const { error } = await (
    await table()
  ).insert({
    user_id: userId,
    session_id: id,
    manual: false,
    expires_at: new Date(Date.now() + ttl).toISOString(),
  });
  if (error?.code === "23505") return false;
  if (error) throw unavailable();
  return true;
}
export async function handoffComputer(userId: string, id: string, manual: boolean) {
  const { data, error } = await (
    await table()
  )
    .update({ manual })
    .eq("user_id", userId)
    .eq("session_id", id)
    .gt("expires_at", new Date().toISOString())
    .select("session_id")
    .maybeSingle();
  if (error || !data) throw unavailable();
}
export async function removeComputer(userId: string, id: string) {
  const { error } = await (await table()).delete().eq("user_id", userId).eq("session_id", id);
  if (error) throw unavailable();
}
