import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronDown,
  Coins,
  Crown,
  Globe2,
  Server,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import { Spinner } from "@/components/ui/spinner";
import { WarpWordmark } from "@/components/WarpLogo";
import { useCheckout } from "@/hooks/useCheckout";
import { useSubscription } from "@/hooks/useSubscription";
import { Button } from "@/components/ui/button";
import { BuyCredits } from "@/components/premium/BuyCredits";
import { CompetitorPriceCharts } from "@/components/pricing/CompetitorPriceCharts";
import { PlanComparisonCharts } from "@/components/pricing/PlanComparisonCharts";
import { Reveal } from "@/components/pricing/Reveal";
import { CREDIT_PACK, PLAN_BUILD_ALLOTMENTS, WARP_PLANS } from "@/lib/plans";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Black Whole" },
      {
        name: "description",
        content:
          "Black Whole pricing: start free with 25 build credits a month — no API key, no card — go Pro for 300, or Premium for 1,000. Compare every plan, and compare our price with Cursor, Copilot, Windsurf, Claude Code, Replit, Lovable and v0.",
      },
      { property: "og:title", content: "Pricing — Black Whole" },
      {
        property: "og:description",
        content:
          "Free with 25 build credits a month, Pro at ₹799 one-time for 1 month with 300, Premium at ₹1,499 one-time for 1 month with 1,000. Top up credits any time — they never expire.",
      },
      { property: "og:image", content: "https://blackwhole.online/og-image.jpg" },
      { name: "twitter:image", content: "https://blackwhole.online/og-image.jpg" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "https://blackwhole.online/pricing" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/pricing" }],
  }),
  component: PricingPage,
});

/** Billing FAQ — the questions the pricing page actually gets asked. */
const PRICING_FAQ: { q: string; a: string }[] = [
  {
    q: "What is a build credit?",
    a: "Every agent run costs credits by the kind of work: a question or small edit is 1 credit, a new build is 2, and a deep build is 4. If a run fails, its credits come back to you.",
  },
  {
    q: "Do monthly credits roll over?",
    a: "No — the monthly allotment refreshes each cycle. Top-up credits are different: they never expire and are never taken away by the monthly refresh.",
  },
  {
    q: "Can I use my own AI provider key?",
    a: "Yes. Connecting your own provider key is an opt-in under Settings → AI Providers on every plan, including Free.",
  },
  {
    q: "Do plans auto-renew?",
    a: "No. Pro (₹799) and Premium (₹1,499) are one-time payments for 1 month — they never auto-renew. When the month ends, your account drops back to the Free plan. Top-up credits you bought stay on the account.",
  },
  {
    q: "How does publishing work?",
    a: "Every plan publishes to a Black Whole subdomain. Custom-domain publishing is available on paid plans.",
  },
  {
    q: "How do payments work?",
    a: "One-time payments through Razorpay — UPI, cards and netbanking. No auto-renewal, no lock-in, no hidden fees. Top-ups are one-time too and never expire.",
  },
  {
    q: "How is the comparison with other tools calculated?",
    a: "Only the monthly list price of each tool's entry paid tier, read from that vendor's own pricing page and converted to rupees. We do not compare credits, output or features across products, because those units do not mean the same thing in different tools.",
  },
];

