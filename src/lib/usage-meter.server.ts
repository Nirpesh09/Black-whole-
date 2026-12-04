// Usage meter — the step-level half of the credit system.
//
// The reserve step (credits.server.ts) charges for STARTING a run by route
// class. This module charges for what the run actually did: it reads the
// prompt, decides how demanding that request is, then prices the steps the
// agent took (files written, commands run, verify/repair passes, continuation
// rounds) and deducts the difference silently.
//
// Rules:
// - Silent. No chat message, no toast, no stream part. Charges go to the
//   credit ledger only.
// - Idempotent. One charge per (run, step key); the SQL function drops
//   duplicates, so retries and resumes cannot double-charge.
// - Capped. A single run can never bill more than its plan ceiling, so a
//   runaway loop cannot drain an account.
// - Fail-open. Any error is logged and swallowed; metering never breaks a run.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { allotmentForPlan, resolveUserPlan } from "@/lib/credits.server";

export {
  classifyPromptComplexity,
  priceSteps,
  type PromptTier,
  type MeterSteps,
} from "@/lib/usage-pricing";
import {
  classifyPromptComplexity,
  priceSteps,
  type MeterSteps,
} from "@/lib/usage-pricing";

const rpc = supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (
  fn: string,
  args: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;

async function readOwner(runId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("agent_runs")
    .select("user_id")
    .eq("id", runId)
    .maybeSingle();
  return (data as { user_id?: string } | null)?.user_id ?? null;
}

/**
 * Charge one completed run for the work it did. Silent and idempotent.
 * Returns the credits charged (0 when nothing was charged).
 *
 * `reasoningLevel` is the effort the user picked for this run: the meter
 * clamps the charge to that level's cap for the task size, so a Max
 * one-liner can never cost more than 15 in total and a Max big task never
 * more than 115. `alreadyReserved` is the class price the run already paid
 * at creation — the cap is on the TOTAL charge, so the meter only bills
 * what is left under it.
 */
export async function meterRunUsage(input: {
  runId: string;
  userId?: string | null;
  prompt?: string | null;
  steps: MeterSteps;
  reasoningLevel?: string | null;
  alreadyReserved?: number;
}): Promise<number> {
  try {
    const userId = input.userId ?? (await readOwner(input.runId));
    if (!userId) return 0;

    const plan = await resolveUserPlan(userId);
    const { tier, reason } = classifyPromptComplexity(input.prompt ?? "");
    const priced = priceSteps(
      input.steps,
      tier,
      plan,
      input.reasoningLevel ?? "standard",
      input.alreadyReserved ?? 0,
    );
    if (priced.units <= 0) return 0;

    const { data, error } = await rpc("bw_meter_usage", {
      p_user_id: userId,
      p_run_id: input.runId,
      p_step_key: "run-total",
      p_units: priced.units,
      p_reason: `Usage - ${reason}`,
      p_tier: tier,
      p_allotment: allotmentForPlan(plan),
    });
    if (error) {
      console.error("[usage-meter] rpc failed", error.message);
      return 0;
    }
    return typeof data === "number" ? data : 0;
  } catch (e) {
    console.error("[usage-meter] failed", e);
    return 0;
  }
}

/** Metered spend for a user, newest first. Read-only; powers the usage view. */
export async function listMeteredUsage(userId: string, limit = 20) {
  try {
    const { data } = await (supabaseAdmin.from as any)("usage_events")
      .select("run_id, units, charged, reason, tier, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);
    return (data ?? []) as {
      run_id: string | null;
      units: number;
      charged: number;
      reason: string | null;
      tier: string | null;
      created_at: string;
    }[];
  } catch {
    return [];
  }
}
