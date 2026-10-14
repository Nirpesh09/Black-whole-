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
    let pro = data?.status === "pro" || data?.plan === "pro" || data?.plan === "premium";
    // Fallback: the admin console ("Make Pro") writes profiles.plan directly,
    // which may not be mirrored into subscriptions yet.
    if (!pro) {
      const { data: profile } = await (supabase as any)
        .from("profiles")
        .select("plan")
        .eq("id", user.id)
        .maybeSingle();
      pro = profile?.plan === "pro" || profile?.plan === "premium";
    }
    setIsPro(pro);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { isPro, isPremium, loading, subscription, refresh };
}
