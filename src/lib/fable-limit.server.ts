// Fable (Ultra) monthly spend limit — server-only.
//
// Each Ultra user (the Ultra plan, plus staff: owner / super_admin /
// admin) gets $2 of Fable use per calendar month. The OWNER is the one
// exception: the cap never applies to them (isFableAllowed returns true
// regardless of spend — see isFableOwner). Staff who are not the owner
// keep the normal $2 cap. Fable calls are served through the platform
// Coarena key pool — $5/day PER KEY, pooled ($10/day with 2 keys) — so
// the $2/user cap is a per-user fairness limit, not a guarantee that
// Fable is available: when every key's daily allowance runs out, Fable
// attempts fail and the user gets an honest error naming the reset time
// (see markCoarenaExhausted) — a Fable pick NEVER falls back silently to
// Auto.
//
// Spend is tracked in the `credits` table (fable_usd_microcents +
// fable_period, migration 20261111000000_fable_spend.sql), following the
// ultra_balance / ultra_period pattern in premium.functions.ts.
//
// Purchased Fable credit (migration 20261111000001_fable_purchased.sql)
// lives in the same row as fable_purchased_usd_microcents: a persistent
// balance in micro-dollars that NEVER expires and never resets. Each month
// the user's effective allowance is the $2 base PLUS whatever purchased
// balance remains; spend above the $2 base draws the purchased balance
// down, spend within the base does not touch it. So a user who buys $2 of
// Fable credit has a $4 cap that month, and any of the purchased $2 they
// do not use survives into later months until Fable spend above the base
// consumes it.
//
// The dollar figure is an ESTIMATE, not Coarena's own billing: Coarena's
// chat responses report tokens, not dollars. The rate below is derived
// from the live test on 2026-11-11 (22 prompt + 4 completion tokens cost
// $0.000336 → $0.0129 per 1k tokens blended) and rounded UP to $0.015 per
// 1k tokens, so the cap trips slightly early rather than late. The docs
// say "about $2" for exactly this reason.
//
// Fail-open / fail-closed, split by stage (audit 3.4): the GATE
// (isFableAllowed) fails CLOSED — a metering read that errors denies
// Fable rather than granting a paid model on an error. The RECORDING
// (recordFableUsage) happens after the call was already served, so there
// is nothing to refuse — it logs loudly ([fable-limit] record failed)
// so an unmetered run is visible. Spend updates are a single atomic
// statement in the bw_fable_* RPCs (migration
// 20261115000002_profile_plan_freeze.sql): concurrent sends can neither
// lose charges nor jointly overshoot the cap, and the cap itself is
// enforced inside the same statement.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  getCoarenaKey,
  getCoarenaKeyCount,
  availableCoarenaKeyIndices,
  markCoarenaKeyExhausted,
} from "@/lib/ai-gateway.server";
import { unwrapProviderError } from "@/lib/ai-errors";
import { FABLE_MONTHLY_LIMIT_USD } from "@/lib/fable-models";

export const FABLE_MONTHLY_LIMIT_MICROCENTS = FABLE_MONTHLY_LIMIT_USD * 1_000_000;

