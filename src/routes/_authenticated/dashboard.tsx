import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUp, Bot, Code2, Globe2, Plus, Search, Sparkles, Zap } from "lucide-react";
import { createProject, listProjects } from "@/lib/projects.functions";
import { useMe } from "@/hooks/use-me";
import { WarpWordmark } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { InvitesPanel } from "@/components/dashboard/InvitesPanel";
import { StudioOnboarding } from "@/components/dashboard/StudioOnboarding";
import { WarpStudioExpansion } from "@/components/dashboard/WarpStudioExpansion";
import { Button } from "@/components/ui/button";
import { AdStrip } from "@/components/ads/AdStrip";
import { BlackHole } from "@/components/ui/black-hole";
import { ModelPicker, useModelChoice } from "@/components/agent/ModelPicker";
import { useBuildPreferences } from "@/hooks/use-build-preferences";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Black Hole" },
      {
        name: "description",
        content: "Start a Black Hole build and continue your most recent AI-generated projects.",
      },
      { property: "og:title", content: "Dashboard — Black Hole" },
      { property: "og:description", content: "Start a Black Hole build and continue your most recent AI-generated projects." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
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
  preview_html: string | null;
};

function projectTitle(project: Project) {
  return project.name && project.name !== "New Project"
    ? project.name
    : project.prompt?.split(/\s+/).slice(0, 5).join(" ") || "Untitled project";
}

