import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMe, ensureUserSetup, redeemReferral } from "@/lib/user.functions";
import { getCurrentUser } from "@/lib/local-auth";

export type Me = Awaited<ReturnType<typeof getMe>>;

function mockMe() {
  const user = getCurrentUser();
  if (!user) return null;
  return {
    profile: {
      id: user.id,
      display_name: user.user_metadata.display_name ?? user.email.split("@")[0],
      plan: "free" as const,
      avatar_url: null,
      referral_code: "WARP" + user.id.slice(0, 4).toUpperCase(),
    },
    credits: { user_id: user.id, balance: 500, last_daily_claim: null },
    userId: user.id,
    isOwner: false,
  };
}

export function useMe(enabled = true) {
  const isLocal = !!getCurrentUser();
  const fetchMe = useServerFn(getMe);
  return useQuery({
    queryKey: ["me"],
    queryFn: () => (isLocal ? mockMe()! : fetchMe()),
    enabled,
    staleTime: 30_000,
  });
}

export function useEnsureSetup() {
  const setup = useServerFn(ensureUserSetup);
  const qc = useQueryClient();
  return async () => {
    if (getCurrentUser()) {
      const me = mockMe();
      if (me) qc.setQueryData(["me"], me);
      return me;
    }
    const res = await setup();
    qc.setQueryData(["me"], {
      profile: res.profile,
      credits: res.credits,
      userId: res.profile?.id,
      isOwner: res.isOwner,
    });
    return res;
  };
}

export function useRedeemReferral() {
  const redeem = useServerFn(redeemReferral);
  const qc = useQueryClient();
  return async (code: string) => {
    if (getCurrentUser()) return { ok: true as const };
    const res = await redeem({ data: { code } });
    if (res.ok) qc.invalidateQueries({ queryKey: ["me"] });
    return res;
  };
}
