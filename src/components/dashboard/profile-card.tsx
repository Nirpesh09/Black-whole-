import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { BadgeCheck, LogOut, Settings, UserRound } from "lucide-react";
import { V } from "./v0-theme";

export type ProfileSummary = {
  displayName: string;
  username: string | null;
  email: string | null;
  avatarUrl: string | null;
  plan: string;
  joined: string | null;
  projects: number;
  published: number;
};

export function ProfileCard({ profile, onSignOut }: { profile: ProfileSummary; onSignOut: () => void }) {
  const initials = profile.displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.05 }}
      className="dash-glass rounded-2xl p-5"
    >
      <div className="flex items-start gap-4">
        {profile.avatarUrl ? (
          <img
            src={profile.avatarUrl}
            alt=""
            className="h-14 w-14 rounded-2xl object-cover"
            style={{ border: `1px solid ${V.border}` }}
          />
        ) : (
          <span
            className="grid h-14 w-14 place-items-center rounded-2xl text-[17px] font-semibold"
            style={{ background: "linear-gradient(140deg, #6366f1, #22d3ee)", color: "#07070a" }}
          >
            {initials || <UserRound className="h-6 w-6" />}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[16px] font-semibold tracking-[-0.02em]" style={{ color: V.text }}>
              {profile.displayName}
            </h3>
            {profile.plan === "pro" && (
              <span
                className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest"
                style={{ background: V.panelStrong, color: V.cyan }}
              >
                <BadgeCheck className="h-3 w-3" /> Pro
              </span>
            )}
          </div>
          <p className="truncate text-[12.5px]" style={{ color: V.muted }}>
            {profile.username ? `@${profile.username}` : profile.email}
          </p>
          {profile.joined && (
            <p className="mt-0.5 text-[11.5px]" style={{ color: V.faint }}>
              Member since{" "}
              {new Date(profile.joined).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          ["Projects", profile.projects],
          ["Published", profile.published],
          ["Plan", profile.plan === "pro" ? "Pro" : "Free"],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-xl py-2.5" style={{ background: V.panelStrong }}>
            <p className="text-[15px] font-semibold" style={{ color: V.text }}>
              {value}
            </p>
            <p className="text-[11px]" style={{ color: V.faint }}>
              {label}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex gap-2">
        <Link
          to="/profile"
          className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2 text-[12.5px] font-medium transition hover:opacity-90"
          style={{ background: V.panelStrong, color: V.text }}
        >
          <UserRound className="h-3.5 w-3.5" /> Profile
        </Link>
        <Link
          to="/settings"
          className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2 text-[12.5px] font-medium transition hover:opacity-90"
          style={{ background: V.panelStrong, color: V.text }}
        >
          <Settings className="h-3.5 w-3.5" /> Settings
        </Link>
        <button
          type="button"
          onClick={onSignOut}
          className="grid h-[38px] w-[38px] place-items-center rounded-xl transition hover:opacity-90"
          style={{ background: V.panelStrong, color: V.rose }}
          aria-label="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </motion.section>
  );
}
