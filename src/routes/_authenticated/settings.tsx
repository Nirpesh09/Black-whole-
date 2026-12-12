import { createFileRoute } from "@tanstack/react-router";
import { IconRail } from "@/components/dashboard-shell/IconRail";
import { DashboardAvatar } from "@/components/dashboard-shell/DashboardAvatar";
import { SettingsView } from "@/components/dashboard-shell/SettingsView";

const SECTION_IDS = [
  "general",
  "account",
  "appearance",
  "usage",
  "billing",
  "earn",
  "developer-api",
  "project-settings",
  "skills",
  "shortcuts",
  "archived",
] as const;

type SectionId = (typeof SECTION_IDS)[number];

export const Route = createFileRoute("/_authenticated/settings")({
  validateSearch: (s: Record<string, unknown>): { section?: SectionId } => {
    const section = typeof s.section === "string" ? s.section : undefined;
    return {
      section:
        section && (SECTION_IDS as readonly string[]).includes(section)
          ? (section as SectionId)
          : undefined,
    };
  },
  head: () => ({
    meta: [{ title: "Settings — Black Whole" }, { name: "robots", content: "noindex, follow" },],
    links: [{ rel: "canonical", href: "https://blackwhole.online/settings" }],
  }),
  component: SettingsPage,
});

/**
 * Settings route — thin wrapper. The Freebuff-style 11-section layout and
 * every section's real content live in SettingsView (dashboard-shell), so the
 * temporary preview route can render the same UI with mock data.
 * `?section=skills` (and friends) deep-links to a section — used by the
 * dashboard's /skills slash command.
 */
function SettingsPage() {
  const { section } = Route.useSearch();
  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      <IconRail avatar={<DashboardAvatar />} />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <SettingsView initialSection={section} />
      </main>
    </div>
  );
}
