import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowLeft, Check, Sparkles, Loader2, Crown } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { useCheckout } from "@/hooks/useCheckout";
import { useSubscription } from "@/hooks/useSubscription";
import { WARP_PLANS, ULTRA_PACK, ULTRA_MONTHLY_CREDITS } from "@/lib/plans";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Warp" },
      {
        name: "description",
        content:
          "Warp pricing: start free with your own API key, go Pro for Warp's build models, or Premium for Ultra — the most capable reasoning model on Warp.",
      },
      { property: "og:title", content: "Pricing — Warp" },
      {
        property: "og:description",
        content:
          "Free, Pro at $9/mo and Premium at $14/mo with Ultra reasoning runs. Buy extra Ultra runs any time.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "https://warpai.lovable.app/pricing" },
    ],
    links: [{ rel: "canonical", href: "https://warpai.lovable.app/pricing" }],
  }),
  component: PricingPage,
});

function PricingPage() {
  const { startCheckout, loading, pending } = useCheckout();
  const { isPro, isPremium, loading: subLoading } = useSubscription();

  return (
    <main
      id="main-content"
      className="min-h-screen px-6 py-10"
      style={{ background: "#0f0f1a", color: "#e2e8f0" }}
    >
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

      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-4xl font-bold tracking-tight">Simple, honest pricing</h1>
        <p className="mt-3 text-lg opacity-70">
          Warp your idea into a website — in seconds. Start free, upgrade when you're ready.
        </p>
      </div>

      <div className="mx-auto mt-12 grid max-w-6xl gap-6 md:grid-cols-3">
        {WARP_PLANS.map((plan, i) => {
          const premium = plan.id === "premium";
          const active = premium ? isPremium : plan.id === "pro" ? isPro && !isPremium : false;
          return (
            <motion.div
              key={plan.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06 }}
              className="relative overflow-hidden rounded-2xl border p-8"
              style={
                premium
                  ? {
                      background: "linear-gradient(160deg, #241f45, #15152b)",
                      borderColor: "#818cf8",
                      boxShadow: "0 0 50px rgba(129,140,248,0.3)",
                    }
                  : plan.id === "pro"
                    ? {
                        background: "linear-gradient(160deg, #1e1e3a, #15152b)",
                        borderColor: "#6366f1",
                      }
                    : { background: "#1e1e3a", borderColor: "rgba(129,140,248,0.18)" }
              }
            >
              {plan.highlight && (
                <span className="absolute right-6 top-6 rounded-full bg-[#6366f1] px-3 py-1 text-xs font-semibold text-white">
                  {plan.highlight}
                </span>
              )}
              <h2 className="flex items-center gap-2 text-xl font-semibold">
                {premium && <Crown className="h-4 w-4 text-[#818cf8]" />}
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
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#818cf8]" />
                    {f}
                  </li>
                ))}
              </ul>

              {plan.id === "free" ? (
                <Link
                  to="/"
                  className="mt-8 block rounded-xl border py-3 text-center font-semibold transition hover:bg-white/5"
                  style={{ borderColor: "rgba(129,140,248,0.3)" }}
                >
                  Get started free
                </Link>
              ) : active ? (
                <button
                  disabled
                  className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 font-semibold text-white"
                >
                  <Check className="h-4 w-4" /> Active plan
                </button>
              ) : (
                <button
                  onClick={() => startCheckout(premium ? "premium" : "pro")}
                  disabled={loading || subLoading}
                  className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-[#6366f1] py-3 font-semibold text-white transition hover:bg-[#5457e5] disabled:opacity-70"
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
            </motion.div>
          );
        })}
      </div>

      <div
        className="mx-auto mt-8 flex max-w-6xl flex-col gap-4 rounded-2xl border p-6 sm:flex-row sm:items-center sm:justify-between"
        style={{ background: "#1a1a30", borderColor: "rgba(129,140,248,0.22)" }}
      >
        <div>
          <p className="font-semibold">
            Extra Ultra runs — {ULTRA_PACK.credits} for ${ULTRA_PACK.price}
          </p>
          <p className="mt-1 text-sm opacity-65">
            {ULTRA_PACK.perCredit}. Premium includes {ULTRA_MONTHLY_CREDITS} Ultra runs each month; buy more
            whenever you need them. Ultra uses noticeably more credits per run.
          </p>
        </div>
        <button
          onClick={() => startCheckout("ultra_pack")}
          disabled={loading}
          className="flex shrink-0 items-center justify-center gap-2 rounded-xl border px-5 py-3 font-semibold transition hover:bg-white/5 disabled:opacity-70"
          style={{ borderColor: "#818cf8", color: "#c7d2fe" }}
        >
          {loading && pending === "ultra_pack" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Buy Ultra runs
        </button>
      </div>

      <p className="mt-6 text-center text-xs opacity-50">
        Cancel anytime. Payments secured by Stripe.
      </p>
    </main>
  );
}
