// Buyable credit packs — one source of truth for both payment rails.
//
// Two credit types:
//   normal — build credits. 1 credit = 1 build credit, spent by agent runs
//     exactly like the monthly allotment. For Premium AND Ultra users.
//   fable  — Fable-model usage credit. 1 credit = $1 of Fable use, added on
//     top of the $2/month base allowance (see fable-limit.server.ts).
//     ONLY for Ultra users (the Ultra plan, plus staff). Premium users
//     cannot buy Fable credit.
//
// Amount levels (the user's order, stated so a correction is one word):
//   Level 1 is the HIGHEST amount. Level 1 = 10 credits, Level 2 = 5,
//   Level 3 = 2 credits. Default = Level 3 (2 credits).
//
// Prices — reuse existing rates, nothing invented:
//   Normal: the CREDIT_PACK rate, 150 build credits for $5 ($0.0333/credit).
//     USD cents: 2 → 7, 5 → 17, 10 → 33. INR: ₹1/credit, the live Razorpay
//     credit_pack rate (₹299 for 300) → 200 / 500 / 1000 paise.
//   Fable: $1 per credit, so the default 2 credits = $2 and directly
//     matches the $2 monthly Fable allowance. USD cents: 200 / 500 / 1000.
//     INR: ₹90 per credit ($1 ≈ ₹90) → 18000 / 45000 / 90000 paise.
//
// Honest limitation, stated here and in the docs: Stripe (the legacy
// fallback rail, used only when Razorpay is unconfigured) rejects charges
// under $0.50, so the Normal 2/5/10 packs ($0.07/$0.17/$0.33) cannot go
// through Stripe — Razorpay is the working rail for them and its own error
// is what a Stripe-only attempt would surface. Fable packs ($2/$5/$10)
// work on both rails. Nothing here rounds a price up silently.
//
// Client-safe: pure constants, no server code, no key material.
export type CreditKind = "normal" | "fable";

/** Level 1 is the highest amount; Level 3 (2 credits) is the default. */
export type CreditLevel = 1 | 2 | 3;

export const CREDIT_LEVELS: { level: CreditLevel; credits: number; label: string }[] = [
  { level: 1, credits: 10, label: "Level 1" },
  { level: 2, credits: 5, label: "Level 2" },
  { level: 3, credits: 2, label: "Level 3" },
];

export const DEFAULT_CREDIT_LEVEL: CreditLevel = 3;

export function creditsForLevel(level: CreditLevel): number {
  return level === 1 ? 10 : level === 2 ? 5 : 2;
}

export type CreditPackId =
  | "normal_2"
  | "normal_5"
  | "normal_10"
  | "fable_2"
  | "fable_5"
  | "fable_10";

export type CreditPack = {
  id: CreditPackId;
  kind: CreditKind;
  /** Number of credits in the pack. */
  credits: number;
  /** Price in USD cents (Stripe). */
  usdCents: number;
  /** Price in INR paise (Razorpay). */
  inrPaise: number;
  /** Short label, e.g. "2 Normal credits". */
  label: string;
  /** What the buyer gets, in one plain line. */
  blurb: string;
};

function usdLabel(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export const CREDIT_PACKS: Record<CreditPackId, CreditPack> = {
  normal_2: {
    id: "normal_2",
    kind: "normal",
    credits: 2,
    usdCents: 7,
    inrPaise: 200,
    label: "2 Normal credits",
    blurb: "2 build credits — questions, edits and builds, like your monthly allotment.",
  },
  normal_5: {
    id: "normal_5",
    kind: "normal",
    credits: 5,
    usdCents: 17,
    inrPaise: 500,
    label: "5 Normal credits",
    blurb: "5 build credits — questions, edits and builds, like your monthly allotment.",
  },
  normal_10: {
    id: "normal_10",
    kind: "normal",
    credits: 10,
    usdCents: 33,
    inrPaise: 1000,
    label: "10 Normal credits",
    blurb: "10 build credits — questions, edits and builds, like your monthly allotment.",
  },
  fable_2: {
    id: "fable_2",
    kind: "fable",
    credits: 2,
    usdCents: 200,
    inrPaise: 18000,
    label: "2 Fable credits",
    blurb: "$2 of Fable use (Fable 5, 5.1 or 5.2) — on top of your $2 monthly allowance.",
  },
  fable_5: {
    id: "fable_5",
    kind: "fable",
    credits: 5,
    usdCents: 500,
    inrPaise: 45000,
    label: "5 Fable credits",
    blurb: "$5 of Fable use (Fable 5, 5.1 or 5.2) — on top of your $2 monthly allowance.",
  },
  fable_10: {
    id: "fable_10",
    kind: "fable",
    credits: 10,
    usdCents: 1000,
    inrPaise: 90000,
    label: "10 Fable credits",
    blurb: "$10 of Fable use (Fable 5, 5.1 or 5.2) — on top of your $2 monthly allowance.",
  },
};

export function packIdFor(kind: CreditKind, level: CreditLevel): CreditPackId {
  const n = creditsForLevel(level);
  return `${kind}_${n}` as CreditPackId;
}

export function packPriceLabel(pack: CreditPack): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(pack.inrPaise / 100);
}

export function isCreditPackId(value: unknown): value is CreditPackId {
  return (
    value === "normal_2" ||
    value === "normal_5" ||
    value === "normal_10" ||
    value === "fable_2" ||
    value === "fable_5" ||
    value === "fable_10"
  );
}
