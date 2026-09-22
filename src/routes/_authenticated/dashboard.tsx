import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { getUsageStats } from "@/lib/user.functions";
import { createProject, listProjects } from "@/lib/projects.functions";
import { useMe } from "@/hooks/use-me";
import { cleanSignOut } from "@/lib/sign-out";
import { DashBackground } from "@/components/dashboard/dash-background";
import { DashSidebar } from "@/components/dashboard/dash-sidebar";
import { DashTopbar } from "@/components/dashboard/dash-topbar";
import { PromptComposer } from "@/components/dashboard/prompt-composer";
import { MetricRow } from "@/components/dashboard/metric-row";
import { ProjectGallery, type GalleryProject } from "@/components/dashboard/project-gallery";
import { InsightRail, type ActivityItem } from "@/components/dashboard/insight-rail";
import { CommunityStrip } from "@/components/dashboard/community-strip";
import { ActivityChart, type LedgerEntry } from "@/components/dashboard/activity-chart";
import { ProjectsTable, type TableProject } from "@/components/dashboard/projects-table";
import { ProfileCard } from "@/components/dashboard/profile-card";
import { useDashTheme } from "@/components/dashboard/use-dash-theme";
import { V, greeting } from "@/components/dashboard/v0-theme";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Warp AI" },
      {
        name: "description",
        content: "See your Warp projects, usage, and publishing activity in one place.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Dashboard,
});

type Project = {
  id: string;
  name: string | null;
  slug: string | null;
  status: string | null;
  published: boolean | null;
  updated_at: string | null;
  prompt: string | null;
};

function projectTitle(project: Project) {
  return project.name && project.name !== "New Project"
    ? project.name
    : project.prompt?.split(/\s+/).slice(0, 5).join(" ") || "Untitled project";
}

function Dashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { theme, toggle } = useDashTheme();
  const { data: me } = useMe();
  const fetchProjects = useServerFn(listProjects);
  const fetchUsage = useServerFn(getUsageStats);
  const makeProject = useServerFn(createProject);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);

  const projectsQuery = useQuery({
    queryKey: ["dashboard-projects"],
    queryFn: async () => (await fetchProjects()) as Project[],
    staleTime: 20_000,
  });
  const usageQuery = useQuery({
    queryKey: ["usage-stats"],
    queryFn: () => fetchUsage(),
    staleTime: 20_000,
  });

  const projects = projectsQuery.data ?? [];
  const usage = usageQuery.data;

  const gallery: GalleryProject[] = useMemo(
    () =>
      projects.map((p) => ({
        id: p.id,
        title: projectTitle(p),
        description: p.prompt,
        published: p.published,
        updated_at: p.updated_at,
        slug: p.slug,
      })),
    [projects],
  );

  const recent = useMemo(
    () => gallery.map((p) => ({ id: p.id, title: p.title, published: p.published })),
    [gallery],
  );

  const activity: ActivityItem[] = useMemo(
    () =>
      [...projects]
        .sort((a, b) => new Date(b.updated_at ?? 0).getTime() - new Date(a.updated_at ?? 0).getTime())
        .map((p) => ({
          id: p.id,
          title: projectTitle(p),
          published: p.published,
          updated_at: p.updated_at,
        })),
    [projects],
  );

  const publishedCount = projects.filter((p) => p.published).length;
  const usedPct = usage?.usedPercent ?? 0;
  const balance = me?.credits?.balance ?? usage?.balance ?? 0;
  const monthlySpend = usage?.monthlySpend ?? 0;
  const buildCount = usage?.recentActivity?.filter((entry) => entry.delta < 0).length ?? 0;
  const displayName = me?.profile?.display_name?.split(" ")[0] || "Builder";
  const plan = me?.profile?.plan ?? "free";
  const ledger = (usage?.recentActivity ?? []) as LedgerEntry[];

  const tableRows: TableProject[] = useMemo(
    () =>
      projects.map((p) => ({
        id: p.id,
        title: projectTitle(p),
        status: p.status,
        published: p.published,
        updated_at: p.updated_at,
      })),
    [projects],
  );

  const profile = {
    displayName: me?.profile?.display_name || "Builder",
    username: (me?.profile as { username?: string | null } | undefined)?.username ?? null,
    email: (me?.profile as { email?: string | null } | undefined)?.email ?? null,
    avatarUrl: (me?.profile as { avatar_url?: string | null } | undefined)?.avatar_url ?? null,
    plan,
    joined: (me?.profile as { created_at?: string | null } | undefined)?.created_at ?? null,
    projects: projects.length,
    published: publishedCount,
  };

  async function startProject(prompt = "New project") {
    if (creating) return;
    setCreating(true);
    try {
      const project = (await makeProject({ data: { prompt } })) as { id: string };
      // `fresh` tells the workspace this prompt has not been run yet, so the
      // agent starts on it immediately instead of showing a silent bubble.
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: prompt !== "New project" },
      });
    } finally {
      setCreating(false);
    }
  }

  return (
    <div
      className="dash-root relative min-h-screen"
      data-theme={theme}
      style={{ background: V.bg, color: V.text }}
    >
      <DashBackground />

      <div className="relative flex min-h-screen">
        <DashSidebar onCreate={() => startProject()} creating={creating} recent={recent} plan={plan} />

        <main className="min-w-0 flex-1">
          <DashTopbar
            balance={balance}
            search={search}
            onSearch={setSearch}
            theme={theme}
            onToggleTheme={toggle}
          />

          <div className="mx-auto max-w-[1400px] px-5 py-9 sm:px-8 lg:px-10">
            <PromptComposer
              displayName={displayName}
              greeting={greeting()}
              creating={creating}
              onSubmit={(prompt) => startProject(prompt)}
            />

            <div className="mt-12">
              <MetricRow
                totalProjects={projects.length}
                publishedCount={publishedCount}
                balance={balance}
                usedPct={usedPct}
                buildCount={buildCount}
                loading={projectsQuery.isLoading}
              />
            </div>

            <div className="mt-8">
              <ActivityChart ledger={ledger} />
            </div>

            <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
              <ProjectGallery
                projects={gallery}
                loading={projectsQuery.isLoading}
                onCreate={() => startProject()}
                creating={creating}
                query={search}
              />
              <div className="space-y-6">
                <ProfileCard
                  profile={profile}
                  onSignOut={() => void cleanSignOut(queryClient, (opts) => navigate(opts as never))}
                />
                <InsightRail
                  balance={balance}
                  used={monthlySpend}
                  total={balance + monthlySpend}
                  activity={activity}
                  onTemplate={(label) => startProject(`Build a ${label}`)}
                />
              </div>
            </div>

            <div className="mt-8">
              <ProjectsTable projects={tableRows} loading={projectsQuery.isLoading} />
            </div>

            <div className="mt-10">
              <CommunityStrip />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
