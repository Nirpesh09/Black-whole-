import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Some billing RPCs predate the generated Database types. Bind the proxy only
// when an RPC actually runs, so importing a route never opens an admin client.
type BillingRpc = (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

export function billingRpc(name: string, args: Record<string, unknown>) {
  return (supabaseAdmin.rpc as unknown as BillingRpc)(name, args);
}
