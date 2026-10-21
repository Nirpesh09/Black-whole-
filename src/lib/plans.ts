/**
 * Black Whole subscription catalogue.
 *
 * Three tiers now exist:
 *   free    — build with your own connected provider key.
 *   pro     — $9/mo, Black Whole-hosted building.
 *   premium — $14/mo, everything in Pro plus deep-reasoning runs (the most
 *             capable reasoning Black Whole can run).
 *
 * Deep-reasoning runs sit on a separate, small monthly allowance ("ultra
 * credits") because each run is far more expensive than a normal build.
 * Premium members get 2 per month and can buy more on demand.
 */

export type PlanId = "free" | "pro" | "premium";

export type WarpPlan = {
  id: PlanId;
  name: string;
  price: number;
  /** Stripe-facing amount in cents. */
  amount: number;
  tagline: string;
  features: string[];
  highlight?: string;
};

/** Ultra runs included with Premium every month. */
export const ULTRA_MONTHLY_CREDITS = 2;

/** On-demand top-up: 3 extra Ultra runs for $5. */
export const ULTRA_PACK = {
  credits: 3,
  price: 5,
  amount: 500,
  /** Shown to the user so the per-run price is never hidden. */
  perCredit: "$1.67 per run",
};

export const WARP_PLANS: WarpPlan[] = [
  {
    id: "free",
    name: "Free",
    price: 0,
    amount: 0,
    tagline: "Build with your own API key.",
    features: [
      "3 websites",
      "Connect your own provider key",
      "AI plan & build",
      "Publish to a Black Whole subdomain",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: 9,
    amount: 900,
    tagline: "Everything you need to ship for real.",
    highlight: "Most popular",
    features: [
      "Unlimited websites",
      "Faster, higher-capacity hosted builds",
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
    tagline: "The most powerful reasoning Black Whole can run.",
    highlight: "Most powerful",
    features: [
      "Everything in Pro",
      `Deep-reasoning runs — ${ULTRA_MONTHLY_CREDITS} every month`,
      "Frontier-class reasoning on the hardest builds",
      "Buy extra deep-reasoning runs any time",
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
