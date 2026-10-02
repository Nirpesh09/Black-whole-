import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Coins, FolderOpen, Gauge } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { cn } from "@/lib/utils";
import { CountUp } from "./count-up";
import { EASE, SNAP_SPRING } from "./studio-motion";

const NAV = [
  { to: "/dashboard", label: "Studio", icon: Gauge, exact: true },
  { to: "/projects", label: "Projects", icon: FolderOpen, exact: false },
  { to: "/usage", label: "Usage", icon: Coins, exact: false },
] as const;

export type StudioTopbarProps = {
  balance: number;
  loading: boolean;
};

export function StudioTopbar({ balance, loading }: StudioTopbarProps) {
  return (
    <motion.header
      className="sticky top-0 z-40 border-b border-[rgba(145,213,225,0.1)] bg-[#05070a]/70 backdrop-blur-2xl"
      initial={{ opacity: 0, y: -18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: EASE }}
    >
      <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-3 px-4 sm:gap-5 sm:px-6 lg:px-8">
        <Link to="/" aria-label="Black Hole home" className="shrink-0 rounded-lg">
          <WarpWordmark size={32} />
        </Link>

        {/* Navigation stays reachable at every width — labels collapse to
            icons on small screens rather than the whole bar disappearing. */}
        <nav aria-label="Primary" className="ml-1 flex items-center gap-0.5 sm:ml-2 md:gap-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-label={item.label}
                activeOptions={{ exact: item.exact }}
                activeProps={{ className: "text-[#eaf6fa]" }}
                className={cn(
                  "relative inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#7f939d] transition-colors duration-200 sm:px-3.5",
                  "hover:bg-white/[0.05] hover:text-[#d5e4ea]",
                )}
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="studio-nav-active"
                        className="absolute inset-0 -z-10 rounded-lg border border-[rgba(56,217,245,0.28)] bg-[rgba(56,217,245,0.1)]"
                        transition={SNAP_SPRING}
                      />
                    )}
                    <Icon className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">{item.label}</span>
                  </>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <Link
            to="/usage"
            className="group hidden items-center gap-2 rounded-lg border border-[rgba(145,213,225,0.14)] bg-white/[0.03] py-1.5 pl-3 pr-3.5 transition-all duration-300 hover:border-[rgba(56,217,245,0.4)] hover:bg-[rgba(56,217,245,0.07)] sm:inline-flex"
            aria-label="Credits remaining"
          >
            <span
              className="h-1.5 w-1.5 rounded-full bg-[#38d9f5] shadow-[0_0_10px_#38d9f5]"
              aria-hidden="true"
            />
            <span className="text-[13px] font-semibold tabular-nums text-[#dceaf0]">
              {loading ? "—" : <CountUp value={balance} />}
            </span>
            <span className="text-[12px] text-[#5d707a]">credits</span>
          </Link>

          <UserMenu showCredits={false} />
        </div>
      </div>
    </motion.header>
  );
}
