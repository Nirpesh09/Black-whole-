import { useAuth } from "@/hooks/use-auth";
import { useMe } from "@/hooks/use-me";

/** Ads are a Free-plan benefit trade-off. Paid members and owners never see them. */
export function useAdVisibility() {
  const { user, loading: authLoading } = useAuth();
  const { data: me, isLoading: meLoading } = useMe(!!user);

  const loading = authLoading || (!!user && meLoading);
  // A missing or stale profile must not put a paid member into free inventory.
  const eligible =
    !user || (me?.userId === user.id && me?.profile?.plan === "free" && !me?.isOwner);

  return {
    showAds: !loading && eligible,
    loading,
  };
}
