import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  BarChart3,
  Bot,
  CheckCircle2,
  ChevronRight,
  CirclePlus,
  Clock3,
  ExternalLink,
  FolderKanban,
  Globe2,
  LayoutDashboard,
  Loader2,
  Search,
  Settings,
  Sparkles,
  TrendingUp,
  WandSparkles,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import { CosmicWordmark } from "@/components/cosmic/cosmic-logo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { getUsageStats } from "@/lib/user.functions";
import { createProject, listProjects } from "@/lib/projects.functions";
import { useMe } from "@/hooks/use-me";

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

const navItems = [
  { label: "Overview", to: "/dashboard", icon: LayoutDashboard },
  { label: "Builder", to: "/agent", icon: Bot },
  { label: "Showcase", to: "/showcase", icon: WandSparkles },
  { label: "Usage", to: "/usage", icon: BarChart3 },
] as const;

const spring = { type: "spring", stiffness: 260, damping: 24 };

function formatDate(value: string | null) {
  if (!value) return "Just now";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date);
}

function projectTitle(project: Project) {
  return project.name && project.name !== "New Project"
    ? project.name
    : project.prompt?.split(/\s+/).slice(0, 5).join(" ") || "Untitled project";
}

function Dashboard() {
  const navigate = useNavigate();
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
  const filteredProjects = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return projects;
    return projects.filter((project) =>
      `${projectTitle(project)} ${project.prompt ?? ""}`.toLowerCase().includes(needle),
    );
  }, [projects, search]);

  const publishedCount = projects.filter((project) => project.published).length;
  const usage = usageQuery.data;
  const usedPct = usage?.usedPercent ?? 0;
  const balance = me?.credits?.balance ?? usage?.balance ?? 0;
  const displayName = me?.profile?.display_name?.split(" ")[0] || "Builder";

  async function startProject() {
    setCreating(true);
    try {
      const project = (await makeProject({ data: { prompt: "New project" } })) as { id: string };
      navigate({ to: "/workspace/$projectId", params: { projectId: project.id } });
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="min-h-screen overflow-hidden bg-[#f7f8fc] text-[#171925]">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-40 h-[32rem] w-[32rem] rounded-full bg-violet-200/40 blur-3xl" />
        <div className="absolute right-[-12rem] top-20 h-[28rem] w-[28rem] rounded-full bg-cyan-100/60 blur-3xl" />
        <div className="absolute bottom-[-18rem] left-1/3 h-[32rem] w-[32rem] rounded-full bg-fuchsia-100/50 blur-3xl" />
      </div>

      <div className="relative flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-black/[0.06] bg-white/75 px-4 py-5 backdrop-blur-xl lg:flex lg:flex-col">
          <Link to="/" className="mb-10 flex items-center gap-2.5 px-3">
            <CosmicWordmark size={30} />
            <span className="text-[15px] font-semibold tracking-[-0.03em] text-[#202133]">Warp</span>
          </Link>

          <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#9a9caf]">
            Workspace
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.to === "/dashboard";
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-[#1d2034] text-white shadow-lg shadow-indigo-950/15"
                      : "text-[#6f7181] hover:bg-[#f1f2f8] hover:text-[#24263a]"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? "text-violet-200" : "text-[#999bab]"}`} />
                  {item.label}
                  {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-cyan-300" />}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto space-y-3">
            <div className="overflow-hidden rounded-2xl bg-[#1d2034] p-4 text-white shadow-xl shadow-indigo-950/15">
              <div className="mb-4 flex items-center justify-between">
                <span className="rounded-full bg-white/10 p-2"><Sparkles className="h-4 w-4 text-cyan-200" /></span>
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">Warp AI</span>
              </div>
              <p className="text-sm font-semibold">Turn the next idea into a real site.</p>
              <p className="mt-1 text-xs leading-5 text-white/55">Your agent is ready to plan, build, and publish.</p>
              <button
                type="button"
                onClick={startProject}
                disabled={creating}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-3 py-2.5 text-xs font-semibold text-[#272943] transition hover:bg-cyan-50 disabled:opacity-60"
              >
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CirclePlus className="h-3.5 w-3.5" />}
                New project
              </button>
            </div>
            <Link to="/settings" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#747686] hover:bg-[#f1f2f8] hover:text-[#24263a]">
              <Settings className="h-4 w-4 text-[#999bab]" />
              Settings
            </Link>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-[4.5rem] items-center justify-between border-b border-black/[0.06] bg-[#f7f8fc]/75 px-5 backdrop-blur-xl sm:px-8">
            <div className="flex items-center gap-3 lg:hidden">
              <Link to="/"><CosmicWordmark size={29} /></Link>
              <span className="text-sm font-semibold">Warp</span>
            </div>
            <div className="hidden items-center gap-2 text-xs text-[#999bab] lg:flex">
              <span>Workspace</span><ChevronRight className="h-3.5 w-3.5" /><span className="font-medium text-[#292b3f]">Overview</span>
            </div>
            <div className="ml-auto flex items-center gap-3">
              <Link to="/usage" className="hidden items-center gap-2 rounded-full border border-black/[0.07] bg-white/80 px-3 py-1.5 text-xs font-medium text-[#646678] shadow-sm transition hover:border-indigo-200 hover:text-indigo-600 sm:flex">
                <Zap className="h-3.5 w-3.5 text-indigo-500" /> {balance} credits
              </Link>
              <UserMenu />
            </div>
          </header>

          <div className="mx-auto max-w-[1380px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={spring} className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div>
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-200/70 bg-white/70 px-3 py-1.5 text-[11px] font-semibold text-indigo-600 shadow-sm">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> Your creative command center
                </div>
                <h1 className="text-4xl font-semibold tracking-[-0.065em] text-[#171925] sm:text-5xl">Good to see you, {displayName}<span className="text-indigo-500">.</span></h1>
                <p className="mt-2 max-w-xl text-sm leading-6 text-[#77798b]">Keep momentum across your projects. Your next polished website is one prompt away.</p>
              </div>
              <button type="button" onClick={startProject} disabled={creating} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#22253b] px-5 py-3 text-sm font-semibold text-white shadow-xl shadow-indigo-950/15 transition hover:-translate-y-0.5 hover:bg-[#30334d] disabled:opacity-60">
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <CirclePlus className="h-4 w-4" />}
                Start a project
              </button>
            </motion.div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Total projects" value={projectsQuery.isLoading ? "—" : String(projects.length)} detail="Across your workspace" icon={FolderKanban} accent="violet" delay={0.04} />
              <MetricCard label="Published sites" value={projectsQuery.isLoading ? "—" : String(publishedCount)} detail={publishedCount ? "Live on the web" : "Ready when you are"} icon={Globe2} accent="cyan" delay={0.09} />
              <MetricCard label="Credits remaining" value={String(balance)} detail={`${usedPct}% used this month`} icon={Zap} accent="amber" delay={0.14} />
              <MetricCard label="Build activity" value={String(usage?.recentActivity?.filter((entry) => entry.delta < 0).length ?? 0)} detail="Builds this month" icon={TrendingUp} accent="rose" delay={0.19} />
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.8fr)]">
              <motion.section initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.22 }} className="rounded-3xl border border-black/[0.06] bg-white/80 p-5 shadow-[0_18px_60px_-32px_rgba(39,42,80,0.28)] sm:p-6">
                <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-lg font-semibold tracking-[-0.04em]">Your projects</p>
                    <p className="mt-1 text-xs text-[#9294a3]">Pick up where you left off.</p>
                  </div>
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#aaaaba]" />
                    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects" className="h-9 w-full rounded-xl border border-black/[0.07] bg-[#fafbfe] pl-9 pr-3 text-xs text-[#303246] outline-none transition placeholder:text-[#aaaaba] focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100/60" />
                  </div>
                </div>
                {projectsQuery.isLoading ? (
                  <div className="grid gap-3 sm:grid-cols-2">{[1, 2, 3, 4].map((item) => <div key={item} className="h-32 animate-pulse rounded-2xl bg-[#f1f2f7]" />)}</div>
                ) : filteredProjects.length ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {filteredProjects.slice(0, 6).map((project, index) => <ProjectCard key={project.id} project={project} index={index} />)}
                  </div>
                ) : (
                  <EmptyProjects onCreate={startProject} creating={creating} hasSearch={Boolean(search)} />
                )}
                {filteredProjects.length > 6 && <p className="mt-4 text-center text-xs text-[#999bab]">Showing your 6 most recent projects</p>}
              </motion.section>

              <div className="space-y-6">
                <motion.section initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.28 }} className="relative overflow-hidden rounded-3xl bg-[#22253b] p-6 text-white shadow-[0_24px_70px_-30px_rgba(36,39,70,0.7)]">
                  <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-cyan-300/20 blur-2xl" />
                  <div className="relative">
                    <div className="flex items-start justify-between">
                      <div><p className="text-lg font-semibold tracking-[-0.04em]">Usage health</p><p className="mt-1 text-xs text-white/50">Monthly build allowance</p></div>
                      <div className="rounded-xl bg-white/10 p-2.5"><Zap className="h-4 w-4 text-cyan-200" /></div>
                    </div>
                    <div className="my-6 flex items-center gap-5">
                      <UsageRing percent={usedPct} />
                      <div><p className="text-3xl font-semibold tracking-[-0.06em]">{balance}</p><p className="text-xs text-white/50">credits available</p></div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-white/50"><span>{usage?.monthlySpend ?? 0} spent</span><span>Resets {usage?.nextReset ? formatDate(usage.nextReset) : "next month"}</span></div>
                    <Link to="/usage" className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15">View usage details <ArrowUpRight className="h-3.5 w-3.5" /></Link>
                  </div>
                </motion.section>

                <motion.section initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.34 }} className="rounded-3xl border border-black/[0.06] bg-white/80 p-6 shadow-[0_18px_60px_-32px_rgba(39,42,80,0.28)]">
                  <div className="mb-4 flex items-center justify-between"><div><p className="text-base font-semibold tracking-[-0.035em]">Recent activity</p><p className="mt-1 text-xs text-[#9294a3]">Your latest agent actions</p></div><Clock3 className="h-4 w-4 text-[#a3a5b2]" /></div>
                  {usage?.recentActivity?.length ? <div className="space-y-3">{usage.recentActivity.slice(0, 4).map((entry, index) => <div key={`${entry.created_at}-${index}`} className="flex items-center gap-3"><div className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${entry.delta < 0 ? "bg-rose-50 text-rose-500" : "bg-emerald-50 text-emerald-500"}`}>{entry.delta < 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium text-[#454759]">{entry.reason}</p><p className="mt-0.5 text-[10px] text-[#a1a3b0]">{formatDate(entry.created_at)}</p></div><span className={`text-xs font-semibold ${entry.delta < 0 ? "text-rose-500" : "text-emerald-500"}`}>{entry.delta > 0 ? "+" : ""}{entry.delta}</span></div>)}</div> : <div className="rounded-2xl bg-[#f7f8fc] p-4 text-center text-xs text-[#9294a3]">Your build activity will appear here.</div>}
                  <Link to="/usage" className="mt-4 flex items-center justify-center gap-1 text-xs font-semibold text-indigo-500 hover:text-indigo-700">See all activity <ChevronRight className="h-3.5 w-3.5" /></Link>
                </motion.section>
              </div>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-3">
              <QuickAction icon={Bot} title="Open the builder" detail="Build from a prompt" to="/agent" />
              <QuickAction icon={Globe2} title="Explore showcase" detail="See what others shipped" to="/showcase" />
              <QuickAction icon={ExternalLink} title="Manage your profile" detail="Tune your workspace" to="/settings" />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function MetricCard({ label, value, detail, icon: Icon, accent, delay }: { label: string; value: string; detail: string; icon: typeof Zap; accent: "violet" | "cyan" | "amber" | "rose"; delay: number }) {
  const accents = { violet: "bg-violet-50 text-violet-600", cyan: "bg-cyan-50 text-cyan-600", amber: "bg-amber-50 text-amber-600", rose: "bg-rose-50 text-rose-600" };
  return <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay }} className="group rounded-2xl border border-black/[0.06] bg-white/80 p-5 shadow-[0_12px_40px_-26px_rgba(39,42,80,0.28)] transition hover:-translate-y-1 hover:shadow-[0_18px_50px_-24px_rgba(39,42,80,0.3)]"><div className="flex items-start justify-between"><span className={`grid h-9 w-9 place-items-center rounded-xl ${accents[accent]}`}><Icon className="h-4 w-4" /></span><ArrowUpRight className="h-4 w-4 text-[#c6c7d1] transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-indigo-400" /></div><p className="mt-5 text-2xl font-semibold tracking-[-0.06em] text-[#202236]">{value}</p><p className="mt-1 text-xs font-medium text-[#707283]">{label}</p><p className="mt-1 text-[11px] text-[#a1a3b0]">{detail}</p></motion.div>;
}

function ProjectCard({ project, index }: { project: Project; index: number }) {
  return <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring, delay: 0.25 + index * 0.045 }}><Link to="/workspace/$projectId" params={{ projectId: project.id }} className="group relative block overflow-hidden rounded-2xl border border-black/[0.06] bg-[#fbfbfe] p-4 transition hover:-translate-y-1 hover:border-indigo-200 hover:bg-white hover:shadow-[0_14px_40px_-22px_rgba(74,76,145,0.45)]"><div className="mb-4 flex items-center justify-between"><div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-100 to-cyan-100 text-indigo-600"><Sparkles className="h-4 w-4" /></div><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${project.published ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"}`}>{project.published ? "Published" : "Draft"}</span></div><p className="truncate text-sm font-semibold text-[#383a4c]">{projectTitle(project)}</p><p className="mt-1 truncate text-xs text-[#9799a8]">{project.prompt || "Ready for your next idea"}</p><div className="mt-4 flex items-center justify-between text-[10px] text-[#a2a4b2]"><span>Updated {formatDate(project.updated_at)}</span><ChevronRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" /></div></Link></motion.div>;
}

function EmptyProjects({ onCreate, creating, hasSearch }: { onCreate: () => void; creating: boolean; hasSearch: boolean }) {
  return <div className="rounded-2xl border border-dashed border-black/[0.1] bg-[#fafbfe] px-6 py-12 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-indigo-50 text-indigo-500"><FolderKanban className="h-5 w-5" /></div><p className="mt-4 text-sm font-semibold text-[#404254]">{hasSearch ? "No matching projects" : "Your workspace is ready"}</p><p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-[#9698a6]">{hasSearch ? "Try another search term." : "Start with a prompt and let Warp turn your idea into something real."}</p>{!hasSearch && <button type="button" onClick={onCreate} disabled={creating} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#22253b] px-4 py-2.5 text-xs font-semibold text-white">{creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CirclePlus className="h-3.5 w-3.5" />} Create your first project</button>}</div>;
}

function UsageRing({ percent }: { percent: number }) {
  const safePercent = Math.min(100, Math.max(0, percent));
  return <div className="relative grid h-[82px] w-[82px] place-items-center rounded-full" style={{ background: `conic-gradient(#67e8f9 ${safePercent * 3.6}deg, rgba(255,255,255,0.12) 0deg)` }}><div className="grid h-[66px] w-[66px] place-items-center rounded-full bg-[#22253b]"><span className="text-sm font-semibold">{safePercent}%</span></div></div>;
}

function QuickAction({ icon: Icon, title, detail, to }: { icon: typeof Bot; title: string; detail: string; to: "/agent" | "/showcase" | "/settings" }) {
  return <Link to={to} className="group flex items-center gap-4 rounded-2xl border border-black/[0.06] bg-white/75 p-4 transition hover:-translate-y-0.5 hover:border-indigo-200 hover:bg-white"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f0efff] text-indigo-500 transition group-hover:bg-indigo-500 group-hover:text-white"><Icon className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-[#444658]">{title}</span><span className="mt-0.5 block text-xs text-[#999bab]">{detail}</span></span><ChevronRight className="h-4 w-4 text-[#c2c3ce] transition group-hover:translate-x-0.5 group-hover:text-indigo-500" /></Link>;
}