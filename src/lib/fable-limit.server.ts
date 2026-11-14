// Fable (Ultra) monthly spend limit — server-only.
//
// Each Ultra user (the Ultra plan, plus staff: owner / super_admin /
// admin) gets $2 of Fable use per calendar month. The OWNER is the one
// exception: the cap never applies to them (isFableAllowed returns true
// regardless of spend — see isFableOwner). Staff who are not the owner
// keep the normal $2 cap. Fable calls are served through the platform Coarena key,
// whose own allowance is $5/day SHARED across all users — so the $2/user
// cap is a per-user fairness limit, not a guarantee that Fable is available:
// when the shared daily allowance runs out, Fable attempts fail and
// the user gets an honest error naming the reset time (see
// markCoarenaExhausted) — a Fable pick NEVER falls back silently to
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
// Fail-open, like the usage meter: any storage error logs and allows the
// run — metering must never break a build.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getCoarenaKey } from "@/lib/ai-gateway.server";
import { unwrapProviderError } from "@/lib/ai-errors";
import { FABLE_MONTHLY_LIMIT_USD } from "@/lib/fable-models";

export const FABLE_MONTHLY_LIMIT_MICROCENTS = FABLE_MONTHLY_LIMIT_USD * 1_000_000;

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
 *  single definition of it server-side. Ultra is profiles.plan ===
 *  "ultra" (via resolveUserPlan, which reads profiles + subscriptions)
 *  OR staff per resolveIdentity's tick (owner / super_admin / admin).
 *  The owner qualifies via staff. Premium and Normal users do not.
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
 *  only the key being configured and the shared daily allowance still
 *  gate them, because those are platform realities, not a per-user cap. */
export async function isFableAllowed(userId: string): Promise<boolean> {
  if (!getCoarenaKey()) return false;
  if (isCoarenaExhaustedToday()) return false;
  if (!(await hasFableAccess(userId))) return false;
  if (await isFableOwner(userId)) return true;
  const [spent, limit] = await Promise.all([
    getFableSpendMicrocents(userId),
    getFableEffectiveLimitMicrocents(userId),
  ]);
  return spent < limit;
}

/**
 * Add purchased Fable credit (fulfilment for a paid Fable pack). The
 * balance never expires and never resets — it adds to the effective
 * allowance of every month until Fable spend above the $2 base draws it
 * down. Returns true when the grant landed; callers log a false return —
 * a paid purchase that does not land is a failed fulfilment.
 */
export async function addFablePurchasedMicrocents(
  userId: string,
  microcents: number,
): Promise<boolean> {
  try {
    const amount = Math.max(0, Math.floor(microcents));
    if (amount <= 0) return false;
    const { data } = await supabaseAdmin
      .from("credits")
      .select("fable_purchased_usd_microcents")
      .eq("user_id", userId)
      .maybeSingle();
    const row = (data ?? null) as FableRow | null;
    const prior = row?.fable_purchased_usd_microcents ?? 0;
    if (!row) {
      const { error } = await supabaseAdmin
        .from("credits")
        .insert({
          user_id: userId,
          fable_purchased_usd_microcents: amount,
        } as never);
      if (error) throw error;
      return true;
    }
    const { error } = await supabaseAdmin
      .from("credits")
      .update({ fable_purchased_usd_microcents: prior + amount } as never)
      .eq("user_id", userId);
    if (error) throw error;
    return true;
  } catch (e) {
    console.error("[fable-limit] purchased grant failed", e);
    return false;
  }
}

/** Record one served Fable call's tokens against the user's monthly limit. Never throws. */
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
    const period = thisMonth();
    const { data } = await supabaseAdmin
      .from("credits")
      .select("fable_usd_microcents, fable_period")
      .eq("user_id", userId)
      .maybeSingle();
    const row = (data ?? null) as FableRow | null;
    if (!row) {
      await supabaseAdmin
        .from("credits")
        .insert({
          user_id: userId,
          fable_usd_microcents: microcents,
          fable_period: period,
        } as never);
      return;
    }
    const prior = (row.fable_period ?? "") === period ? (row.fable_usd_microcents ?? 0) : 0;
    await supabaseAdmin
      .from("credits")
      .update({
        fable_usd_microcents: prior + microcents,
        fable_period: period,
      } as never)
      .eq("user_id", userId);
    // Draw down the purchased balance for the part of this call's cost
    // that sits above the $2 base. Separate best-effort update: if the
    // purchased column does not exist yet (migration not applied), the
    // spend above is still recorded and the cap simply stays at $2.
    const aboveBaseNow = Math.max(0, prior + microcents - FABLE_MONTHLY_LIMIT_MICROCENTS);
    const aboveBaseBefore = Math.max(0, prior - FABLE_MONTHLY_LIMIT_MICROCENTS);
    const drawdown = aboveBaseNow - aboveBaseBefore;
    if (drawdown > 0) {
      try {
        const purchased = await getFablePurchasedMicrocents(userId);
        if (purchased > 0) {
          await supabaseAdmin
            .from("credits")
            .update({
              fable_purchased_usd_microcents: Math.max(0, purchased - drawdown),
            } as never)
            .eq("user_id", userId);
        }
      } catch (e) {
        console.error("[fable-limit] purchased drawdown failed", e);
      }
    }
  } catch (e) {
    console.error("[fable-limit] record failed", e);
  }
}

// ─── Shared-key exhaustion ──────────────────────────────────────────────────
// The Coarena key's $5/day allowance is shared across ALL users. When a
// Fable attempt fails with a payment/quota error, the key is treated as
// exhausted until the next UTC midnight (when Coarena resets). This is
// per-isolate, best-effort state — a cold worker simply re-learns it from
// the next failure — and it only affects the Fable picker display and the
// Fable gate, never the normal Auto route.

let coarenaExhaustedUntil = 0;

function nextUtcMidnight(): number {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
}

export function markCoarenaExhausted(): void {
  coarenaExhaustedUntil = nextUtcMidnight();
}

export function isCoarenaExhaustedToday(): boolean {
  return Date.now() < coarenaExhaustedUntil;
}

/**
 * True when provider failure text reads like the shared Coarena key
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
 * True when a thrown provider error is the shared key running out.
 * Unwraps the AI SDK's RetryError first (see unwrapProviderError):
 * the wrapper's own message carries neither the status nor Coarena's
 * words, so testing the top-level error always misses.
 */
export function fableErrorLooksLikeExhaustion(err: unknown): boolean {
  const { status, text } = unwrapProviderError(err);
  return fableFailureLooksLikeExhaustion(text, status);
}
