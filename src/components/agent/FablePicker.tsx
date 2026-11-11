import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useSubscription } from "@/hooks/useSubscription";
import { useAuth } from "@/hooks/use-auth";
import { useMe } from "@/hooks/use-me";
import { getFableStatus } from "@/lib/fable.functions";
import { getPremiumStatus } from "@/lib/premium.functions";

export type FableAccess = {
  /** Render the Fable select at all (Ultra user + key configured). */
  show: boolean;
  /** Select renders but disabled (limit reached / key exhausted today). */
  disabled: boolean;
  /** Plain note shown next to the select when disabled, else null. */
  note: string | null;
  loading: boolean;
};

/**
 * Ultra access for the Fable picker, mirroring ModelPicker's premiumAccess:
 * Premium plan (subscription or the server status, which also counts the
 * owner) or the owner. The picker is hidden entirely when the Coarena key
 * is not configured — a Fable option that cannot run is never shown.
 */
export function useFableAccess(enabled = true): FableAccess {
  const { user } = useAuth();
  const { data: me } = useMe(!!user);
  const { isPremium, loading: subLoading } = useSubscription();
  const premiumStatus = useServerFn(getPremiumStatus);
  const fableStatus = useServerFn(getFableStatus);

  const { data: premium } = useQuery({
    queryKey: ["premium-status"],
    queryFn: () => premiumStatus(),
    enabled: enabled && !!user,
    staleTime: 30_000,
    retry: false,
  });
  const { data: fable, isLoading: fableLoading } = useQuery({
    queryKey: ["fable-status"],
    queryFn: () => fableStatus(),
    enabled: enabled && !!user,
    staleTime: 30_000,
    retry: false,
  });

  const owner = !!me?.isOwner;
  const ultra = isPremium || !!premium?.isPremium || owner;
  const loading = subLoading || fableLoading;

  if (!user || !ultra || loading || !fable) {
    return { show: false, disabled: false, note: null, loading };
  }
  if (!fable.keyConfigured) {
    return { show: false, disabled: false, note: null, loading: false };
  }
  if (fable.exhaustedToday) {
    return {
      show: true,
      disabled: true,
      note: "Fable is unavailable right now — the shared daily allowance is used up. Using Auto.",
      loading: false,
    };
  }
  if (!fable.allowed) {
    return {
      show: true,
      disabled: true,
      note: `Your $${fable.limitUsd} Fable limit for this month is reached — using Auto.`,
      loading: false,
    };
  }
  return { show: true, disabled: false, note: null, loading: false };
}
