import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { createProject, listProjects } from "@/lib/projects.functions";
import { useModelChoice } from "@/components/agent/ModelPicker";
import { useBuildPreferences } from "@/hooks/use-build-preferences";
import { useMe } from "@/hooks/use-me";
import { takePendingPrompt } from "@/lib/pending-prompt";
import { userBuildActivity } from "@/lib/platform-stats.functions";
import { StudioBackdrop } from "@/components/dashboard-v3/studio-backdrop";
import { HeroComposer } from "@/components/dashboard-v2/HeroComposer";
import { SuggestionChips } from "@/components/dashboard-v2/SuggestionChips";
import { InvitesAlert } from "@/components/dashboard-v2/InvitesAlert";
import { StudioOnboardingModal } from "@/components/dashboard-v2/StudioOnboardingModal";
import { AppShell } from "@/components/dashboard-v3/app-shell";
import { DashboardGrid } from "@/components/dashboard-v3/dashboard-grid";
import type { Stat } from "@/components/dashboard-v3/stats";
import type { ProjectMixDatum } from "@/components/dashboard-v3/project-mix-chart";
import { STUDIO_EASE, stagger, rise } from "@/components/dashboard-v2/motion";

/** Kinetic headline: letter-spacing choreography + per-word cascade */
const headlineReveal = {
  hidden: { opacity: 0, letterSpacing: "0.02em", filter: "blur(10px)" },
  show: {
    opacity: 1,
    letterSpacing: "-0.03em",
    filter: "blur(0px)",
    transition: { duration: 1.1, ease: STUDIO_EASE, staggerChildren: 0.07, delayChildren: 0.15 },
  },
};

const headlineWord = {
  hidden: { opacity: 0, y: 22, rotateX: -40, filter: "blur(6px)" },
  show: {
    opacity: 1,
    y: 0,
    rotateX: 0,
    filter: "blur(0px)",
    transition: { duration: 0.7, ease: STUDIO_EASE },
  },
};

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Studio — Black Whole" },
      {
        name: "description",
        content: "Describe what you want to build in the Black Whole AI studio.",
      },
      { property: "og:title", content: "Studio — Black Whole" },
      {
        property: "og:description",
        content: "Describe what you want to build in the Black Whole AI studio.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Dashboard,
});

function firstNameOf(displayName?: string | null): string {
  const trimmed = (displayName ?? "").trim();
  if (!trimmed) return "Builder";
  return trimmed.split(/\s+/)[0] ?? "Builder";
}

