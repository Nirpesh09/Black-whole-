import { Check, Sparkles, Zap, Crown } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useCheckout } from "@/hooks/useCheckout";
import { useSubscription } from "@/hooks/useSubscription";
import { BuyCredits } from "@/components/premium/BuyCredits";
import { WARP_PLANS } from "@/lib/plans";
import { PAYMENT_PRODUCTS } from "@/lib/payment-catalog";
const CREDIT_TOPUP = PAYMENT_PRODUCTS.credit_pack;

export type PremiumReason = "plan" | "credits" | "pro";

const HEADLINES: Record<PremiumReason, { title: string; body: string }> = {
  pro: {
    title: "More building capacity",
    body: "Every plan builds on Black Whole's own capacity — no API key needed. A paid plan simply includes far more build credits each month.",
  },
  plan: {
    title: "Deep builds are a Premium strength",
    body: "Premium includes 1,000 build credits every month — enough for deep builds on the hardest work, with credits to spare.",
  },
  credits: {
    title: "You're out of build credits",
    body: "Your monthly credits are spent. Top up below — topped-up credits never expire — or upgrade for a bigger monthly allotment.",
  },
};

/**
 * One popup for every paywall moment — upgrading or running out of build
 * credits. It replaces the old full-page redirect so the user never loses
 * the prompt they were writing.
 */
export function PremiumModal({
  open,
  onClose,
  reason = "plan",
}: {
  open: boolean;
  onClose: () => void;
  reason?: PremiumReason;
}) {
  const { startCheckout, loading, pending } = useCheckout();
  const { isPro, isPremium } = useSubscription();
  const copy = HEADLINES[reason];
  const paid = WARP_PLANS.filter((p) => p.id !== "free");

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="workspace-root max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-3xl overflow-y-auto border-primary/25 bg-[#0b0e10] p-0 text-foreground shadow-[0_30px_120px_rgba(0,0,0,.8),0_0_60px_rgba(56,217,245,.1)] sm:w-full">
        <div className="relative overflow-hidden rounded-t-lg border-b border-border bg-primary/5 px-6 py-7">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/12 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-primary">
            <Sparkles className="h-3 w-3" /> Black Whole Premium
          </span>
          <DialogTitle className="mt-3 font-display text-2xl font-bold text-foreground">{copy.title}</DialogTitle>
          <DialogDescription className="mt-1.5 max-w-lg text-sm text-muted-foreground">{copy.body}</DialogDescription>
        </div>

        <div className="grid gap-4 px-6 py-6 sm:grid-cols-2">
          {paid.map((plan) => {
            const active = plan.id === "premium" ? isPremium : isPro && !isPremium;
            const premium = plan.id === "premium";
            return (
              <div
                key={plan.id}
                className={`flex flex-col rounded-2xl border p-5 ${
                  premium ? "border-primary bg-primary/5 shadow-lg shadow-primary/10" : "border-border bg-card"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 font-semibold text-foreground">
                      {premium ? <Crown className="h-4 w-4 text-primary" /> : <Zap className="h-4 w-4 text-primary" />}
                      {plan.name}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-foreground">
                      ₹{plan.inr.toLocaleString("en-IN")}
                      <span className="text-sm font-normal text-muted-foreground">
                        {" "}
                        · per month
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Card: monthly renewal · UPI: one month once
                    </p>
                  </div>
                  {plan.highlight && (
                    <span className="rounded-full bg-primary px-2.5 py-1 text-[10px] font-semibold text-primary-foreground">
                      {plan.highlight}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{plan.tagline}</p>
                <ul className="mt-4 flex-1 space-y-2">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-xs text-foreground">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      {f}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={loading || active}
                  onClick={() => startCheckout(plan.id === "premium" ? "premium" : "pro")}
                  className={`mt-5 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                    premium
                      ? "bg-primary text-primary-foreground hover:opacity-90"
                       : "border border-border bg-card text-foreground hover:border-primary/35 hover:bg-muted"
                  }`}
                >
                  {active ? (
                    <>
                      <Check className="h-4 w-4" /> Your plan
                    </>
                  ) : loading && pending === plan.id ? (
                    <>
                      <Spinner className="h-4 w-4 animate-spin" /> Opening checkout…
                    </>
                  ) : (
                    <>Get {plan.name}</>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mx-6 mb-4">
          <BuyCredits />
        </div>

        <div className="mx-6 mb-6 flex flex-col gap-3 rounded-2xl border border-border bg-muted/40 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Need more credits right now? {CREDIT_TOPUP.credits} build credits for ₹{CREDIT_TOPUP.amount / 100}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              One-time payment. Bought credits never expire; taxes shown at checkout.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => startCheckout("credit_pack")}
            className="flex shrink-0 items-center justify-center gap-2 rounded-xl border border-primary/40 bg-card px-4 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary/10 disabled:opacity-60"
          >
            {loading && pending === "credit_pack" ? (
              <Spinner className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Buy {CREDIT_TOPUP.credits} credits
          </button>
        </div>

        <p className="px-6 pb-6 text-center text-[11px] text-muted-foreground">
          Runs are charged in build credits — failed runs are refunded automatically. Card plans renew monthly; UPI buys one month once. Cancel card renewal in Manage billing.
        </p>
      </DialogContent>
    </Dialog>
  );
}

export default PremiumModal;