// The bw_fable_* functions arrive with migration
// 20261115000002_profile_plan_freeze.sql and are not in the generated
// Supabase types yet, so RPC calls go through this alias.
const rpc = supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (
  fn: string,
  args: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;

/** Estimated blended Coarena cost, USD per 1k tokens (see header). */
export const FABLE_USD_PER_1K_TOKENS = 0.015;

function thisMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

type FableRow = {
  fable_usd_microcents?: number | null;
  fable_period?: string | null;
  fable_purchased_usd_microcents?: number | null;
};

/** Micro-dollars of Fable use this calendar month (0 when the period rolled over). */
export async function getFableSpendMicrocents(userId: string): Promise<number> {
  try {
    const { data } = await supabaseAdmin
      .from("credits")
      .select("fable_usd_microcents, fable_period")
      .eq("user_id", userId)
      .maybeSingle();
    const row = (data ?? null) as FableRow | null;
    if (!row || (row.fable_period ?? "") !== thisMonth()) return 0;
    return row.fable_usd_microcents ?? 0;
  } catch (e) {
    console.error("[fable-limit] spend read failed", e);
    return 0;
  }
}

/** Remaining purchased Fable balance in micro-dollars (0 when the
 *  migration has not run yet, the row is missing, or storage fails). */
export async function getFablePurchasedMicrocents(userId: string): Promise<number> {
  try {
    const { data } = await supabaseAdmin
      .from("credits")
      .select("fable_purchased_usd_microcents")
      .eq("user_id", userId)
      .maybeSingle();
    const row = (data ?? null) as FableRow | null;
    return Math.max(0, row?.fable_purchased_usd_microcents ?? 0);
  } catch (e) {
    console.error("[fable-limit] purchased read failed", e);
    return 0;
  }
}

/** Effective Fable allowance this month in micro-dollars: the $2 base
 *  plus whatever purchased balance remains. */
export async function getFableEffectiveLimitMicrocents(userId: string): Promise<number> {
  const purchased = await getFablePurchasedMicrocents(userId);
  return FABLE_MONTHLY_LIMIT_MICROCENTS + purchased;
}

/** True when the user may use Fable at all — the Ultra gate, and the
 *  single definition of it server-side. Ultra is a subscriptions-derived
 *  plan of "ultra" (via resolveUserPlan, which reads subscriptions only
 *  — never profiles.plan) OR staff per resolveIdentity's tick (owner /
 *  super_admin / admin). The owner qualifies via staff. Premium and
 *  Normal users do not.
 *  Fail-closed: an identity read that errors denies Fable (the send
 *  still runs, on Auto) rather than granting a paid model on an error. */
export async function hasFableAccess(userId: string): Promise<boolean> {
  try {
    const { resolveIdentity } = await import("@/lib/identity.server");
    const identity = await resolveIdentity(userId);
    if (!identity) return false;
    const tick = identity.tick ?? null;
    return (
      identity.plan === "ultra" ||
      tick === "owner" ||
      tick === "super_admin" ||
      tick === "admin"
    );
  } catch (e) {
    console.error("[fable-limit] fable access check failed", e);
    return false;
  }
}

/** True when the user is the owner — profiles.is_owner / staff_tier
 *  "owner" / platform_owners, via the same resolveIdentity check the
 *  access gate already uses. The owner is the only user with unlimited
 *  Fable: the $2 monthly cap never applies to them. Staff who are not
 *  the owner keep the normal cap. */
export async function isFableOwner(userId: string): Promise<boolean> {
  try {
    const { resolveIdentity } = await import("@/lib/identity.server");
    const identity = await resolveIdentity(userId);
    return identity?.tick === "owner";
  } catch (e) {
    console.error("[fable-limit] owner check failed", e);
    return false;
  }
}

/** True when the user may still use Fable this month (Ultra access + key
 *  configured + under the cap). The owner bypasses the cap entirely —
 *  only a key being configured and an available daily allowance still
 *  gate them, because those are platform realities, not a per-user cap.
 *  The spend-vs-allowance check is one atomic RPC read
 *  (bw_fable_allowed): the old code read spend and limit in two
 *  queries, so a purchase landing between them could admit a send over
 *  the cap. Fail-closed: a metering read that errors denies Fable.
 *  (Deploy order: apply migration 20261115000002 before publishing, or
 *  the missing RPC denies all Fable until it lands.) */
export async function isFableAllowed(userId: string): Promise<boolean> {
  if (!getCoarenaKey()) return false;
  if (isCoarenaExhaustedToday()) return false;
  if (!(await hasFableAccess(userId))) return false;
  if (await isFableOwner(userId)) return true;
  try {
    const { data, error } = await rpc("bw_fable_allowed", {
      p_user_id: userId,
      p_period: thisMonth(),
    });
    if (error) throw error;
    return data === true;
  } catch (e) {
    console.error("[fable-limit] allowed check failed, denying Fable", e);
    return false;
  }
}

/**
 * Add purchased Fable credit (fulfilment for a paid Fable pack). The
 * balance never expires and never resets — it adds to the effective
 * allowance of every month until Fable spend above the $2 base draws it
 * down. Atomic: a single upsert (bw_fable_add_purchased) — the old
 * read-modify-write could lose a grant when two fulfilments raced.
 * Returns true when the grant landed; callers log a false return —
 * a paid purchase that does not land is a failed fulfilment.
 */
export async function addFablePurchasedMicrocents(
  userId: string,
  microcents: number,
): Promise<boolean> {
  try {
    const amount = Math.max(0, Math.floor(microcents));
    if (amount <= 0) return false;
    const { error } = await rpc("bw_fable_add_purchased", {
      p_user_id: userId,
      p_microcents: amount,
    });
    if (error) throw error;
    return true;
  } catch (e) {
    console.error("[fable-limit] purchased grant failed", e);
    return false;
  }
}

/**
 * Record one served Fable call's tokens against the user's monthly
 * limit. Never throws. Atomic: a single RPC
 * (bw_fable_record_usage) adds the spend, enforces the effective cap
 * (base $2 + purchased balance) in the same statement, and draws the
 * purchased balance down for the part above the base — the old
 * read-modify-write (plus a separate drawdown update) could lose
 * charges and let concurrent sends jointly overshoot the cap. The
 * spend is capped at the effective allowance as recorded: a send that
 * pushes past the cap is recorded AT the cap, and the next gate check
 * denies further Fable. A metering failure logs loudly — the call was
 * already served, so there is nothing to refuse, but an unmetered run
 * must be visible.
 */
export async function recordFableUsage(
  userId: string,
  inputTokens: number,
  outputTokens: number,
): Promise<void> {
  try {
    const tokens = Math.max(0, Math.floor(inputTokens) + Math.floor(outputTokens));
    if (tokens <= 0) return;
    const microcents = Math.round((tokens / 1000) * FABLE_USD_PER_1K_TOKENS * 1_000_000);
    if (microcents <= 0) return;
    const { error } = await rpc("bw_fable_record_usage", {
      p_user_id: userId,
      p_microcents: microcents,
      p_period: thisMonth(),
    });
    if (error) throw error;
  } catch (e) {
    console.error("[fable-limit] record failed — Fable usage went unmetered", e);
  }
}

// ─── Per-key daily exhaustion ───────────────────────────────────────────────
// Each Coarena key has its own $5/day allowance, resetting at 00:00 UTC
// (05:30 IST). The per-key state lives in ai-gateway.server.ts (next to
// the pool); these wrappers keep the names existing callers use, now
// pool-aware: marking marks ONE key, and "exhausted today" means NO key
// can serve. A cold worker re-learns a key's exhaustion from the next
// failure — the state is per-isolate and best-effort, and it only
// affects the Fable picker display and the Fable gate, never the normal
// Auto route.

/**
 * Mark one pool key exhausted until its next UTC-midnight reset. Pass
 * the key index the failed attempt actually used; no-arg marks key #1
 * (index 0) — the legacy single-key call.
 */
export function markCoarenaExhausted(keyIndex = 0): void {
  markCoarenaKeyExhausted(keyIndex);
}

/**
 * True when NO Coarena key can serve right now — every configured key
 * is exhausted for today. False when no key is configured at all (that
 * is the gate's "key" reason, not exhaustion) and false while any key
 * is still available.
 */
export function isCoarenaExhaustedToday(): boolean {
  return getCoarenaKeyCount() > 0 && availableCoarenaKeyIndices().length === 0;
}

/**
 * True when provider failure text reads like one Coarena pool key
 * running out. Matched against Coarena's REAL messages, verified live
 * 2026-11-14: HTTP 429 `insufficient_quota`, "Daily free limit reached:
 * $5.00 of model usage today. It resets at 00:00 UTC".
 *
 * `raw` is raw provider text (a response body or an unwrapped error
 * message) — NOT a describeAiError message, which is already
 * genericised and carries none of these words. Prefer
 * fableErrorLooksLikeExhaustion(err), which unwraps first.
 */
export function fableFailureLooksLikeExhaustion(raw: string, status?: number): boolean {
  const text = String(raw ?? "");
  if (
    /daily free limit|free limit reached|insufficient_quota|quota[ _]?exceeded|payment_required|limit reached|usage limit/i.test(
      text,
    )
  ) {
    return true;
  }
  // A bare 429 with quota/limit language is exhaustion; a bare 429
  // alone (rate limit) is not — it clears by waiting, not at reset.
  if (status === 429 && /quota|limit|exhausted|insufficient/i.test(text)) return true;
  return false;
}

/**
 * True when a thrown provider error is one pool key running out.
 * Unwraps the AI SDK's RetryError first (see unwrapProviderError):
 * the wrapper's own message carries neither the status nor Coarena's
 * words, so testing the top-level error always misses.
 */
export function fableErrorLooksLikeExhaustion(err: unknown): boolean {
  const { status, text } = unwrapProviderError(err);
  return fableFailureLooksLikeExhaustion(text, status);
}
