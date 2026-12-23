import { FABLE_MONTHLY_LIMIT_USD } from "./fable-models";

export type FableRow = {
  fable_usd_microcents?: number | null;
  fable_period?: string | null;
  fable_purchased_usd_microcents?: number | null;
};

export function fableBalance(row: FableRow | null, month: string) {
  const base = FABLE_MONTHLY_LIMIT_USD * 1_000_000;
  const spent = row?.fable_period === month ? Math.max(0, row.fable_usd_microcents ?? 0) : 0;
  const purchased = Math.max(0, row?.fable_purchased_usd_microcents ?? 0);
  // The stored purchase balance already excludes the top-up used this month.
  // Add the remaining balance to the larger of base and recorded usage so
  // the same debit cannot also reduce the user's remaining allowance.
  return { spent, purchased, limit: Math.max(base, spent) + purchased };
}
