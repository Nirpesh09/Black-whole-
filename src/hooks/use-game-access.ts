import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getGameAccess } from "@/lib/games.functions";
import { useAuth } from "@/hooks/use-auth";

export function useGameAccess() {
  const { user } = useAuth();
  const check = useServerFn(getGameAccess);
  return useQuery({
    queryKey: ["game-access", user?.id],
    queryFn: () => check(),
    enabled: !!user?.id,
    retry: 1,
    staleTime: 0,
  });
}
