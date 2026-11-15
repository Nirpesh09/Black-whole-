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

type PlanRow = { plan?: string | null; status?: string | null; current_period_end?: string | null } | null;

/**
 * The user's effective plan, derived ONLY from the `subscriptions` table
 * (the billing source of truth) — never from `profiles.plan`.
 *
 * Why: `profiles.plan` was writable by the signed-in user (the 3.2
 * Critical hole: any free user could set plan='ultra' from devtools and
 * collect 1000 credits/month + Fable). Migration
 * 20261115000002_profile_plan_freeze.sql revokes UPDATE on the plan
 * column and freezes it in the trigger, but server code must not trust
 * the column regardless, so a future grant/policy regression cannot
 * re-open the hole.
 *
 * Rules:
 * - A subscription row honours its plan only when it is live: status
 *   'active' AND (no expiry recorded OR current_period_end in the
 *   future). An expired row (period in the past) is free.
 * - `current_period_end` NULL means "no expiry recorded": admin grants
 *   (setUserPlan mirrors into subscriptions with status 'active' and no
 *   period) stay honoured.
 * - Legacy rows that stored the plan in `status` itself ('pro' /
 *   'premium' / 'ultra') are honoured as that plan.
 * - Anything else, no row, or a DB error → 'free' (fail closed: a
 *   billing read that fails must never grant a paid plan).
 * - Ultra is granted by a subscriptions row with plan 'ultra' (owner
 *   grants go through ownerSetUserPlan, which MUST mirror into
 *   subscriptions — see the audit status file; until it does,
 *   owner-granted Ultra is not honoured here).
 */
export async function resolveUserPlan(userId: string): Promise<string> {
  try {
    const { data: sub } = await supabaseAdmin
      .from("subscriptions")
      .select("status, plan, current_period_end")
      .eq("user_id", userId)
      .maybeSingle();
    const subRow = sub as PlanRow;
    const plan = (subRow?.plan ?? "").toLowerCase();
    const status = (subRow?.status ?? "").toLowerCase();
    const known = plan === "pro" || plan === "premium" || plan === "ultra";
    const legacyStatusPlan =
      status === "pro" || status === "premium" || status === "ultra" ? status : null;
    if (!known && !legacyStatusPlan) return "free";
    // A live subscription: status 'active', or a legacy row whose status
    // itself names the plan. Anything else (canceled / past_due / free)
    // is not a paid plan.
    if (status !== "active" && !legacyStatusPlan) return "free";
    // Expired: a recorded period in the past ends the plan. A NULL period
    // is an admin/legacy grant with no expiry — honoured.
    const periodEnd = subRow?.current_period_end
      ? new Date(subRow.current_period_end).getTime()
      : null;
    if (periodEnd !== null && Number.isFinite(periodEnd) && periodEnd <= Date.now()) {
      return "free";
    }
    return known ? plan : legacyStatusPlan!;
  } catch (e) {
    console.error("[credits] resolveUserPlan failed, defaulting to free", e);
    return "free";
  }
}

/**
 * Reserve credits for a freshly created run.
 * - "reserved": charged; settle/refund will resolve it at the run's outcome.
 * - "insufficient": the balance genuinely cannot cover the price — the
 *   caller must refuse the run.
 * - "error": the credits backend itself failed (e.g. migration not applied
 *   yet during a rollout). The caller MUST FAIL CLOSED on "error" —
 *   refuse the run with 402/503 — and NEVER proceed uncharged. Failing
 *   open on a credits outage gives the paid product away for free until
 *   someone notices. This function still returns "error" (rather than
 *   throwing) so existing callers keep compiling; the fail-closed
 *   behaviour lives at the call sites (agent-background.ts,
 *   superagent-chat.ts), and every "error" return is logged with the
 *   [credits-fail-open] tag so a credits outage is loud in the logs.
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
      console.error(
        "[credits-fail-open] reserve rpc failed — callers must fail closed (402/503), never proceed uncharged",
        { userId, runId, amount, error },
      );
      return "error";
    }
    return data === true ? "reserved" : "insufficient";
  } catch (e) {
    console.error(
      "[credits-fail-open] reserve threw — callers must fail closed (402/503), never proceed uncharged",
      { userId, runId, amount, error: e },
    );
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
 * send) / "error" (the credits backend failed — the caller MUST FAIL
 * CLOSED on "error" with 402/503 and NEVER let the send proceed
 * uncharged; see reserveRunCredits. Every "error" return is logged with
 * the [credits-fail-open] tag).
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
      console.error(
        "[credits-fail-open] superagent reserve rpc failed — callers must fail closed (402/503), never proceed uncharged",
        { userId, chargeId, amount, error },
      );
      return "error";
    }
    return data === true ? "reserved" : "insufficient";
  } catch (e) {
    console.error(
      "[credits-fail-open] superagent reserve threw — callers must fail closed (402/503), never proceed uncharged",
      { userId, chargeId, amount, error: e },
    );
    return "error";
  }
}

/**
 * Settle a Superagent send's reservation after it completes. Idempotent.
 * Never throws. The RPC serializes settle/refund per charge id with a
 * transaction advisory lock (migration 20261115000002), so a settle
 * racing a refund can no longer double-apply.
 */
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

/**
 * Refund a Superagent send's reservation after it fails. Idempotent.
 * Never throws. The RPC serializes settle/refund per charge id with a
 * transaction advisory lock (migration 20261115000002), so a refund
 * racing a settle can no longer double-apply.
 */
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
