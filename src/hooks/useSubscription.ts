import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./use-auth";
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
  const { user, loading: restoring } = useAuth();
  const id = user?.id;
  const query = useQuery({
    queryKey: ["subscription", id],
    enabled: !!id,
    staleTime: 30000,
    retry: 1,
    queryFn: async () => {
      if (!id) return null;
      const { data, error } = await supabase
        .from("subscriptions")
        .select("status, plan, current_period_end, stripe_customer_id")
        .eq("user_id", id)
        .maybeSingle();
      if (error) throw error;
      if (data) return { subscription: data, legacyPro: false };
      // Preserve the legacy admin grant only for a confirmed missing row.
      const { data: profile } = await supabase
        .from("profiles")
        .select("plan")
        .eq("id", id)
        .maybeSingle();
      return {
        subscription: null,
        legacyPro: profile?.plan === "pro" || profile?.plan === "premium",
      };
    },
  });
  const subscription = query.data?.subscription ?? null;
  const live = isLivePaid(subscription);
  return {
    isPro: live || !!query.data?.legacyPro,
    isPremium: live && subscription?.plan === "premium",
    loading: restoring || query.isLoading,
    subscription,
    refresh: query.refetch,
  };
}
