import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Zap } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useMe } from "@/hooks/use-me";
import { getUsageStats } from "@/lib/user.functions";

/**
 * The composer's only status chip now: the user's build-credit balance.
 * There is deliberately NO model picker anywhere — the backend routes every
 * prompt silently. Clicking the pill opens the usage page.
 */
export function CreditPill() {
  // One-time cleanup of the retired picker's persisted choice.
  useEffect(() => {
    try {
      localStorage.removeItem("warp:model");
    } catch {
      /* private mode — nothing to clear */
    }
  }, []);

  const { user } = useAuth();
  const { data: me } = useMe(!!user);
  const stats = useServerFn(getUsageStats);
  const { data } = useQuery({
    queryKey: ["usage-stats"],
    queryFn: () => stats(),
    enabled: !!user,
    staleTime: 30_000,
  });

  const owner = !!me?.isOwner;
  const balance = data?.balance ?? null;

  return (
    <Link
      to="/usage"
      title="Your build credits"
      className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border/70 bg-muted/50 px-2.5 text-xs font-semibold text-foreground"
    >
      <Zap className="h-3.5 w-3.5 text-primary" />
      {owner ? "∞" : balance === null ? "…" : balance}
      <span className="font-normal text-muted-foreground">credits</span>
    </Link>
  );
}
