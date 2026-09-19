import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { WarpLogo } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { D } from "./theme";

const NAV = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/showcase", label: "Showcase" },
  { to: "/usage", label: "Usage" },
  { to: "/badges", label: "Badges" },
  { to: "/settings", label: "Settings" },
] as const;

export function DashboardHeader({ plan }: { plan: string }) {
  return (
    <motion.header
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="sticky top-0 z-30 border-b backdrop-blur-xl"
      style={{ borderColor: D.border, background: "rgba(12,10,8,0.72)" }}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5" aria-label="Warp home">
            <WarpLogo size={30} />
            <span className="text-[17px] font-bold tracking-tight" style={{ color: D.text }}>
              Warp
            </span>
          </Link>
          <nav aria-label="Dashboard" className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className="rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors"
                style={{ color: D.muted }}
                activeProps={{ style: { color: D.text, background: "rgba(255,255,255,0.08)" } }}
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {plan !== "pro" && (
            <Link
              to="/pricing"
              className="hidden items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors sm:inline-flex"
              style={{ borderColor: "rgba(242,91,42,0.45)", color: D.orange, background: D.orangeSoft }}
            >
              <Sparkles className="h-3.5 w-3.5" /> Upgrade to Pro
            </Link>
          )}
          <UserMenu />
        </div>
      </div>
    </motion.header>
  );
}
