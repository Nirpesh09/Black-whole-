/**
 * Black Whole subscription catalogue.
 *
 * Every plan builds on Black Whole's own capacity — no API key needed.
 * Runs are charged in build credits, priced by the kind of work (a question
 * or small edit costs 1, a new build 2, a deep build 4); each plan includes
 * a monthly credit allotment and anyone can top up. Connecting your own
 * provider key stays available as an opt-in under Settings → AI Providers.
 *   free    — 25 build credits a month.
 *   pro     — ₹799 per month (card renewal, or one-month UPI purchase), 300 build credits a month.
 *   premium — ₹1,499 per month (card renewal, or one-month UPI purchase), 1,000 build credits a month.
 *   ultra   — above Premium; Fable models (Fable 5 / 5.1 / 5.2) in the
 *             prompt bar, about $2 of Fable use a month. The Ultra plan
 *             has no catalogue entry yet (no price set) — it is granted
 *             by plan value ("ultra") or staff, not sold here.
 *
 * Prices: `inr` is what the pay button actually charges (Razorpay, one-time
 * INR, audit 7.6). `price`/`amount` are the legacy USD Stripe-fallback
 * amounts, kept only because the Stripe fallback rail still bills in USD —
 * never show them as the price. The Razorpay catalogue in
 * razorpay.server.ts is the server-side source of truth; keep `inr` in
 * sync with it (pro ₹799, premium ₹1,499).
 */

export type PlanId = "free" | "pro" | "premium" | "ultra";

export type WarpPlan = {
  id: PlanId;
  name: string;
  price: number;
  /** Stripe-facing amount in cents. */
  amount: number;
  /** True price in whole rupees (Razorpay one-time charge). Shown to users. */
  inr: number;
  /** True price in INR paise (matches RAZORPAY_CATALOGUE). */
  inrPaise: number;
  tagline: string;
  features: string[];
  highlight?: string;
};

/** Monthly build-credit allotment per plan (single source of truth —
 *  credits.server.ts enforces these numbers). Ultra has no priced
 *  allotment of its own yet, so it keeps at least Premium's — Ultra is
 *  above Premium by definition, never below it. */
export const PLAN_BUILD_ALLOTMENTS: Record<string, number> = {
  free: 25,
  pro: 300,
  premium: 1000,
  ultra: 1000,
};

/** Ultra runs included with Premium every month. */
export const ULTRA_MONTHLY_CREDITS = 2;

/** On-demand top-up: 3 extra Ultra runs for $5. (Legacy — the Ultra
 *  allowance it feeds was retired in the redesign; kept for the webhook's
 *  historical fulfillment path.) */
export const ULTRA_PACK = {
  credits: 3,
  price: 5,
  amount: 500,
  /** Shown to the user so the per-run price is never hidden. */
  perCredit: "$1.67 per run",
};

/** On-demand top-up: 150 build credits for $5. Top-ups never expire and
 *  are never clawed back by the monthly allotment. */
export const CREDIT_PACK = {
  credits: 150,
  price: 5,
  amount: 500,
  perCredit: "$0.03 per credit",
};

export const WARP_PLANS: WarpPlan[] = [
  {
    id: "free",
    name: "Free",
    price: 0,
    amount: 0,
    inr: 0,
    inrPaise: 0,
    tagline: "Start building — no API key, no card.",
    features: [
      "25 build credits every month",
      "3 websites",
      "AI plan & build",
      "Publish to a Black Whole subdomain",
      "Optionally build on your own provider key",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: 9,
    amount: 900,
    inr: 799,
    inrPaise: 79_900,
    tagline: "Everything you need to ship for real.",
    highlight: "Most popular",
    features: [
      "300 build credits every month",
      "Unlimited websites",
      "Black Whole Agent + Superagent",
      "Custom domain",
      "Analytics dashboard",
      "Priority support",
    ],
  },
  {
    id: "premium",
    name: "Premium",
    price: 14,
    amount: 1400,
    inr: 1499,
    inrPaise: 149_900,
    tagline: "The most building capacity Black Whole offers.",
    highlight: "Most powerful",
    features: [
      "Everything in Pro",
      "1,000 build credits every month",
      "Deep builds for the hardest work",
      "Top up credits any time — they never expire",
      "Buy extra Normal credits — 2, 5 or 10 at a time",
      "Highest build quality on Black Whole",
      "Priority support",
    ],
  },
];

export function planById(id?: string | null): WarpPlan {
  return WARP_PLANS.find((p) => p.id === id) ?? WARP_PLANS[0]!;
}

export function isPremiumPlan(plan?: string | null): boolean {
  return plan === "premium";
}
