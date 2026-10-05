import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { FolderOpen, Gauge } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { CountUp } from "./count-up";
import { EASE } from "./studio-motion";

const MOBILE_NAV = [
  { to: "/dashboard", label: "Studio", icon: Gauge, exact: true },
  { to: "/projects", label: "Projects", icon: FolderOpen, exact: false },
] as const;

export type StudioTopbarProps = {
  balance: number;
  loading: boolean;
};

/**
 * The slim header above the working area. On desktop the sidebar owns
 * navigation, so this reduces to a breadcrumb strip with the date. On
 * small screens it carries the logo and the two destinations that matter.
 */
export function StudioTopbar({ balance, loading }: StudioTopbarProps) {
  const today = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(new Date());

  return (
    <motion.header
      className="sticky top-0 z-40 border-b border-[rgba(145,213,225,0.09)] bg-[#05070a]/72 backdrop-blur-2xl"
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EASE }}
    >
      <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-3 px-4 sm:px-6 lg:px-10">
        {/* Mobile: the sidebar is hidden, so the brand and the two key
            destinations live here instead. */}
        <Link to="/" aria-label="Black Whole home" className="rounded-lg lg:hidden">
          <WarpWordmark size={28} />
        </Link>

        <nav aria-label="Primary" className="ml-1 flex items-center gap-1 lg:hidden">
          {MOBILE_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-label={item.label}
                activeOptions={{ exact: item.exact }}
                className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-200"
                activeProps={{ className: "bg-[rgba(56,217,245,0.1)] text-[#eaf6fa]" }}
                inactiveProps={{ className: "text-[#7f939d] hover:bg-white/[0.05] hover:text-[#d5e4ea]" }}
              >
                <Icon className="h-[14px] w-[14px]" aria-hidden="true" />
                <span className="hidden xs:inline sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Desktop: a quiet strip — what page this is, and what day it is. */}
        <div className="hidden items-center gap-3 lg:flex" aria-hidden="true">
          <span className="h-1.5 w-1.5 rounded-full bg-[#38d9f5] shadow-[0_0_10px_#38d9f5]" />
          <span className="text-[12.5px] font-semibold uppercase tracking-[0.18em] text-[#66787f]">
            Studio
          </span>
        </div>

        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-[12.5px] text-[#5d707a] lg:inline">{today}</span>
          <Link
            to="/usage"
            className="inline-flex items-center gap-2 rounded-lg border border-[rgba(145,213,225,0.14)] bg-white/[0.03] py-1.5 pl-3 pr-3 transition-all duration-300 hover:border-[rgba(56,217,245,0.4)] hover:bg-[rgba(56,217,245,0.07)] lg:hidden"
            aria-label="Credits remaining"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#38d9f5] shadow-[0_0_10px_#38d9f5]" aria-hidden="true" />
            <span className="text-[13px] font-semibold tabular-nums text-[#dceaf0]">
              {loading ? "—" : <CountUp value={balance} />}
            </span>
            <span className="text-[12px] text-[#5d707a]">credits</span>
          </Link>
          <div className="lg:hidden">
            <UserMenu showCredits={false} />
          </div>
        </div>
      </div>
    </motion.header>
  );
}
