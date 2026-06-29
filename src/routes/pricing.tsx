import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowLeft, Check, Sparkles, Loader2 } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { useCheckout } from "@/hooks/useCheckout";
import { useSubscription } from "@/hooks/useSubscription";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Warp" },
      {
        name: "description",
        content:
          "Simple pricing for Warp. Start free, upgrade to Pro for unlimited AI websites, custom domains, and the Warp Agent.",
      },
      { property: "og:title", content: "Pricing — Warp" },
      { property: "og:url", content: "https://cosmicagent.lovable.app/pricing" },
    ],
    links: [{ rel: "canonical", href: "https://cosmicagent.lovable.app/pricing" }],
  }),
  component: PricingPage,
});

const FREE_FEATURES = [
  "3 websites",
  "AI plan & build",
  "Publish to a Warp subdomain",
  "Community support",
];

const PRO_FEATURES = [
  "Unlimited websites",
  "Custom domain",
  "Warp Agent (AI automation)",
  "Website Doctor",
  "A/B Testing",
  "Social Kit",
  "Analytics dashboard",
  "Priority support",
];

function PricingPage() {
  const { startCheckout, loading } = useCheckout();
  const { isPro, loading: subLoading } = useSubscription();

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

      <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-2">
        {/* Free */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border p-8"
          style={{ background: "#1e1e3a", borderColor: "rgba(129,140,248,0.18)" }}
        >
          <h2 className="text-xl font-semibold">Free</h2>
          <p className="mt-2 text-4xl font-bold">
            $0<span className="text-base font-normal opacity-60">/mo</span>
          </p>
          <p className="mt-1 text-sm opacity-60">For trying Warp out.</p>
          <ul className="mt-6 space-y-3">
            {FREE_FEATURES.map((f) => (
              <li key={f} className="flex items-center gap-2.5 text-sm">
                <Check className="h-4 w-4 shrink-0 text-[#818cf8]" />
                {f}
              </li>
            ))}
          </ul>
          <Link
            to="/"
            className="mt-8 block rounded-xl border py-3 text-center font-semibold transition hover:bg-white/5"
            style={{ borderColor: "rgba(129,140,248,0.3)" }}
          >
            Get started free
          </Link>
        </motion.div>

        {/* Pro */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="relative overflow-hidden rounded-2xl border p-8"
          style={{
            background: "linear-gradient(160deg, #1e1e3a, #15152b)",
            borderColor: "#6366f1",
            boxShadow: "0 0 40px rgba(99,102,241,0.25)",
          }}
        >
          <span className="absolute right-6 top-6 rounded-full bg-[#6366f1] px-3 py-1 text-xs font-semibold text-white">
            Most popular
          </span>
          <h2 className="text-xl font-semibold">Pro</h2>
          <p className="mt-2 text-4xl font-bold">
            $9<span className="text-base font-normal opacity-60">/mo</span>
          </p>
          <p className="mt-1 text-sm opacity-60">Everything you need to ship for real.</p>
          <ul className="mt-6 space-y-3">
            {PRO_FEATURES.map((f) => (
              <li key={f} className="flex items-center gap-2.5 text-sm">
                <Check className="h-4 w-4 shrink-0 text-[#818cf8]" />
                {f}
              </li>
            ))}
          </ul>

          {isPro ? (
            <button
              disabled
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 font-semibold text-white"
            >
              <Check className="h-4 w-4" /> Active Plan
            </button>
          ) : (
            <button
              onClick={startCheckout}
              disabled={loading || subLoading}
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-[#6366f1] py-3 font-semibold text-white transition hover:bg-[#5457e5] disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Redirecting to payment…
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" /> Upgrade to Pro
                </>
              )}
            </button>
          )}
          <p className="mt-3 text-center text-xs opacity-50">
            Cancel anytime. Payments secured by Stripe.
          </p>
        </motion.div>
      </div>
    </main>
  );
}
