import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Settings, LogOut, Sparkles, LayoutGrid, Zap, LayoutDashboard, BadgeCheck, BarChart3, CreditCard } from "lucide-react";
import { useMe } from "@/hooks/use-me";
import { cleanSignOut } from "@/lib/sign-out";

/** `showCredits` is off where the surrounding chrome already shows a balance
 *  (the dashboard topbar), so the number never appears twice in one bar. */
export function UserMenu({ showCredits = true }: { showCredits?: boolean }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: me } = useMe();

  const name = me?.profile?.display_name ?? "Warp Builder";
  const initial = name.charAt(0).toUpperCase();
  const balance = me?.credits?.balance ?? 0;
  const plan = me?.profile?.plan ?? "free";

  function signOut() {
    void cleanSignOut(qc, (opts) => navigate(opts as never));
  }

  return (
    <div className="flex items-center gap-3">
      {showCredits && (
        <div className="hidden items-center gap-1.5 rounded-full border border-border/60 bg-card/50 px-3 py-1.5 text-sm backdrop-blur sm:flex">
          <Zap className="h-3.5 w-3.5 text-accent" />
          <span className="font-medium">{balance}</span>
          <span className="text-muted-foreground">credits</span>
        </div>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="group relative grid h-10 w-10 place-items-center rounded-full bg-gradient-cosmic font-display text-sm font-semibold text-white outline-none ring-offset-background transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring"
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
            <span className="absolute -inset-0.5 -z-10 rounded-full bg-gradient-cosmic opacity-0 blur transition-opacity group-hover:opacity-70" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60 glass border-border/60">
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="font-medium">{name}</span>
            <span className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
              {plan === "pro" ? (
                <>
                  <Sparkles className="h-3 w-3 text-accent" /> Pro plan
                </>
              ) : (
                "Free plan"
              )}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/dashboard" className="cursor-pointer">
              <LayoutDashboard className="mr-2 h-4 w-4" /> Dashboard
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/" className="cursor-pointer">
              <Sparkles className="mr-2 h-4 w-4" /> New project
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/showcase" className="cursor-pointer">
              <LayoutGrid className="mr-2 h-4 w-4" /> Showcase
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/usage" className="cursor-pointer">
              <BarChart3 className="mr-2 h-4 w-4" /> Usage &amp; credits
            </Link>
          </DropdownMenuItem>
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
          {plan !== "pro" && (
            <DropdownMenuItem asChild>
              <Link to="/pricing" className="cursor-pointer">
                <CreditCard className="mr-2 h-4 w-4" /> Upgrade plan
              </Link>
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={signOut} className="cursor-pointer text-destructive focus:text-destructive">
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
