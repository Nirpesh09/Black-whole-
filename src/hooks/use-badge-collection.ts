import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { syncBadges } from "@/lib/rewards.functions";

export function useBadgeCollection(userId: string, enabled = true, refresh = false) {
  const sync = useServerFn(syncBadges);
  return useQuery({
    queryKey: ["badge-state", userId],
    queryFn: () => sync(),
    enabled,
    staleTime: 60000,
    refetchOnMount: refresh ? "always" : true,
    retry: 1,
  });
}
