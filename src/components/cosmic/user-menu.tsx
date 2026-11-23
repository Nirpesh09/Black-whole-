import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Settings,
  LogOut,
  Sparkles,
  LayoutGrid,
  Zap,
  LayoutDashboard,
  BadgeCheck,
  BarChart3,
  CreditCard,
  FolderOpen,
  Bot,
} from "lucide-react";
import { useMe } from "@/hooks/use-me";
import { VerifiedTick } from "@/components/identity/verified-tick";
import { getUsageStats } from "@/lib/user.functions";
import { PLAN_BUILD_ALLOTMENTS } from "@/lib/plans";
import { cleanSignOut } from "@/lib/sign-out";
import { Button } from "@/components/ui/button";

/** `showCredits` is off where the surrounding chrome already shows a balance
 *  (the dashboard topbar), so the number never appears twice in one bar. */
export function UserMenu({ showCredits = true }: { showCredits?: boolean }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: me } = useMe();

  const name = me?.profile?.display_name ?? "Black Whole Builder";
  const initial = name.charAt(0).toUpperCase();
  const plan = me?.profile?.plan ?? "free";
  const paid = plan === "pro" || plan === "premium";
  const isPremium = plan === "premium";
  const buildCredits = me?.credits?.balance ?? 0;

  // Account-menu credits widget: live balance vs the plan allotment.
  const { data: stats } = useQuery({
    queryKey: ["usage-stats"],
    queryFn: () => getUsageStats(),
    enabled: !!me && !me.isOwner,
    staleTime: 60_000,
  });
  const allotment = PLAN_BUILD_ALLOTMENTS[plan] ?? PLAN_BUILD_ALLOTMENTS.free;
  const widgetBalance = stats?.balance ?? buildCredits;
  const widgetPct = allotment > 0 ? Math.min(100, Math.round((widgetBalance / allotment) * 100)) : 0;
  const renews = stats?.nextReset
    ? new Date(stats.nextReset).toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : null;

  function signOut() {
    void cleanSignOut(qc, (opts) => navigate(opts as never));
  }

  return (
    <div className="flex items-center gap-3">
      {showCredits && (
        <div className="hidden items-center gap-1.5 rounded-full border border-border/60 bg-card/50 px-3 py-1.5 text-sm backdrop-blur sm:flex">
          <Zap className="h-3.5 w-3.5 text-accent" />
          <span className="font-medium">{me?.isOwner ? "∞" : buildCredits}</span>
          <span className="text-muted-foreground">credits</span>
        </div>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon"
            className="relative h-9 w-9 rounded-full font-display text-sm font-semibold"
            aria-label="Open profile menu"
          >
            {me?.profile?.avatar_url ? (
              <img
                src={me.profile.avatar_url}
                alt={name}
                className="h-full w-full rounded-full object-cover"
              />
            ) : (
              initial
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="z-[90] w-60 border-border bg-popover">
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="flex items-center gap-1 font-medium">{name}<VerifiedTick tier={(me?.identity as { tick?: "owner" | "super_admin" | "admin" } | null)?.tick ?? null} size={13} /></span>
            <span className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
              {paid ? (
                <>
                  <Sparkles className="h-3 w-3 text-accent" />{" "}
                  {plan === "premium" ? "Premium plan" : "Pro plan"}
                </>
              ) : (
                "Free plan"
              )}
            </span>
          </DropdownMenuLabel>
          {!!me && !me.isOwner && (
            <div className="mx-2 mb-1 rounded-xl border border-border/60 bg-muted/40 p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Build credits</span>
                <span className="text-xs tabular-nums">
                  <span className="font-semibold text-foreground">{widgetBalance}</span>
                  <span className="text-muted-foreground"> / {allotment} this month</span>
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border/70" role="progressbar" aria-valuenow={widgetPct} aria-valuemin={0} aria-valuemax={100} aria-label={`${widgetBalance} of ${allotment} monthly build credits left`}>
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-500"
                  style={{ width: `${widgetPct}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                {renews && (
                  <span className="text-[11px] text-muted-foreground">Renews {renews}</span>
                )}
                {!paid && (
                  <Link
                    to="/pricing"
                    className="flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground transition hover:brightness-110"
                  >
                    <Sparkles className="h-3 w-3" /> Upgrade
                  </Link>
                )}
              </div>
            </div>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/agent" className="cursor-pointer">
              <Bot className="mr-2 h-4 w-4" /> Superagent
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/dashboard" className="cursor-pointer">
              <LayoutDashboard className="mr-2 h-4 w-4" /> New project
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/projects" className="cursor-pointer">
              <FolderOpen className="mr-2 h-4 w-4" /> Projects
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/showcase" className="cursor-pointer">
              <LayoutGrid className="mr-2 h-4 w-4" /> Showcase
            </Link>
          </DropdownMenuItem>
          {paid && (
            <DropdownMenuItem asChild>
              <Link to="/usage" className="cursor-pointer">
                <BarChart3 className="mr-2 h-4 w-4" /> Usage
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild>
            <Link to="/badges" className="cursor-pointer">
              <BadgeCheck className="mr-2 h-4 w-4" /> Badges
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/settings" className="cursor-pointer">
              <Settings className="mr-2 h-4 w-4" /> Settings
            </Link>
          </DropdownMenuItem>
          {!paid && (
            <DropdownMenuItem asChild>
              <Link to="/pricing" className="cursor-pointer">
                <CreditCard className="mr-2 h-4 w-4" /> Upgrade plan
              </Link>
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={signOut}
            className="cursor-pointer text-destructive focus:text-destructive"
          >
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