function safePreview(html?: string | null) {
  return (html ?? "<style>body{background:#0b1013}</style>")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+\s*=\s*(["'])[^"']*\1/gi, "");
}

function Dashboard() {
  const navigate = useNavigate();
  const { data: me } = useMe();
  const fetchProjects = useServerFn(listProjects);
  const makeProject = useServerFn(createProject);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);

  const projectsQuery = useQuery({
    queryKey: ["dashboard-projects"],
    queryFn: async () => (await fetchProjects()) as Project[],
    staleTime: 20_000,
  });
  const projects = projectsQuery.data ?? [];

  const visibleProjects = useMemo(() => projects.filter((p) => {
    const needle = search.trim().toLowerCase();
    return !needle || projectTitle(p).toLowerCase().includes(needle) || p.prompt?.toLowerCase().includes(needle);
  }), [projects, search]);
  const [prompt, setPrompt] = useState("");
  const { modelId, choose } = useModelChoice();
  const { mode, setMode, reasoning, setReasoning } = useBuildPreferences();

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
    <div className="workspace-root min-h-screen overflow-x-clip bg-background text-foreground">
      <StudioOnboarding userId={me?.userId ?? null} />
      <section className="relative min-h-[720px] border-b border-border">
        <BlackHole />
        <div className="studio-grid pointer-events-none absolute inset-0 opacity-50" />
      <header className="relative z-30 border-b border-white/10 bg-[#050607]/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-8">
          <Link to="/" aria-label="Black Hole home"><WarpWordmark /></Link>
          <span className="hidden h-5 w-px bg-white/15 sm:block" />
          <span className="hidden text-xs font-semibold uppercase tracking-[.18em] text-muted-foreground sm:block">Build studio</span>
          <div className="relative ml-auto hidden w-full max-w-xs sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects" className="h-9 w-full rounded-xl border border-white/10 bg-white/5 pl-9 pr-3 text-sm outline-none focus:border-primary/50" />
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/agent"><Bot className="h-4 w-4" /><span className="hidden sm:inline">Superagent</span></Link>
          </Button>
          {(me?.profile?.plan === "pro" || me?.profile?.plan === "premium") && (
            <Button asChild variant="ghost" size="sm">
              <Link to="/usage"><Zap className="h-4 w-4 text-warning" />{me?.credits?.balance ?? 0}</Link>
            </Button>
          )}
          <UserMenu showCredits={false} />
        </div>
      </header>

      <main className="relative z-10 mx-auto flex max-w-7xl flex-col items-center px-4 pb-16 pt-24 text-center sm:px-8 sm:pt-32">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[.18em] text-primary">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary shadow-[0_0_14px_#38d9f5]" /> AI engineering workspace
        </div>
        <h1 className="max-w-4xl font-display text-4xl font-bold tracking-[-.045em] sm:text-6xl lg:text-7xl">
          Describe it. <span className="text-primary">Black Hole builds it.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">Turn a product idea into working code, live preview, checks, and a publishable site in one inspectable workspace.</p>

        <form onSubmit={(event) => { event.preventDefault(); const text = prompt.trim(); if (text) void startProject(text); }} className="studio-glass mt-10 w-full max-w-3xl rounded-[28px] p-2 text-left">
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Build a polished analytics dashboard for a climate startup…" rows={4} className="min-h-28 w-full resize-none bg-transparent px-4 pt-4 text-base leading-7 text-foreground outline-none placeholder:text-slate-500 sm:text-lg" />
          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 p-2">
            <button type="button" className="flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-xs text-slate-300 hover:border-primary/30 hover:text-white"><Plus className="h-4 w-4" /> Attach</button>
            <div className="flex rounded-xl border border-white/10 bg-white/5 p-1">
              {(["build", "plan"] as const).map((item) => <button key={item} type="button" onClick={() => setMode(item)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${mode === item ? "bg-primary text-primary-foreground" : "text-slate-400"}`}>{item}</button>)}
            </div>
            <select aria-label="Reasoning level" value={reasoning} onChange={(e) => setReasoning(e.target.value as typeof reasoning)} className="h-9 rounded-xl border border-white/10 bg-[#111619] px-3 text-xs font-semibold text-slate-300 outline-none">
              <option value="standard">Standard reasoning</option><option value="deep">Deep reasoning</option><option value="expert">Expert reasoning</option>
            </select>
            <ModelPicker value={modelId} onChange={choose} />
            <button type="submit" disabled={!prompt.trim() || creating} aria-label="Start building" className="ml-auto grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-[0_0_25px_rgba(56,217,245,.3)] transition hover:scale-[1.03] disabled:opacity-40"><ArrowUp className="h-4 w-4" /></button>
          </div>
        </form>
        <div className="mt-5 flex flex-wrap justify-center gap-2 text-xs text-slate-400">
          <button onClick={() => setPrompt("Build a conversion-focused SaaS landing page with pricing and testimonials")} className="rounded-full border border-white/10 bg-black/30 px-3 py-1.5 hover:border-primary/30 hover:text-white"><Globe2 className="mr-1 inline h-3 w-3" /> SaaS launch</button>
          <button onClick={() => setPrompt("Build a responsive project dashboard with analytics, tasks, and team activity")} className="rounded-full border border-white/10 bg-black/30 px-3 py-1.5 hover:border-primary/30 hover:text-white"><Code2 className="mr-1 inline h-3 w-3" /> Product dashboard</button>
          <button onClick={() => setPrompt("Design an editorial portfolio with bold typography and smooth interactions")} className="rounded-full border border-white/10 bg-black/30 px-3 py-1.5 hover:border-primary/30 hover:text-white"><Sparkles className="mr-1 inline h-3 w-3" /> Creative portfolio</button>
        </div>
      </main>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-8">
        <InvitesPanel />
        <div className="mb-6 mt-10 flex items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-primary">Your work</p><h2 className="mt-2 font-display text-2xl font-bold">Recent projects</h2></div><Button onClick={() => void startProject()} disabled={creating} variant="outline"><Plus className="h-4 w-4" /> New project</Button></div>
        {projectsQuery.isLoading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0,1,2].map((n) => <div key={n} className="h-64 animate-pulse rounded-2xl bg-card" />)}</div> : visibleProjects.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{visibleProjects.map((project) => <Link key={project.id} to="/workspace/$projectId" params={{ projectId: project.id }} className="studio-panel group overflow-hidden rounded-2xl text-left transition hover:-translate-y-1 hover:border-primary/40"><div className="h-40 overflow-hidden border-b border-border bg-black"><iframe title={`${projectTitle(project)} preview`} srcDoc={safePreview(project.preview_html)} sandbox="" className="pointer-events-none h-[320px] w-[200%] origin-top-left scale-50 bg-white" /></div><div className="p-4"><div className="flex items-center justify-between gap-3"><h3 className="truncate font-display font-semibold">{projectTitle(project)}</h3>{project.published && <span className="rounded-full bg-primary/10 px-2 py-1 text-[9px] font-bold uppercase text-primary">Live</span>}</div><p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">{project.prompt || "Start building this project"}</p><p className="mt-4 text-[10px] uppercase tracking-wider text-slate-600">{project.updated_at ? new Date(project.updated_at).toLocaleDateString() : "Draft"}</p></div></Link>)}</div>
        ) : <div className="studio-panel rounded-2xl py-16 text-center"><p className="font-display text-lg font-semibold">No matching projects</p><p className="mt-2 text-sm text-muted-foreground">Start with the prompt above or clear your search.</p></div>}
        <WarpStudioExpansion />
        <AdStrip slot="4419920733" placement="inline" className="mt-10 rounded-xl border border-border" />
      </section>
    </div>
  );
}
