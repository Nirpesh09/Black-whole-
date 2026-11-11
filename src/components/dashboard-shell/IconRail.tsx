import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Blocks, BookOpen, Gift, Globe, Home, MessageSquare, Settings } from "lucide-react";
import { WarpLogo } from "@/components/WarpLogo";
import { cn } from "@/lib/utils";

/**
 * Far-left 48px icon rail (Freebuff-style structure, Black Whole black/white
 * design). Every item is a real route — no dead buttons.
 *
 * - Home → /dashboard
 * - Chat → /chat (chat with Black Whole, the site's own model)
 * - Sites → /projects
 * - Integrations → /agent/connectors
 * - Docs → /docs
 * - Settings → /settings
 * - Earn → /badges (rewards you earn)
 * - Avatar (bottom) → account menu, supplied by the dashboard route.
 */

const RAIL_ITEMS = [
  { label: "Home", to: "/dashboard", icon: Home },
  { label: "Chat", to: "/chat", icon: MessageSquare },
  { label: "Sites", to: "/projects", icon: Globe },
  { label: "Integrations", to: "/agent/connectors", icon: Blocks },
  { label: "Docs", to: "/docs", icon: BookOpen },
  { label: "Settings", to: "/settings", icon: Settings },
  { label: "Earn", to: "/badges", icon: Gift },
] as const;

export function IconRail({ avatar }: { avatar: ReactNode }) {
  return (
    <nav
      aria-label="Primary"
      className="flex h-full w-12 shrink-0 flex-col items-center gap-1 border-r border-border bg-background py-3"
    >
      <Link
        to="/dashboard"
        aria-label="Black Whole home"
        className="mb-2 flex h-10 w-10 items-center justify-center"
      >
        <WarpLogo size={24} animated={false} />
      </Link>

      {RAIL_ITEMS.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          title={item.label}
          aria-label={item.label}
          activeProps={{
            className:
              "flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-foreground",
          }}
          inactiveProps={{
            className:
              "flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
          }}
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
          )}
        >
          <item.icon className="h-[18px] w-[18px]" />
        </Link>
      ))}

      <div className="mt-auto flex flex-col items-center">{avatar}</div>
    </nav>
  );
}
