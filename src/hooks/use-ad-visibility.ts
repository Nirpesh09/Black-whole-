import { useAuth } from "@/hooks/use-auth";
import { useMe } from "@/hooks/use-me";

/** Ads are a Free-plan benefit trade-off. Paid members and owners never see them. */
export function useAdVisibility() {
  const { user, loading: authLoading } = useAuth();
  const { data: me, isLoading: meLoading } = useMe(!!user);

  const loading = authLoading || (!!user && meLoading);
  const paid = me?.profile?.plan === "pro" || me?.profile?.plan === "premium" || !!me?.isOwner;

  return {
    showAds: !loading && !paid,
    loading,
  };
}