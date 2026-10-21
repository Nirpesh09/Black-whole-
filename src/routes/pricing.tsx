import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Check, Sparkles, Loader2, Crown, ShieldCheck, Zap } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { useCheckout } from "@/hooks/useCheckout";
import { useSubscription } from "@/hooks/useSubscription";
import { WARP_PLANS, ULTRA_PACK, ULTRA_MONTHLY_CREDITS } from "@/lib/plans";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Black Whole" },
      {
        name: "description",
        content:
          "Black Whole pricing: start free with your own API key, go Pro for unlimited hosted building, or Premium for the deepest reasoning Black Whole offers.",
      },
      { property: "og:title", content: "Pricing — Black Whole" },
      {
        property: "og:description",
        content:
          "Free, Pro at $9/mo and Premium at $14/mo with deep-reasoning runs. Buy extra deep-reasoning runs any time.",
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

function PricingPage() {
  const { startCheckout, loading, pending } = useCheckout();
  const { isPro, isPremium, loading: subLoading } = useSubscription();

  return (
    <main id="main-content" className="workspace-root min-h-screen overflow-hidden bg-background px-4 py-6 text-foreground sm:px-6 sm:py-10">
      <div className="pointer-events-none fixed inset-0 studio-grid opacity-60" />
      <div className="pointer-events-none fixed left-1/2 top-0 h-[520px] w-[800px] -translate-x-1/2 rounded-full bg-primary/10 blur-[150px]" />
      <header className="mx-auto mb-12 flex max-w-5xl items-center justify-between">
        <Link to="/">
          <WarpWordmark />
        </Link>
        <Link
          to="/"
          className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm opacity-70 transition hover:opacity-100"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
      </header>

       <div className="relative mx-auto max-w-3xl text-center">
         <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.18em] text-primary"><Sparkles className="h-3.5 w-3.5" /> Plans that scale with your build</span>
         <h1 className="mt-6 font-display text-4xl font-bold tracking-[-.04em] sm:text-6xl">Build free. Upgrade for <span className="text-primary">more power.</span></h1>
         <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-muted-foreground">No fake balances and no hidden claims. Free uses your provider key; paid plans unlock Black Whole-hosted building.</p>
      </div>

      <div className="mx-auto mt-12 grid max-w-6xl gap-6 md:grid-cols-3">
        {WARP_PLANS.map((plan, i) => {
          const premium = plan.id === "premium";
          const active = premium ? isPremium : plan.id === "pro" ? isPro && !isPremium : false;
          return (
            <div
              key={plan.id}
              className={`studio-panel relative flex min-h-[520px] flex-col overflow-hidden rounded-3xl p-7 ${premium ? "border-primary/60 shadow-[0_0_70px_rgba(56,217,245,.12)]" : ""}`}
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
                ${plan.price}
                <span className="text-base font-normal opacity-60">/mo</span>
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

              {plan.id === "free" ? (
                <Link
                  to="/"
                   className="mt-auto block rounded-xl border border-border py-3 text-center font-semibold transition hover:border-primary/40 hover:bg-primary/5"
                >
                  Get started free
                </Link>
              ) : active ? (
                <button
                  disabled
                   className="mt-auto flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 font-semibold text-white"
                >
                  <Check className="h-4 w-4" /> Active plan
                </button>
              ) : (
                <button
                  onClick={() => startCheckout(premium ? "premium" : "pro")}
                  disabled={loading || subLoading}
                   className="mt-auto flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-70"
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
              )}
            </div>
          );
        })}
      </div>

       <div className="studio-panel relative mx-auto mt-8 flex max-w-6xl flex-col gap-4 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold">
            Extra deep-reasoning runs — {ULTRA_PACK.credits} for ${ULTRA_PACK.price}
          </p>
          <p className="mt-1 text-sm opacity-65">
            {ULTRA_PACK.perCredit}. Premium includes {ULTRA_MONTHLY_CREDITS} deep-reasoning runs each month; buy more
            whenever you need them. Deep-reasoning runs are the only metered resource — standard builds are included.
          </p>
        </div>
        <button
          onClick={() => startCheckout("ultra_pack")}
          disabled={loading}
           className="flex shrink-0 items-center justify-center gap-2 rounded-xl border border-primary/40 px-5 py-3 font-semibold text-primary transition hover:bg-primary/10 disabled:opacity-70"
        >
          {loading && pending === "ultra_pack" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Buy deep-reasoning runs
        </button>
      </div>

      <p className="mt-6 text-center text-xs opacity-50">
        Cancel anytime. Payments secured by Stripe.
      </p>
    </main>
  );
}
