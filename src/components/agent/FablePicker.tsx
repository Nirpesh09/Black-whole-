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
 * Ultra access for the Fable picker: the Ultra plan (profiles.plan ===
 * "ultra", read here from the server status, the subscription row, or
 * the resolved identity) or staff per resolveIdentity's tick (owner /
 * super_admin / admin, visible here as me.identity.tick). Premium alone
 * does NOT qualify, and neither does Pro or Normal. The picker is hidden
 * entirely when the Coarena key is not configured — a Fable option that
 * cannot run is never shown.
 */
export function useFableAccess(enabled = true): FableAccess {
  const { user } = useAuth();
  const { data: me } = useMe(!!user);
  const { subscription, loading: subLoading } = useSubscription();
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
  // Server status is the source of truth (premium.isUltra); the
  // subscription row and the resolved identity are the fallback while
  // it loads, so the picker does not flicker away for an Ultra user.
  const ultra =
    !!premium?.isUltra ||
    subscription?.plan === "ultra" ||
    me?.identity?.plan === "ultra" ||
    !!me?.identity?.tick ||
    owner;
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
