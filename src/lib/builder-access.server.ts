import { builderPlan } from "./builder-access";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** userId must come from authenticated context, never the request body. */
export async function builderAccess(userId: string) {
  const [owner, sub] = await Promise.all([
    supabaseAdmin.rpc("is_owner", { _user_id: userId }),
    supabaseAdmin
      .from("subscriptions")
      .select("plan,status,current_period_end")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  const isOwner = owner.data === true;
  const plan = builderPlan(sub.data);
  if (!isOwner && (sub.error || (owner.error && plan === "free")))
    throw new Error("Could not verify your subscription. Retry in a moment.");
  return { plan, isOwner, allowed: isOwner || plan !== "free" };
}
