import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface WarpSubscription {
  status: string;
  plan: string;
  current_period_end: string | null;
  stripe_customer_id: string | null;
}

/**
 * True when a subscriptions row actually grants paid access (audit 7.3):
 * status must be "active" AND the paid month must not have ended. A row
 * whose period ended — or one marked refunded/expired — grants nothing,
 * even though the plan column still names Pro/Premium.
 */
function isLivePaid(sub: WarpSubscription | null): boolean {
  if (!sub) return false;
  if (sub.status !== "active") return false;
  if (sub.current_period_end && new Date(sub.current_period_end).getTime() <= Date.now()) {
    return false;
  }
  return sub.plan === "pro" || sub.plan === "premium";
}

export function useSubscription() {
  const [isPro, setIsPro] = useState(false);
  const [isPremium, setIsPremium] = useState(false);
  const [loading, setLoading] = useState(true);
  const [subscription, setSubscription] = useState<WarpSubscription | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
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
    // Paid access comes from a live subscription row only: active status
    // and an unexpired period. An expired/refunded row never grants.
    const live = isLivePaid(data ?? null);
    setIsPremium(live && data?.plan === "premium");
    let pro = live;
    // Fallback: the admin console ("Make Pro") writes profiles.plan directly,
    // which may not be mirrored into subscriptions yet. It applies ONLY when
    // there is no subscriptions row at all — a row that exists is the source
    // of truth, so a stale profiles.plan can never resurrect an expired,
    // refunded or cancelled purchase.
    if (!pro && !data) {
      const { data: profile } = await (supabase as any)
        .from("profiles")
        .select("plan")
        .eq("id", user.id)
        .maybeSingle();
      pro = profile?.plan === "pro" || profile?.plan === "premium";
    }
    setIsPro(pro);
    } catch {
      setIsPro(false);
      setIsPremium(false);
      setSubscription(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { isPro, isPremium, loading, subscription, refresh };
}