function Dashboard() {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const makeProject = useServerFn(createProject);
  const fetchProjects = useServerFn(listProjects);
  const fetchActivity = useServerFn(userBuildActivity);

  const [prompt, setPrompt] = useState("");
  const [creating, setCreating] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);

  const { modelId, choose } = useModelChoice();
  const { mode, setMode, reasoning, setReasoning } = useBuildPreferences();
  const { data: me, isLoading: meLoading } = useMe();

  const projectsQuery = useQuery({
    queryKey: ["dashboard-projects"],
    queryFn: async () => (await fetchProjects()) as Array<{
      id: string;
      name: string;
      status: string;
      published: boolean;
      updated_at: string;
      created_at?: string;
    }>,
    staleTime: 20_000,
  });

  const activityQuery = useQuery({
    queryKey: ["build-activity"],
    queryFn: () => fetchActivity(),
    staleTime: 60_000,
  });

  // Landing page / pre-signin pending prompt transfer
  useEffect(() => {
    const pending = takePendingPrompt();
    if (!pending) return;
    setPrompt((current) => (current.trim() ? current : pending));
  }, []);

  async function startProject() {
    const text = prompt.trim();
    if (!text || creating) return;
    setCreating(true);
    try {
      const project = (await makeProject({ data: { prompt: text } })) as { id: string };
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: true },
      });
    } finally {
      setCreating(false);
    }
  }

  function applyBlueprint(text: string) {
    setPrompt(text);
    requestAnimationFrame(() => {
      const node = textareaRef.current;
      if (!node) return;
      node.focus();
      const end = node.value.length;
      node.setSelectionRange(end, end);
    });
  }

  function keepBuilding() {
    const node = textareaRef.current;
    node?.focus();
    heroRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  const projects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);
  const buildTimestamps = useMemo(() => activityQuery.data?.timestamps ?? [], [activityQuery.data]);

  const isPremium = me?.profile?.plan === "premium";
  const balance = me?.credits?.balance ?? 0;
  const plan = me?.profile?.plan ?? "free";
  const allowance = isPremium ? 200 : plan === "pro" ? 100 : 25;
  const name = firstNameOf(me?.profile?.display_name);
  const returning = projects.length > 0;
  const publishedCount = useMemo(
    () => projects.filter((p) => p.published).length,
    [projects]
  );

  // Builds in the last 30 days vs the prior 30 days — honest delta from real timestamps.
  const buildsDelta = useMemo(() => {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const recent = buildTimestamps.filter(
      (ts) => now - new Date(ts).getTime() < 30 * day
    ).length;
    const prior = buildTimestamps.filter((ts) => {
      const age = now - new Date(ts).getTime();
      return age >= 30 * day && age < 60 * day;
    }).length;
    if (prior === 0) return recent > 0 ? 100 : 0;
    return ((recent - prior) / prior) * 100;
  }, [buildTimestamps]);

  const stats = useMemo<Stat[]>(
    () => [
      {
        label: "Credits balance",
        value: balance.toLocaleString("en-US"),
        hint: `${allowance}/mo on ${plan}`,
      },
      {
        label: "Projects",
        value: String(projects.length),
        delta: buildsDelta,
        hint: "vs prior 30 days",
      },
      {
        label: "Published",
        value: String(publishedCount),
        hint: "live on the web",
      },
      {
        label: "Ultra runs",
        value: String(me?.credits?.ultra_balance ?? 0),
        hint: isPremium ? "premium model runs" : "premium plan only",
      },
    ],
    [balance, allowance, plan, projects.length, buildsDelta, publishedCount, me, isPremium]
  );

  const projectMix = useMemo<ProjectMixDatum[]>(() => {
    const draft = projects.length - publishedCount;
    const total = projects.length || 1;
    return [
      { category: "Published", share: (publishedCount / total) * 100 },
      { category: "Draft", share: (draft / total) * 100 },
    ];
  }, [projects.length, publishedCount]);

  const recentProjects = useMemo(
    () =>
      [...projects]
        .sort(
          (a, b) =>
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        )
        .slice(0, 6)
        .map((p) => ({
          id: p.id,
          name: p.name,
          status: p.status,
          published: p.published,
          updated_at: p.updated_at,
        })),
    [projects]
  );

  return (
    <div className="studio-root relative flex min-h-[100dvh] flex-col bg-slate-50 text-slate-900 selection:bg-indigo-500 selection:text-white">
      {/* Light studio backdrop — fast CSS aurora (the old canvas black hole
          dominated paint time and read as a heavy dark blob on the page) */}
      <StudioBackdrop />

      {/* Full studio app shell (sidebar + header) with the Efferd dashboard grid inside */}
      <div className="relative z-10 flex min-h-[100dvh] flex-col">
        <AppShell onNewProject={keepBuilding} recentProjects={projects.slice(0, 5)}>
          <div className="mx-auto w-full max-w-[1280px]">
            {/* ── HERO: Singularity & Prompt Composer ─────────────────────── */}
            <section
              ref={heroRef}
              className="relative flex flex-col items-center overflow-hidden px-0 pb-10 pt-6"
            >
              <div className="relative z-10 mx-auto flex w-full max-w-[840px] flex-col items-center">
                <motion.div
                  className="mb-6 flex flex-col items-center text-center sm:mb-7"
                  variants={stagger(0.04, 0.08)}
                  initial="hidden"
                  animate="show"
                >
                  <motion.div
                    variants={rise}
                    className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/90 px-3.5 py-1 text-xs font-bold text-indigo-700 shadow-sm backdrop-blur-md"
                  >
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-500 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500" />
                    </span>
                    <span>Studio OS 3.0</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-medium text-slate-500">Analytics Workspace</span>
                  </motion.div>

                  <motion.h1
                    variants={headlineReveal}
                    className="max-w-[620px] font-display text-[28px] font-extrabold leading-[1.14] text-slate-900 sm:text-[40px]"
                  >
                    {(returning
                      ? [
                          { t: "What" }, { t: "do" }, { t: "you" }, { t: "want" },
                          { t: "to" }, { t: "build" }, { t: "next," },
                          { t: name, accent: true }, { t: "?" },
                        ]
                      : [
                          { t: "Turn" }, { t: "an" }, { t: "idea" }, { t: "into" },
                          { t: "a" }, { t: "published", accent: true },
                          { t: "app", accent: true }, { t: "in" }, { t: "minutes." },
                        ]
                    ).map((w, i) => (
                      <motion.span
                        key={i}
                        variants={headlineWord}
                        className={`inline-block ${w.accent
                          ? "bg-gradient-to-r from-indigo-600 via-sky-600 to-purple-600 bg-clip-text font-accent font-semibold text-transparent"
                          : ""}`}
                      >
                        {w.t}
                        {i > 0 ? " " : ""}
                      </motion.span>
                    ))}
                  </motion.h1>

                  <motion.p
                    variants={rise}
                    className="mt-3 max-w-lg text-sm leading-relaxed text-slate-600 sm:text-base"
                  >
                    Describe what you want to exist. Black Whole plans the full-stack architecture,
                    writes verified production code, and provisions a live preview URL.
                  </motion.p>
                </motion.div>

                {/* Pending Collaboration Invites Alert */}
                <InvitesAlert />

                {/* Centerpiece Hero Prompt Composer */}
                <motion.div
                  variants={{
                    hidden: { opacity: 0, y: 20 },
                    show: {
                      opacity: 1,
                      y: 0,
                      transition: { duration: 0.6, ease: STUDIO_EASE, delay: 0.1 },
                    },
                  }}
                  className="w-full"
                >
                  <HeroComposer
                    value={prompt}
                    onChange={setPrompt}
                    onSubmit={() => void startProject()}
                    creating={creating}
                    modelId={modelId}
                    onModelChange={choose}
                    mode={mode}
                    onModeChange={setMode}
                    reasoning={reasoning}
                    onReasoningChange={setReasoning}
                    textareaRef={textareaRef}
                  />
                </motion.div>

                {/* Kinetic Starting Suggestion Chips */}
                <motion.div
                  variants={{
                    hidden: { opacity: 0, y: 20 },
                    show: {
                      opacity: 1,
                      y: 0,
                      transition: { duration: 0.5, ease: STUDIO_EASE, delay: 0.3 },
                    },
                  }}
                  className="mt-6 w-full"
                >
                  <SuggestionChips onPick={applyBlueprint} disabled={creating} />
                </motion.div>
              </div>
            </section>

            {/* ── FULL ANALYTICS DASHBOARD GRID ──────────────────────────── */}
            <section
              aria-label="Studio analytics"
              className="pb-16"
            >
              <DashboardGrid
                stats={stats}
                buildTimestamps={buildTimestamps}
                projectMix={projectMix}
                projects={recentProjects}
                onNewProject={keepBuilding}
                projectsLoading={projectsQuery.isLoading || meLoading}
              />
            </section>
          </div>

          {/* Pristine Light Theme Studio Footer */}
          <footer className="mt-auto border-t border-slate-200 bg-white/80 px-4 py-6 backdrop-blur-md sm:px-6">
            <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-4 text-xs font-medium text-slate-500 sm:flex-row">
              <p>Describe an idea. Watch it become a real, published website.</p>
              <div className="flex items-center gap-6">
                <Link
                  className="transition-colors hover:text-indigo-600"
                  to="/projects"
                >
                  Projects
                </Link>
                <Link className="transition-colors hover:text-indigo-600" to="/usage">
                  Usage & Credits
                </Link>
                <Link className="transition-colors hover:text-indigo-600" to="/pricing">
                  Pricing Plans
                </Link>
              </div>
            </div>
          </footer>
        </AppShell>
      </div>

      {/* Guided First-Run Tour */}
      <StudioOnboardingLazy userId={me?.userId ?? null} onComplete={keepBuilding} />
    </div>
  );
}

function StudioOnboardingLazy({
  userId,
  onComplete,
}: {
  userId: string | null;
  onComplete?: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (!userId) return;
    const id = window.setTimeout(() => setMounted(true), 900);
    return () => window.clearTimeout(id);
  }, [userId]);

  if (!mounted) return null;
  return <StudioOnboardingModal userId={userId} onComplete={onComplete} />;
}
