// Server-only monetary guard. Existing customer credit balances are untouched.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const rpc = supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (
  name: string, args: Record<string, unknown>
) => Promise<{ data: unknown; error: { message: string } | null }>;

function checkMicros(value: number, minimum: number): void {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new Error("Invalid monetary cost (USD microdollars)");
  }
}

export type CostReservation = {
  operationId: string;
  userId: string; // Must come from authenticated server context.
  provider: string;
  model: string;
  maxCostMicros: number; // Conservative upper bound including all fees.
};

/**
 * Only "reserved" authorizes a provider attempt. Never retry the same ID.
 * RPC errors and missing budgets deny new spending (fail closed).
 */
export async function reservePlatformCost(input: CostReservation): Promise<
  "reserved" | "duplicate" | "unconfigured" | "budget_exceeded"
> {
  checkMicros(input.maxCostMicros, 1);
  const { data, error } = await rpc("bw_reserve_cost", {
    p_id: input.operationId,
    p_user_id: input.userId,
    p_provider: input.provider,
    p_model: input.model,
    p_estimate_micros: input.maxCostMicros,
  });
  if (error) throw new Error("Cost reservation unavailable");
  if (data === "reserved" || data === "duplicate" ||
      data === "unconfigured" || data === "budget_exceeded") return data;
  throw new Error("Unexpected cost reservation response");
}

/** Settle only with confirmed cost. Unknown failures stay reserved. */
export async function settlePlatformCost(operationId: string, actualMicros: number): Promise<
  "settled" | "duplicate"
> {
  checkMicros(actualMicros, 0);
  const { data, error } = await rpc("bw_settle_cost", {
    p_id: operationId,
    p_actual_micros: actualMicros,
  });
  if (error || (data !== "settled" && data !== "duplicate")) {
    throw new Error("Cost reconciliation required");
  }
  return data;
}