function PricingFaq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="mx-auto mt-14 max-w-3xl">
      <h2 className="text-center font-display text-2xl font-bold tracking-tight sm:text-3xl">
        Pricing questions, answered
      </h2>
      <div className="mt-8 space-y-2.5">
        {PRICING_FAQ.map((item, i) => {
          const isOpen = open === i;
          return (
            <div key={item.q} className="studio-panel overflow-hidden rounded-2xl">
              <Button
                type="button"
                onClick={() => setOpen(isOpen ? null : i)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              >
                <span className="text-sm font-semibold sm:text-[15px]">{item.q}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 opacity-60 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                />
              </Button>
              <div
                className={`grid transition-[grid-template-rows] duration-200 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
              >
                <div className="overflow-hidden">
                  <p className="px-5 pb-4 text-sm leading-6 text-muted-foreground">{item.a}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

type PriceView = "monthly" | "credit";

const PRICE_VIEWS: { id: PriceView; label: string }[] = [
  { id: "monthly", label: "Monthly price" },
  { id: "credit", label: "Per 100 credits" },
];

function PriceSwitch({
  value,
  onChange,
}: {
  value: PriceView;
  onChange: (value: PriceView) => void;
}) {
  return (
    <div className="flex justify-center">
      <div
        aria-label="Price view"
        className="relative z-10 mx-auto flex w-fit rounded-full border border-border bg-secondary/60 p-1"
        role="tablist"
      >
        {PRICE_VIEWS.map((view) => (
          <button
            aria-selected={value === view.id}
            className={`relative z-10 h-10 rounded-full px-4 text-sm font-medium transition-colors sm:h-11 sm:px-6 ${
              value === view.id
                ? "text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
            key={view.id}
            onClick={() => onChange(view.id)}
            role="tab"
            type="button"
          >
            {value === view.id && (
              <motion.span
                className="absolute inset-0 rounded-full border border-primary/50 bg-primary shadow-lg shadow-primary/25"
                layoutId="pricing-price-switch"
                transition={{ type: "spring", stiffness: 480, damping: 34 }}
              />
            )}
            <span className="relative">{view.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The three headline rows on each card, taken verbatim from the catalogue. */
const CARD_ROWS: Record<string, { Icon: typeof Coins; text: string }[]> = {
  free: [
    { Icon: Coins, text: "25 build credits every month" },
    { Icon: Globe2, text: "3 websites" },
    { Icon: Server, text: "Publish to a Black Whole subdomain" },
  ],
  pro: [
    { Icon: Coins, text: "300 build credits every month" },
    { Icon: Globe2, text: "Unlimited websites" },
    { Icon: Server, text: "Custom domain" },
  ],
  premium: [
    { Icon: Coins, text: "1,000 build credits every month" },
    { Icon: Server, text: "Deep builds for the hardest work" },
    { Icon: Sparkles, text: "Highest build quality on Black Whole" },
  ],
};

const PLAN_ICONS: Record<string, typeof Coins> = {
  free: ShieldCheck,
  pro: Zap,
  premium: Crown,
};

const rupees = (value: number) => `₹${value.toLocaleString("en-IN")}`;

function PricingPage() {
  const { startCheckout, loading, pending } = useCheckout();
  const { isPro, isPremium, loading: subLoading } = useSubscription();
  const [priceView, setPriceView] = useState<PriceView>("monthly");

  return (
    <main
      className="workspace-root min-h-screen overflow-hidden bg-background px-4 py-6 text-foreground sm:px-6 sm:py-10"
      id="main-content"
    >
      <header className="mx-auto mb-12 flex max-w-5xl items-center justify-between">
        <Link to="/">
          <WarpWordmark />
        </Link>
        <Link
          to="/"
          onClick={(e) => {
            if (typeof window !== "undefined" && window.history.length > 1) {
              e.preventDefault();
              window.history.back();
            }
          }}
          className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm opacity-70 transition hover:opacity-100"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
      </header>

      <div className="relative mx-auto max-w-3xl text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.18em] text-primary">
          <Sparkles className="h-3.5 w-3.5" /> Plans that scale with your build
        </span>
        <h1 className="mt-6 font-display text-4xl font-bold tracking-normal sm:text-6xl">
          Build free. Upgrade for <span className="text-primary">more power.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-muted-foreground">
          Every plan builds on Black Whole — no API key, no card to start. Free includes 25 build
          credits a month; Pro and Premium include more, and top-up credits never expire.
        </p>
      </div>

      <div className="mt-10">
        <Reveal index={0}>
          <PriceSwitch onChange={setPriceView} value={priceView} />
        </Reveal>
      </div>

      <div className="mx-auto mt-8 grid max-w-6xl gap-6 lg:grid-cols-3">
        {WARP_PLANS.map((plan, index) => {
          const premium = plan.id === "premium";
          const active = premium ? isPremium : plan.id === "pro" ? isPro && !isPremium : false;
          const PlanIcon = PLAN_ICONS[plan.id] ?? Sparkles;
          const rows = CARD_ROWS[plan.id] ?? [];
          const shown = new Set(rows.map((row) => row.text));
          const extras = plan.features.filter((feature) => !shown.has(feature));
          const credits = PLAN_BUILD_ALLOTMENTS[plan.id] ?? 0;
          const perHundred = credits > 0 ? Math.round((plan.inr / credits) * 100) : 0;
          const headline = priceView === "monthly" ? plan.inr : perHundred;
          const headlineUnit =
            priceView === "monthly"
              ? plan.id === "free"
                ? "per month, forever"
                : "one-time · 1 month"
              : "per 100 build credits";

          return (
            <Reveal className="h-full" index={index + 1} key={plan.id}>
              <article
                className={`relative flex h-full flex-col overflow-hidden rounded-3xl border p-6 sm:p-7 ${
                  premium
                    ? "border-primary/60 bg-primary/[0.07] shadow-[0_0_60px_-24px_var(--primary)]"
                    : "border-border bg-card/60"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
                    <PlanIcon className="h-4 w-4 text-primary" />
                    {plan.name}
                  </h2>
                  {plan.highlight && (
                    <span className="shrink-0 rounded-full bg-primary px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
                      {plan.highlight}
                    </span>
                  )}
                </div>

                <p className="mt-2 text-sm text-muted-foreground">{plan.tagline}</p>

                <div className="mt-6 flex items-baseline gap-1.5">
                  <motion.span
                    animate={{ opacity: 1, y: 0 }}
                    className="text-4xl font-bold tabular-nums"
                    initial={{ opacity: 0, y: 6 }}
                    key={`${plan.id}-${priceView}`}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {rupees(headline)}
                  </motion.span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{headlineUnit}</p>

                <div className="mt-6">
                  {plan.id === "free" ? (
                    <Link
                      className="block rounded-xl border border-border py-3 text-center font-semibold transition hover:border-primary/40 hover:bg-primary/5"
                      to="/"
                    >
                      Get started free
                    </Link>
                  ) : active ? (
                    <Button
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-secondary py-3 font-semibold text-secondary-foreground"
                      disabled
                    >
                      <Check className="h-4 w-4" /> Active plan
                    </Button>
                  ) : (
                    <>
                      <Button
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-70"
                        disabled={loading || subLoading}
                        onClick={() => startCheckout(premium ? "premium" : "pro")}
                      >
                        {loading && pending === plan.id ? (
                          <>
                            <Spinner className="h-4 w-4 animate-spin" /> Redirecting to payment…
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-4 w-4" /> Get {plan.name}
                          </>
                        )}
                      </Button>
                      <p className="mt-2 text-center text-[11px] text-muted-foreground">
                        One-time payment of {rupees(plan.inr)} · 1 month · does not auto-renew
                      </p>
                    </>
                  )}
                </div>

                <ul className="mt-6 space-y-3">
                  {rows.map((row) => (
                    <li className="flex items-start gap-2.5 text-sm" key={row.text}>
                      <row.Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span>{row.text}</span>
                    </li>
                  ))}
                </ul>

                {extras.length > 0 && (
                  <div className="mt-5 border-t border-border pt-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Also included
                    </p>
                    <ul className="mt-2.5 space-y-2">
                      {extras.map((feature) => (
                        <li
                          className="flex items-start gap-2 text-sm text-muted-foreground"
                          key={feature}
                        >
                          <CheckCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            </Reveal>
          );
        })}
      </div>

      <section className="mx-auto mt-10 max-w-3xl">
        <BuyCredits />
      </section>

      <div className="studio-panel relative mx-auto mt-8 flex max-w-6xl flex-col gap-4 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold">
            Top up build credits — {CREDIT_PACK.credits} for ${CREDIT_PACK.price}
          </p>
          <p className="mt-1 text-sm opacity-65">
            {CREDIT_PACK.perCredit}. Every plan includes a monthly allotment of build credits; top
            up whenever you need more. Topped-up credits never expire and are never taken away by
            the monthly refresh.
          </p>
        </div>
        <Button
          onClick={() => startCheckout("credit_pack")}
          disabled={loading}
          className="flex shrink-0 items-center justify-center gap-2 rounded-xl border border-primary/40 px-5 py-3 font-semibold text-primary transition hover:bg-primary/10 disabled:opacity-70"
        >
          {loading && pending === "credit_pack" ? (
            <Spinner className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Buy build credits
        </Button>
      </div>

      <section className="mx-auto mt-16 max-w-6xl">
        <div className="text-center">
          <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            How our plans compare
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Same catalogue, four ways: credits, rupees, price per credit, and what each plan
            unlocks.
          </p>
        </div>
        <PlanComparisonCharts />
      </section>

      <section className="mx-auto mt-16 max-w-6xl">
        <div className="text-center">
          <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Black Whole against the big coding tools
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            One month of each tool's entry paid tier, at that vendor's own list price. Only price is
            compared — nothing about features or output.
          </p>
        </div>
        <CompetitorPriceCharts />
      </section>

      <PricingFaq />

      <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 opacity-50">
        One-time payments via Razorpay (UPI, cards, netbanking). Plans do not auto-renew. Competitor
        prices are each vendor's published list price for its entry paid monthly tier, converted at
        a fixed rate so the bars can be compared; vendors can change prices, and their own pricing
        pages are the authority.
      </p>
    </main>
  );
}
