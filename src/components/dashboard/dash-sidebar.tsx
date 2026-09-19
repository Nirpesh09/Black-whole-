import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  BarChart3,
  Bot,
  CirclePlus,
  Compass,
  LayoutDashboard,
  Loader2,
  Medal,
  Settings,
  Sparkles,
} from "lucide-react";
import { WarpLogo } from "@/components/WarpLogo";
import { V } from "./v0-theme";

const NAV = [
  { label: "Overview", to: "/dashboard", icon: LayoutDashboard, active: true },
  { label: "Builder", to: "/agent", icon: Bot },
  { label: "Showcase", to: "/showcase", icon: Compass },
  { label: "Usage", to: "/usage", icon: BarChart3 },
  { label: "Badges", to: "/badges", icon: Medal },
] as const;

type RecentProject = { id: string; title: string; published: boolean | null };

export function DashSidebar({
  onCreate,
  creating,
  recent,
  plan,
}: {
  onCreate: () => void;
  creating: boolean;
  recent: RecentProject[];
  plan: string;
}) {
  return (
    <aside
      className="hidden w-64 shrink-0 flex-col border-r px-3.5 py-5 lg:flex"
      style={{ borderColor: V.border, background: "rgba(10,10,14,0.6)", backdropFilter: "blur(20px)" }}
    >
      <Link to="/" className="mb-8 flex items-center gap-2.5 px-2">
        <WarpLogo size={30} animated={false} />
        <span className="text-[15px] font-semibold tracking-[-0.02em]" style={{ color: V.text }}>
          Warp
        </span>
        <span
          className="ml-auto rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest"
          style={{ background: V.panelStrong, color: V.faint }}
        >
          Beta
        </span>
      </Link>

      <button
        type="button"
        onClick={onCreate}
        disabled={creating}
        className="group mb-6 flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-black transition hover:-translate-y-0.5 disabled:opacity-60"
        style={{ background: "linear-gradient(180deg, #ffffff, #dcdce4)", boxShadow: "0 8px 30px -10px rgba(99,102,241,0.55)" }}
      >
        {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <CirclePlus className="h-4 w-4" />}
        New project
      </button>

      <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[0.18em]" style={{ color: V.faint }}>
        Workspace
      </p>
      <nav className="space-y-1">
        {NAV.map((item, i) => {
          const Icon = item.icon;
          const active = "active" in item && item.active;
          return (
            <motion.div key={item.to} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 + i * 0.04 }}>
              <Link
                to={item.to}
                className="group flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition"
                style={active ? { background: V.panelStrong, color: V.text } : { color: V.muted }}
              >
                <Icon className="h-4 w-4" style={{ color: active ? V.indigo : V.faint }} />
                {item.label}
                {active && <span className="ml-auto h-1.5 w-1.5 rounded-full" style={{ background: V.cyan }} />}
              </Link>
            </motion.div>
          );
        })}
      </nav>

      {recent.length > 0 && (
        <div className="mt-7">
          <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[0.18em]" style={{ color: V.faint }}>
            Recent
          </p>
          <div className="space-y-0.5">
            {recent.slice(0, 4).map((p) => (
              <Link
                key={p.id}
                to="/workspace/$projectId"
                params={{ projectId: p.id }}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition hover:bg-white/[0.05]"
                style={{ color: V.muted }}
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: p.published ? V.emerald : V.amber }}
                />
                <span className="truncate">{p.title}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="mt-auto space-y-2 pt-6">
        {plan !== "pro" && (
          <div
            className="relative overflow-hidden rounded-2xl p-4"
            style={{ background: "linear-gradient(135deg, rgba(99,102,241,0.22), rgba(139,92,246,0.14))", border: `1px solid ${V.border}` }}
          >
            <div className="mb-2 flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: V.panelStrong }}>
                <Sparkles className="h-3.5 w-3.5" style={{ color: V.cyan }} />
              </span>
              <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: V.faint }}>
                Warp Pro
              </span>
            </div>
            <p className="text-[13px] font-semibold" style={{ color: V.text }}>
              Unlock frontier models
            </p>
            <p className="mt-1 text-[11.5px] leading-5" style={{ color: V.muted }}>
              More credits, Max mode, priority builds.
            </p>
            <Link
              to="/pricing"
              className="mt-3 flex items-center justify-center rounded-lg px-3 py-2 text-[12px] font-semibold text-black transition hover:opacity-90"
              style={{ background: "#fff" }}
            >
              Upgrade
            </Link>
          </div>
        )}
        <Link
          to="/settings"
          className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition hover:bg-white/[0.05]"
          style={{ color: V.muted }}
        >
          <Settings className="h-4 w-4" style={{ color: V.faint }} />
          Settings
        </Link>
      </div>
    </aside>
  );
}
