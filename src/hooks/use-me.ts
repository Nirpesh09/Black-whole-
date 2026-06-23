import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMe, ensureUserSetup } from "@/lib/user.functions";

export type Me = Awaited<ReturnType<typeof getMe>>;

export function useMe(enabled = true) {
  const fetchMe = useServerFn(getMe);
  return useQuery({
    queryKey: ["me"],
    queryFn: () => fetchMe(),
    enabled,
    staleTime: 30_000,
  });
}

export function useEnsureSetup() {
  const setup = useServerFn(ensureUserSetup);
  const qc = useQueryClient();
  return async () => {
    const res = await setup();
    qc.setQueryData(["me"], { profile: res.profile, credits: res.credits, userId: res.profile?.id });
    return res;
  };
}
