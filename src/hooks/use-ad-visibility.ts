import { useAuth } from "@/hooks/use-auth";
import { useMe } from "@/hooks/use-me";
import { useSubscription } from "@/hooks/useSubscription";

/** Ads are a Free-plan benefit trade-off. Paid members and owners never see them. */
export function useAdVisibility() {
  const { user, loading: authLoading } = useAuth();
  const { isPro, isPremium, loading: subscriptionLoading } = useSubscription();
  const { data: me, isLoading: meLoading } = useMe(!!user);

  const loading = authLoading || (!!user && (subscriptionLoading || meLoading));
  const paid = isPro || isPremium || me?.profile?.plan === "pro" || me?.profile?.plan === "premium" || !!me?.isOwner;

  return {
    showAds: !loading && !paid,
    loading,
  };
}