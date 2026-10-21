import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type CheckoutTarget = "pro" | "premium" | "ultra_pack" | "credit_pack";

export function useCheckout() {
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<CheckoutTarget | null>(null);

  async function startCheckout(plan: CheckoutTarget = "pro") {
    setLoading(true);
    setPending(plan);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        window.location.href = "/auth";
        return;
      }
      const priceId =
        plan === "pro"
          ? ((import.meta.env.VITE_STRIPE_PRICE_ID as string | undefined) ?? undefined)
          : undefined;

      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: {
          plan,
          priceId,
          successUrl: `${window.location.origin}/success`,
          cancelUrl: `${window.location.origin}/pricing`,
        },
      });
      if (error) throw error;
      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error("No checkout URL returned");
      }
    } catch (err) {
      console.error(err);
      toast.error("Payment failed to start. Please try again.");
    } finally {
      setLoading(false);
      setPending(null);
    }
  }

  return { startCheckout, loading, pending };
}
