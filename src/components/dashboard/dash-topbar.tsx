import { Link } from "@tanstack/react-router";
import { ChevronRight, Moon, Search, Sun, Zap } from "lucide-react";
import { WarpLogo } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { Button } from "@/components/ui/button";
import { V } from "./v0-theme";
import type { DashTheme } from "./use-dash-theme";

export function DashTopbar({
  balance,
  search,
  onSearch,
  theme,
  onToggleTheme,
}: {
  balance: number;
  search: string;
  onSearch: (value: string) => void;
  theme: DashTheme;
  onToggleTheme: () => void;
}) {
  return (
    <header
      className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b px-5 sm:px-8"
      style={{ borderColor: V.border, background: V.surface, backdropFilter: "blur(20px)" }}
    >
      <div className="flex items-center gap-2.5 lg:hidden">
        <Link to="/">
          <WarpLogo size={28} animated={false} />
        </Link>
        <span className="text-sm font-semibold" style={{ color: V.text }}>
          Warp
        </span>
      </div>

      <div className="hidden items-center gap-2 text-xs lg:flex" style={{ color: V.faint }}>
        <span>Workspace</span>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-medium" style={{ color: V.muted }}>
          Overview
        </span>
      </div>

      <div className="relative ml-auto hidden w-full max-w-xs sm:block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: V.faint }} />
        <input
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search projects…"
          className="h-9 w-full rounded-xl pl-9 pr-3 text-[13px] outline-none transition focus:ring-2"
          style={{ background: V.panel, border: `1px solid ${V.border}`, color: V.text }}
        />
      </div>

      <Link
        to="/usage"
        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition hover:-translate-y-0.5"
        style={{ background: V.panel, border: `1px solid ${V.border}`, color: V.muted }}
      >
        <Zap className="h-3.5 w-3.5" style={{ color: V.amber }} />
        <span style={{ color: V.text }}>{balance}</span>
        <span className="hidden sm:inline">credits</span>
      </Link>

      <Button
        type="button"
        onClick={onToggleTheme}
        variant="ghost"
        size="icon"
        className="grid h-9 w-9 place-items-center rounded-xl transition hover:-translate-y-0.5"
        style={{ background: V.panel, border: `1px solid ${V.border}`, color: V.muted }}
        aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      >
        {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </Button>

      <UserMenu showCredits={false} />
    </header>
  );
}
