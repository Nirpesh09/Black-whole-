// Fable (Ultra) monthly spend limit — server-only.
//
// Each Ultra user (Premium plan, plus the owner) gets $2 of Fable use per
// calendar month. Fable calls are served through the platform Coarena key,
// whose own allowance is $5/day SHARED across all users — so the $2/user
// cap is a per-user fairness limit, not a guarantee that Fable is available:
// when the shared daily allowance runs out, Fable attempts fail and the
// agent falls back silently to Auto (see markCoarenaExhausted).
//
// Spend is tracked in the `credits` table (fable_usd_microcents +
// fable_period, migration 20261111000000_fable_spend.sql), following the
// ultra_balance / ultra_period pattern in premium.functions.ts.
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

/** True when the user may still use Fable this month (key configured + under the cap). */
export async function isFableAllowed(userId: string): Promise<boolean> {
  if (!getCoarenaKey()) return false;
  if (isCoarenaExhaustedToday()) return false;
  const spent = await getFableSpendMicrocents(userId);
  return spent < FABLE_MONTHLY_LIMIT_MICROCENTS;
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

/** True when a provider error reads like the shared key running out (402 / quota / rate limit). */
export function fableFailureLooksLikeExhaustion(raw: string): boolean {
  return /402|payment_required|insufficient|quota|rate.?limit|429|exceeded/i.test(raw ?? "");
}
