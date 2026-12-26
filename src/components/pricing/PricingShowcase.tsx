"use client";
import { TimelineContent } from "@/components/pricing/TimelineContent";
import { AnimatedNumber } from "@/components/pricing/AnimatedNumber";
import { useCheckout } from "@/hooks/useCheckout";
import { useSubscription } from "@/hooks/useSubscription";
import { PLAN_BUILD_ALLOTMENTS, WARP_PLANS } from "@/lib/plans";
import { Check, CheckCheck, Crown, Loader2, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";

type View = "price" | "perCredit";

const ICONS: Record<string, React.ReactNode> = {
  free: <ShieldCheck className="h-5 w-5 text-emerald-700" />,
  pro: <Zap className="h-5 w-5 text-emerald-700" />,
  premium: <Crown className="h-5 w-5 text-emerald-700" />,
};

const PricingSwitch = ({ onSwitch }: { onSwitch: (v: View) => void }) => {
  const [selected, setSelected] = useState<View>("price");

  const handleSwitch = (value: View) => {
    setSelected(value);
    onSwitch(value);
  };

  const base =
    "relative z-10 h-10 w-fit rounded-full px-5 py-2 text-sm font-medium transition-colors sm:h-11 sm:px-6";
  const on = "text-white";
  const off = "text-stone-600 hover:text-stone-900";

  return (
    <div className="flex justify-center">
      <div className="relative z-20 mx-auto flex w-fit rounded-full border border-stone-200 bg-stone-100 p-1">
        <button
          onClick={() => handleSwitch("price")}
          className={`${base} ${selected === "price" ? on : off}`}
        >
          {selected === "price" && (
            <motion.span
              layoutId="pricing-switch"
              className="absolute left-0 top-0 -z-10 h-10 w-full rounded-full bg-gradient-to-t from-stone-900 via-stone-800 to-primary/80 shadow-sm shadow-stone-900/20 sm:h-11"
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
            />
          )}
          <span className="relative">Monthly price</span>
        </button>

        <button
          onClick={() => handleSwitch("perCredit")}
          className={`${base} ${selected === "perCredit" ? on : off}`}
        >
          {selected === "perCredit" && (
            <motion.span
              layoutId="pricing-switch"
              className="absolute left-0 top-0 -z-10 h-10 w-full rounded-full bg-gradient-to-t from-stone-900 via-stone-800 to-primary/80 shadow-sm shadow-stone-900/20 sm:h-11"
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
            />
          )}
          <span className="relative flex items-center gap-2">
            Cost per credit
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
              value
            </span>
          </span>
        </button>
      </div>
    </div>
  );
};

export function PricingShowcase() {
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  const [view, setView] = useState<View>("price");
  const pricingRef = useRef<HTMLDivElement>(null);
  const { startCheckout, loading, pending } = useCheckout();
  const { isPro, isPremium } = useSubscription();

  const revealVariants = {
    visible: (i: number) => ({
      y: 0,
      opacity: 1,
      filter: "blur(0px)",
      transition: { delay: i * 0.12, duration: 0.5 },
    }),
    hidden: { filter: "blur(10px)", y: -20, opacity: 0 },
  };

  return (
    <div ref={pricingRef} className="relative mx-auto mt-14 max-w-7xl">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-10 z-0 h-64 opacity-40 blur-3xl"
        style={{
          background:
            "radial-gradient(circle at 50% 0%, color-mix(in oklab, var(--primary) 45%, transparent) 0%, transparent 70%)",
        }}
      />

      <div className="relative z-10 mx-auto mb-8 max-w-3xl text-center">
        <TimelineContent
          as="h2"
          animationNum={0}
          timelineRef={pricingRef}
          customVariants={revealVariants}
          className="mb-4 font-display text-3xl font-semibold tracking-tight sm:text-4xl md:text-5xl"
        >
          Plans that work best for your{" "}
          <TimelineContent
            as="span"
            animationNum={1}
            timelineRef={pricingRef}
            customVariants={revealVariants}
            className="inline-block rounded-xl border border-dashed border-stone-900/25 bg-emerald-50 px-2 py-1 capitalize text-emerald-700"
          >
            builds
          </TimelineContent>
        </TimelineContent>

        <TimelineContent
          as="p"
          animationNum={2}
          timelineRef={pricingRef}
          customVariants={revealVariants}
          className="mx-auto w-[86%] text-sm text-stone-600 sm:w-[74%] sm:text-base"
        >
          Every plan runs on Black Whole's own capacity — no API key, no card to start. Free
          includes 25 build credits a month; Pro and Premium include more, and topped-up credits
          never expire.
        </TimelineContent>
      </div>

      <TimelineContent
        as="div"
        animationNum={3}
        timelineRef={pricingRef}
        customVariants={revealVariants}
        className="mb-8"
      >
        <PricingSwitch onSwitch={setView} />
      </TimelineContent>

      <div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-3">
        {WARP_PLANS.map((plan, index) => {
          const popular = plan.id === "pro";
          const active =
            plan.id === "premium" ? isPremium : plan.id === "pro" ? isPro && !isPremium : false;
          const credits = PLAN_BUILD_ALLOTMENTS[plan.id] ?? 0;
          const perCredit = credits > 0 && plan.inr > 0 ? plan.inr / credits : 0;
          const busy = loading && pending === plan.id;

          return (
            <TimelineContent
              key={plan.id}
              as="div"
              animationNum={4 + index}
              timelineRef={pricingRef}
              customVariants={revealVariants}
            >
              <div
                className={`flex h-full flex-col rounded-2xl border p-6 ${
                  popular
                    ? "border-stone-900/25 bg-emerald-50/60 ring-1 ring-stone-900/15"
                    : "border-stone-200 bg-white"
                }`}
              >
                <div className="mb-2 flex items-start justify-between gap-3">
                  <h3 className="flex items-center gap-2 font-display text-2xl font-semibold">
                    {ICONS[plan.id]}
                    {plan.name}
                  </h3>
                  {popular && (
                    <span className="rounded-full bg-stone-900 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                      Most popular
                    </span>
                  )}
                </div>

                <p className="mb-5 text-sm text-stone-600">{plan.tagline}</p>

                <div className="mb-1 flex items-baseline">
                  {view === "price" ? (
                    <span className="text-4xl font-semibold tracking-tight">
                      {plan.inr === 0 ? (
                        "Free"
                      ) : (
                        <>
                          ₹<AnimatedNumber value={plan.inr} />
                        </>
                      )}
                    </span>
                  ) : (
                    <span className="text-4xl font-semibold tracking-tight">
                      {plan.inr === 0 ? (
                        "Free"
                      ) : (
                        <>
                          ₹<AnimatedNumber value={perCredit} decimals={2} />
                        </>
                      )}
                    </span>
                  )}
                </div>
                <p className="mb-6 text-xs text-stone-600">
                  {view === "price"
                    ? plan.inr === 0
                      ? "forever · 25 build credits a month"
                      : "Card: monthly renewal · UPI: one month once"
                    : plan.inr === 0
                      ? "no cost, 25 credits a month"
                      : `${credits} build credits included`}
                </p>

                {plan.id === "free" ? (
                  <Link
                    to="/"
                    className="mb-6 block rounded-xl border border-stone-200 py-3 text-center text-sm font-semibold transition hover:border-stone-300 hover:bg-emerald-50/60"
                  >
                    Start free
                  </Link>
                ) : active ? (
                  <button
                    disabled
                    className="mb-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-white"
                  >
                    <Check className="h-4 w-4" /> Active plan
                  </button>
                ) : (
                  <button
                    onClick={() => startCheckout(plan.id === "premium" ? "premium" : "pro")}
                    disabled={loading || !interactive}
                    className={`mb-6 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition disabled:opacity-70 ${
                      popular
                        ? "bg-gradient-to-t from-stone-900 to-primary/80 text-white shadow-lg shadow-stone-900/20 hover:brightness-110"
                        : "border border-stone-200 bg-stone-100 text-stone-900 hover:bg-stone-200"
                    }`}
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Redirecting…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" /> Get {plan.name}
                      </>
                    )}
                  </button>
                )}

                <ul className="mb-5 space-y-2.5">
                  {plan.features.slice(0, 3).map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-sm">
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-content-center rounded-full bg-emerald-50">
                        <Check className="h-3 w-3 text-emerald-700" />
                      </span>
                      <span className="text-stone-600">{f}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-auto space-y-3 border-t border-stone-200 pt-4">
                  <h4 className="text-sm font-medium">
                    {plan.id === "free"
                      ? "Free includes:"
                      : plan.id === "pro"
                        ? "Everything in Free, plus:"
                        : "Everything in Pro, plus:"}
                  </h4>
                  <ul className="space-y-2">
                    {plan.features.slice(3).map((f) => (
                      <li key={f} className="flex items-start gap-2.5 text-sm">
                        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-content-center rounded-full border border-stone-300 bg-emerald-50/60">
                          <CheckCheck className="h-3 w-3 text-emerald-700" />
                        </span>
                        <span className="text-stone-600">{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </TimelineContent>
          );
        })}
      </div>
    </div>
  );
}
