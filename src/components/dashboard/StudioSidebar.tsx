import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Coins, FolderOpen, Gauge, Sparkles } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { cn } from "@/lib/utils";
import { EASE } from "./studio-motion";

const NAV = [
  { to: "/dashboard", label: "Studio", icon: Gauge, exact: true },
  { to: "/projects", label: "Projects", icon: FolderOpen, exact: false },
  { to: "/usage", label: "Usage", icon: Coins, exact: false },
  { to: "/pricing", label: "Upgrade", icon: Sparkles, exact: false },
] as const;

export type StudioSidebarProps = {
  balance: number;
  allowance: number;
  plan: string;
  loading: boolean;
};

/**
 * The command rail. Desktop-only chrome — on small screens the topbar
 * carries the same destinations, so nothing is unreachable.
 */
export function StudioSidebar({ balance, allowance, plan, loading }: StudioSidebarProps) {
  const allowanceSafe = Math.max(allowance, 1);
  const percent = Math.max(0, Math.min(100, Math.round((balance / allowanceSafe) * 100)));
  const planLabel = plan ? plan[0].toUpperCase() + plan.slice(1) : "Free";

  return (
    <motion.aside
      className="studio-sidebar"
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.7, ease: EASE }}
      aria-label="Studio navigation"
    >
      <div className="flex h-full flex-col gap-6 px-4 pb-5 pt-6">
        <Link to="/" aria-label="Black Whole home" className="px-2">
          <WarpWordmark size={34} />
        </Link>

        <nav className="flex flex-col gap-1" aria-label="Primary">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-label={item.label}
                activeOptions={{ exact: item.exact }}
                className="studio-nav-item group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-colors duration-200"
                activeProps={{ className: "studio-nav-item--active text-[#eaf6fa]" }}
                inactiveProps={{ className: "text-[#7f939d] hover:bg-white/[0.045] hover:text-[#d5e4ea]" }}
              >
                {({ isActive }) => (
                  <>
                    <span
                      className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-[#38d9f5] transition-opacity duration-300"
                      style={{ opacity: isActive ? 1 : 0, boxShadow: "0 0 12px #38d9f5" }}
                      aria-hidden="true"
                    />
                    <Icon
                      className={cn(
                        "h-[16px] w-[16px] shrink-0 transition-colors duration-200",
                        isActive ? "text-[#38d9f5]" : "text-[#66787f] group-hover:text-[#9db0bb]",
                      )}
                      aria-hidden="true"
                    />
                    {item.label}
                  </>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Everything the user needs to know about their account, without
            leaving the rail. */}
        <div className="mt-auto flex flex-col gap-4">
          <div className="studio-panel px-4 py-4">
            <div className="flex items-center justify-between">
              <span className="studio-eyebrow">Credits</span>
              <span className="rounded-full border border-[rgba(167,139,250,0.3)] bg-[rgba(167,139,250,0.12)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#c4b5fd]">
                {planLabel}
              </span>
            </div>
            <p className="mt-3 font-display text-[26px] font-bold leading-none tabular-nums text-[#f2f7fa]">
              {loading ? <span className="inline-block h-7 w-16 animate-pulse rounded bg-white/10" /> : balance.toLocaleString()}
            </p>
            <p className="mt-1 text-[11.5px] text-[#66787f]">
              of {allowance.toLocaleString()} monthly
            </p>
            <div className="studio-meter mt-3.5 h-1.5 w-full">
              <motion.div
                className="studio-meter__fill"
                initial={{ width: 0 }}
                animate={{ width: `${percent}%` }}
                transition={{ duration: 1.1, ease: EASE, delay: 0.25 }}
              />
            </div>
          </div>

          <UserMenu showCredits={false} />
        </div>
      </div>
    </motion.aside>
  );
}
