import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Check, Sparkles, Loader2, Crown, ShieldCheck, Zap, ChevronDown } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { useCheckout } from "@/hooks/useCheckout";
import { useSubscription } from "@/hooks/useSubscription";
import { BuyCredits } from "@/components/premium/BuyCredits";
import { WARP_PLANS, CREDIT_PACK } from "@/lib/plans";
import { useMe } from "@/hooks/use-me";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Black Whole" },
      {
        name: "description",
        content:
          "Black Whole pricing: start free with 25 build credits a month — no API key, no card — go Pro for 300, or Premium for 1,000. Top up any time; topped-up credits never expire.",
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
            <div
              key={item.q}
              className="studio-panel overflow-hidden rounded-2xl"
            >
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : i)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              >
                <span className="text-sm font-semibold sm:text-[15px]">{item.q}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 opacity-60 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                />
              </button>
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

function PricingPage() {
  const { startCheckout, loading, pending } = useCheckout();
  const { isPro, isPremium, loading: subLoading } = useSubscription();
  const { data: me } = useMe();
  const owner = !!me?.isOwner;

  return (
    <main id="main-content" className="workspace-root min-h-screen overflow-hidden bg-background px-4 py-6 text-foreground sm:px-6 sm:py-10">
      <header className="mx-auto mb-12 flex max-w-5xl items-center justify-between">
        <Link to="/">
          <WarpWordmark />
        </Link>
        <Link
          to="/" onClick={(e) => { if (typeof window !== 'undefined' && window.history.length > 1) { e.preventDefault(); window.history.back(); } }}
          className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm opacity-70 transition hover:opacity-100"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
      </header>

       <div className="relative mx-auto max-w-3xl text-center">
         <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.18em] text-primary"><Sparkles className="h-3.5 w-3.5" /> Plans that scale with your build</span>
         <h1 className="mt-6 font-display text-4xl font-bold tracking-[-.04em] sm:text-6xl">Build free. Upgrade for <span className="text-primary">more power.</span></h1>
         <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-muted-foreground">Every plan builds on Black Whole — no API key, no card to start. Free includes 25 build credits a month; Pro and Premium include more, and top-up credits never expire.</p>
      </div>

      <div className="mx-auto mt-12 grid max-w-6xl gap-6 md:grid-cols-3">
        {WARP_PLANS.map((plan, i) => {
          const premium = plan.id === "premium";
          const active = premium ? isPremium : plan.id === "pro" ? isPro && !isPremium : false;
          return (
            <div
              key={plan.id}
              className={`studio-panel relative flex min-h-[520px] flex-col overflow-hidden rounded-3xl p-7 transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_60px_rgba(0,0,0,.18)] ${premium ? "border-primary/60 shadow-[0_0_70px_rgba(56,217,245,.12)]" : ""}`}
            >
              {plan.highlight && (
                 <span className="absolute right-6 top-6 rounded-full bg-primary px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
                  {plan.highlight}
                </span>
              )}
               <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
                 {premium ? <Crown className="h-4 w-4 text-primary" /> : plan.id === "pro" ? <Zap className="h-4 w-4 text-primary" /> : <ShieldCheck className="h-4 w-4 text-primary" />}
                {plan.name}
              </h2>
              <p className="mt-2 text-4xl font-bold">
                ₹{plan.inr.toLocaleString("en-IN")}
                <span className="text-base font-normal opacity-60">
                  {plan.id === "free" ? "/mo" : " · one-time, 1 month"}
                </span>
              </p>
              <p className="mt-1 text-sm opacity-60">{plan.tagline}</p>
              <ul className="mt-6 space-y-3">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm">
                     <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {f}
                  </li>
                ))}
              </ul>

              {premium && (
                <div className="mt-6">
                  <BuyCredits />
                </div>
              )}

              {plan.id === "free" ? (
                <Link
                  to="/"
                   className="mt-auto block rounded-xl border border-border py-3 text-center font-semibold transition hover:border-primary/40 hover:bg-primary/5"
                >
                  Get started free
                </Link>
              ) : active || (owner && plan.id !== "free") ? (
                <button
                  disabled
                   className="mt-auto flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 font-semibold text-white"
                >
                  <Check className="h-4 w-4" /> {owner ? "Owner access" : "Active plan"}
                </button>
              ) : (
                <>
                  <p className="mt-auto text-center text-xs opacity-60">
                    One-time payment of ₹{plan.inr.toLocaleString("en-IN")} · 1 month · does not
                    auto-renew
                  </p>
                  <button
                    onClick={() => startCheckout(premium ? "premium" : "pro")}
                    disabled={loading || subLoading}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-70"
                  >
                    {loading && pending === plan.id ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Redirecting to payment…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" /> Get {plan.name}
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>

       <div className="studio-panel relative mx-auto mt-8 flex max-w-6xl flex-col gap-4 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold">
            Top up build credits — {CREDIT_PACK.credits} for ${CREDIT_PACK.price}
          </p>
          <p className="mt-1 text-sm opacity-65">
            {CREDIT_PACK.perCredit}. Every plan includes a monthly allotment of build credits;
            top up whenever you need more. Topped-up credits never expire and are never taken
            away by the monthly refresh.
          </p>
        </div>
        <button
          onClick={() => startCheckout("credit_pack")}
          disabled={loading}
           className="flex shrink-0 items-center justify-center gap-2 rounded-xl border border-primary/40 px-5 py-3 font-semibold text-primary transition hover:bg-primary/10 disabled:opacity-70"
        >
          {loading && pending === "credit_pack" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Buy build credits
        </button>
      </div>

      <PricingFaq />

      <p className="mt-10 text-center text-xs opacity-50">
        One-time payments via Razorpay (UPI, cards, netbanking). Plans do not auto-renew.
      </p>
    </main>
  );
}
