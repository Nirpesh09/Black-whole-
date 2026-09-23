import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface WarpSubscription {
  status: string;
  plan: string;
  current_period_end: string | null;
  stripe_customer_id: string | null;
}

export function useSubscription() {
  const [isPro, setIsPro] = useState(false);
  const [isPremium, setIsPremium] = useState(false);
  const [loading, setLoading] = useState(true);
  const [subscription, setSubscription] = useState<WarpSubscription | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setIsPro(false);
      setIsPremium(false);
      setSubscription(null);
      setLoading(false);
      return;
    }
    const { data } = await (supabase as any)
      .from("subscriptions")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();
    setSubscription(data ?? null);
    setIsPremium(data?.plan === "premium");
    setIsPro(data?.status === "pro" || data?.plan === "pro" || data?.plan === "premium");
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { isPro, isPremium, loading, subscription, refresh };
}
