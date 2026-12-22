// One checkout entry point for every paid surface.
//
// Never start a second provider's checkout after dismissal or an unavailable
// gateway: that provider may charge different amounts or renewal terms.

import { useCallback, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { usePaymentChoice } from "@/components/PaymentCheckoutProvider";
import { prepareCardCheckout } from "@/lib/payments.functions";
import { initializePaddle, getPaddleEnvironment } from "@/lib/paddle";
import { toast } from "sonner";
import { loadRazorpayCheckout } from "@/hooks/useRazorpay";
import { supabase, supabaseConfigReady } from "@/integrations/supabase/client";

import type { CreditPackId } from "@/lib/credit-packs";

export type CheckoutTarget = "pro" | "premium" | "credit_pack" | CreditPackId;

type OrderResponse = {
  orderId?: string;
  amount?: number;
  currency?: string;
  keyId?: string;
  name?: string;
  description?: string;
  label?: string;
  prefillEmail?: string;
  error?: string;
};

export function useCheckout() {
  const choosePayment = usePaymentChoice();
  const prepareCard = useServerFn(prepareCardCheckout);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<CheckoutTarget | null>(null);

  const payWithRazorpay = useCallback(async (plan: CheckoutTarget, token: string) => {
    const res = await fetch("/api/razorpay-order", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ target: plan, environment: getPaddleEnvironment() }),
    });
    if (res.status === 503) return "unconfigured" as const;
    const order = (await res.json()) as OrderResponse;
    if (!res.ok || !order.orderId || !order.keyId) {
      throw new Error(order.error || "Could not start the payment.");
    }
    await loadRazorpayCheckout();

    return await new Promise<"paid" | "dismissed">((resolve, reject) => {
      const rzp = new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency ?? "INR",
        name: order.name ?? "Black Whole",
        description: order.description ?? order.label ?? "Black Whole plan",
        prefill: { email: order.prefillEmail },
        theme: { color: "#F2532A" },
        // UPI is shown first for Indian customers; cards and netbanking stay
        // one tap away in the same sheet.
        config: {
          display: {
            blocks: {
              upi: { name: "Pay with UPI", instruments: [{ method: "upi" }] },
              other: {
                name: "Cards, netbanking and wallets",
                instruments: [{ method: "card" }, { method: "netbanking" }, { method: "wallet" }],
              },
            },
            sequence: ["block.upi", "block.other"],
            preferences: { show_default_blocks: false },
          },
        },
        handler: async (response: Record<string, string>) => {
          try {
            const verify = await fetch("/api/razorpay-verify", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              // The server derives the target from the Razorpay order itself
              // (audit 7.1) — the browser never tells it what was bought.
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const out = (await verify.json()) as { ok?: boolean; error?: string };
            if (!verify.ok || !out.ok) throw new Error(out.error || "Verification failed.");
            resolve("paid");
          } catch (err) {
            reject(err instanceof Error ? err : new Error("Verification failed."));
          }
        },
        modal: { ondismiss: () => resolve("dismissed") },
      });
      rzp.on("payment.failed", (e: unknown) => {
        const description =
          (e as { error?: { description?: string } } | null)?.error?.description ??
          "The payment did not go through.";
        reject(new Error(description));
      });
      rzp.open();
    });
  }, []);

  async function startCheckout(plan: CheckoutTarget = "pro") {
    setLoading(true);
    setPending(plan);
    try {
      await supabaseConfigReady;
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        window.location.href = "/auth";
        return;
      }
      const token = session.access_token;

      const method = await choosePayment(plan);
      if (!method) return;
      if (method === "card") {
        const environment = getPaddleEnvironment();
        const checkout = await prepareCard({ data: { target: plan, environment } });
        await initializePaddle();
        window.Paddle.Checkout.open({
          items: [{ priceId: checkout.priceId, quantity: 1 }],
          customer: session.user.email ? { email: session.user.email } : undefined,
          customData: { userId: checkout.userId },
          settings: {
            displayMode: "overlay",
            successUrl: `${window.location.origin}/success${environment === "sandbox" ? "?test=1" : ""}`,
            allowLogout: false,
            variant: "one-page",
          },
        });
        return;
      }
      if (getPaddleEnvironment() === "sandbox")
        throw new Error("UPI is disabled in test mode. No payment was started.");
      const razorpay = await payWithRazorpay(plan, token).catch((err) => {
        throw err;
      });
      if (razorpay === "paid") {
        const isCredit =
          plan === "credit_pack" || plan.startsWith("normal_") || plan.startsWith("fable_");
        toast.success(
          isCredit
            ? "Payment received. Your credits are added."
            : "Payment received. Your plan is active.",
        );
        window.location.href = "/success";
        return;
      }

      if (razorpay === "dismissed") return;
      throw new Error("Checkout is temporarily unavailable. No payment was collected.");
    } catch (err) {
      const message =
        err instanceof Error && err.message ? err.message : "Payment failed to start.";
      // A dismissed sheet is not an error worth shouting about.
      if (!/dismiss|cancel/i.test(message)) toast.error(message);
    } finally {
      setLoading(false);
      setPending(null);
    }
  }

  return { startCheckout, loading, pending };
}
