import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Gauge, FolderOpen, Github } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { GithubDialog, useGithubStatus } from "@/components/github/GithubDialog";
import { CountUp } from "./count-up";
import { EASE } from "./studio-motion";

export type EmergentTopbarProps = {
  /** Ultra runs left — the only metered resource (Premium plan). */
  ultraRuns: number;
  /** Premium users see the meter; Free/Pro builds are unmetered, so no pill. */
  showUltra: boolean;
  loading: boolean;
};

/**
 * The whole navigation, in one quiet strip: brand left, the two places a
 * builder goes every day, and the one number that matters — Ultra runs for
 * Premium members — on the right. No sidebar, nothing else competing.
 */
export function EmergentTopbar({ ultraRuns, showUltra, loading }: EmergentTopbarProps) {
  const [ghOpen, setGhOpen] = useState(false);
  // Same query key the dialog uses, so the dot and the panel share one cache.
  const gh = useGithubStatus();
  const ghConnected = !!gh.data?.connected;
  return (
    <motion.header
      className="sticky top-0 z-40 border-b border-[rgba(145,213,225,0.08)] bg-[#05070a]/75 backdrop-blur-2xl"
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: EASE }}
    >
      <div className="mx-auto flex h-14 max-w-[1080px] items-center gap-3 px-4 sm:px-6">
        <Link to="/" aria-label="Black Whole home" className="shrink-0 rounded-lg">
          <WarpWordmark size={26} />
        </Link>

        <nav aria-label="Primary" className="ml-1 flex items-center gap-1.5">
          <Link
            to="/dashboard"
            aria-label="Studio"
            activeOptions={{ exact: true }}
            className="inline-flex items-center gap-2 rounded-full border border-[rgba(56,217,245,0.28)] bg-[rgba(56,217,245,0.10)] px-3 py-1.5 text-[12.5px] font-semibold text-[#aee9f8] transition-colors duration-200 hover:bg-[rgba(56,217,245,0.16)]"
          >
            <Gauge className="h-[14px] w-[14px]" aria-hidden="true" />
            Studio
          </Link>
          <Link
            to="/projects"
            aria-label="Projects"
            className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-medium text-[#7f939d] transition-colors duration-200 hover:bg-white/[0.05] hover:text-[#d5e4ea]"
          >
            <FolderOpen className="h-[14px] w-[14px]" aria-hidden="true" />
            Projects
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <button
            type="button"
            onClick={() => setGhOpen(true)}
            aria-label={ghConnected ? "GitHub" : "Connect GitHub"}
            title={ghConnected ? "GitHub" : "Connect GitHub"}
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.10] text-[#aebfc9] transition-colors duration-200 hover:bg-white/[0.05] hover:text-white"
          >
            <Github className="h-[15px] w-[15px]" aria-hidden="true" />
            {!ghConnected && !gh.isLoading && (
              <span
                className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#ffc46b] shadow-[0_0_8px_rgba(255,196,107,0.9)]"
                aria-hidden="true"
              />
            )}
          </button>
          {showUltra && (
            <Link
              to="/usage"
              aria-label="Ultra runs remaining"
              className="inline-flex items-center gap-2 rounded-full border border-[rgba(255,196,107,0.25)] bg-white/[0.03] py-1.5 pl-3 pr-3.5 transition-all duration-300 hover:border-[rgba(255,196,107,0.5)] hover:bg-[rgba(255,196,107,0.06)]"
            >
              <span
                className="h-[9px] w-[9px] rounded-full bg-[#ffc46b] shadow-[0_0_8px_rgba(255,196,107,0.8)]"
                aria-hidden="true"
              />
              <span className="text-[13px] font-semibold tabular-nums text-[#f4e3c4]">
                {loading ? "—" : <CountUp value={ultraRuns} />}
              </span>
              <span className="hidden text-[11.5px] text-[#8a929a] sm:inline">Ultra runs</span>
            </Link>
          )}
          <UserMenu showCredits={false} />
        </div>
      </div>

      <GithubDialog open={ghOpen} onOpenChange={setGhOpen} />
    </motion.header>
  );
}
