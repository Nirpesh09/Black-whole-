// Build credits — the TS side of the bw_*_credits RPCs (migration
// 20261021200000_build_credits.sql). One money system for agent runs:
// reserve at creation, settle on success, refund on failure. BYOK runs and
// the platform owner are never charged (the owner is handled inside the
// reserve RPC; BYOK runs never call it).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { PLAN_BUILD_ALLOTMENTS } from "@/lib/plans";
import type { RouteClass } from "@/lib/ai-router.server";

/** Monthly build-credit allotment per plan — defined in plans.ts (single
 *  source of truth, shared with the client). Top-ups never expire. */

export function allotmentForPlan(plan: string): number {
  return PLAN_BUILD_ALLOTMENTS[plan] ?? PLAN_BUILD_ALLOTMENTS.free;
}

/** Model-free ledger reasons, by route class. */
export const CLASS_LEDGER_REASONS: Record<RouteClass, string> = {
  ask: "Question",
  edit: "Edit",
  build: "Build",
  deep: "Deep build",
  game: "Game build",
};

// The bw_* functions arrive with migration 20261021200000 and are not in
// the generated Supabase types yet, so RPC calls go through this alias.
const rpc = supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (
  fn: string,
  args: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;

type PlanRow = { plan?: string | null; status?: string | null } | null;

/** The user's effective plan: profiles.plan wins, subscriptions backs it. */
export async function resolveUserPlan(userId: string): Promise<string> {
  const [{ data: profile }, { data: sub }] = await Promise.all([
    supabaseAdmin.from("profiles").select("plan").eq("id", userId).maybeSingle(),
    supabaseAdmin
      .from("subscriptions")
      .select("status, plan")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  const profilePlan = (profile as PlanRow)?.plan ?? null;
  const subRow = sub as PlanRow;
  // Ultra sits above Premium: a plan value of "ultra" on either row wins
  // over Premium/Pro (Fable's Ultra gate reads this — see hasFableAccess).
  if (profilePlan === "ultra" || subRow?.plan === "ultra") return "ultra";
  if (profilePlan === "premium" || subRow?.plan === "premium") return "premium";
  if (profilePlan === "pro" || subRow?.plan === "pro" || subRow?.status === "pro") {
    return "pro";
  }
  return "free";
}

/**
 * Reserve credits for a freshly created run.
 * - "reserved": charged; settle/refund will resolve it at the run's outcome.
 * - "insufficient": the balance genuinely cannot cover the price — the
 *   caller must refuse the run.
 * - "error": the credits backend itself failed (e.g. migration not applied
 *   yet during a rollout) — the caller FAILS OPEN and lets the run proceed
 *   uncharged rather than breaking every build.
 */
export async function reserveRunCredits(
  userId: string,
  runId: string,
  amount: number,
  reason: string,
): Promise<"reserved" | "insufficient" | "error"> {
  try {
    const plan = await resolveUserPlan(userId);
    const { data, error } = await rpc("bw_reserve_credits", {
      p_user_id: userId,
      p_run_id: runId,
      p_amount: amount,
      p_allotment: allotmentForPlan(plan),
      p_reason: reason,
    });
    if (error) {
      console.error("[credits] reserve rpc failed", error);
      return "error";
    }
    return data === true ? "reserved" : "insufficient";
  } catch (e) {
    console.error("[credits] reserve threw", e);
    return "error";
  }
}

async function runOwner(runId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("agent_runs")
    .select("user_id")
    .eq("id", runId)
    .maybeSingle();
  return (data as { user_id?: string } | null)?.user_id ?? null;
}

/** Settle a run's reservation after it completes. Never throws. */
export async function settleRunCredits(runId: string): Promise<void> {
  try {
    const userId = await runOwner(runId);
    if (!userId) return;
    const { error } = await rpc("bw_settle_credits", {
      p_user_id: userId,
      p_run_id: runId,
    });
    if (error) console.error("[credits] settle rpc failed", error);
  } catch (e) {
    console.error("[credits] settle threw", e);
  }
}

/** Refund a run's reservation after it fails. Idempotent. Never throws. */
export async function refundRunCredits(runId: string): Promise<void> {
  try {
    const userId = await runOwner(runId);
    if (!userId) return;
    const { error } = await rpc("bw_refund_credits", {
      p_user_id: userId,
      p_run_id: runId,
    });
    if (error) console.error("[credits] refund rpc failed", error);
  } catch (e) {
    console.error("[credits] refund threw", e);
  }
}

// ─── Superagent (Auto) sends ────────────────────────────────────────────────
// Superagent sends have no agent_runs row, so the bw_*_credits RPCs cannot
// settle/refund them — bw_refund_credits reads the reserved amount from
// agent_runs.credits_reserved, which does not exist for a Superagent send.
// These wrappers call the separate ledger-based RPCs in migration
// 20261114000000_superagent_credits.sql, which key the reservation to a
// fresh charge id recorded in credit_ledger (kind='reserve', run_id=<charge
// id>) instead of an agent_runs row. The build path is untouched.
//
// Only AUTO sends are charged here: a Fable pick pays Fable credit only
// (recordFableUsage) and never calls these. The owner is exempt inside
// the reserve RPC, same as the build path.

/**
 * Reserve normal credits for one Superagent Auto send. Verdicts mirror
 * reserveRunCredits: "reserved" / "insufficient" (caller must refuse the
 * send) / "error" (caller fails open and lets the send proceed uncharged).
 */
export async function reserveSuperagentCredits(
  userId: string,
  chargeId: string,
  amount: number,
  reason: string,
): Promise<"reserved" | "insufficient" | "error"> {
  try {
    const plan = await resolveUserPlan(userId);
    const { data, error } = await rpc("bw_reserve_superagent_credits", {
      p_user_id: userId,
      p_charge_id: chargeId,
      p_amount: amount,
      p_allotment: allotmentForPlan(plan),
      p_reason: reason,
    });
    if (error) {
      console.error("[credits] superagent reserve rpc failed", error);
      return "error";
    }
    return data === true ? "reserved" : "insufficient";
  } catch (e) {
    console.error("[credits] superagent reserve threw", e);
    return "error";
  }
}

/** Settle a Superagent send's reservation after it completes. Idempotent. Never throws. */
export async function settleSuperagentCredits(userId: string, chargeId: string): Promise<void> {
  try {
    const { error } = await rpc("bw_settle_superagent_credits", {
      p_user_id: userId,
      p_charge_id: chargeId,
    });
    if (error) console.error("[credits] superagent settle rpc failed", error);
  } catch (e) {
    console.error("[credits] superagent settle threw", e);
  }
}

/** Refund a Superagent send's reservation after it fails. Idempotent. Never throws. */
export async function refundSuperagentCredits(userId: string, chargeId: string): Promise<void> {
  try {
    const { error } = await rpc("bw_refund_superagent_credits", {
      p_user_id: userId,
      p_charge_id: chargeId,
    });
    if (error) console.error("[credits] superagent refund rpc failed", error);
  } catch (e) {
    console.error("[credits] superagent refund threw", e);
  }
}

/** Current build-credit balance with the monthly allotment reconciled. */
export async function reconciledBuildBalance(userId: string): Promise<number | null> {
  try {
    const plan = await resolveUserPlan(userId);
    const { data, error } = await rpc("bw_reconcile_build_credits", {
      p_user_id: userId,
      p_allotment: allotmentForPlan(plan),
    });
    if (error) return null;
    return typeof data === "number" ? data : null;
  } catch {
    return null;
  }
}
