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
import { NebulaCanvas } from "@/components/dashboard/NebulaCanvas";
import { StudioBlueprints } from "@/components/dashboard/StudioBlueprints";
import { SingularityComposer } from "@/components/dashboard/SingularityComposer";
import { StudioPipeline } from "@/components/dashboard/StudioPipeline";
import { StatsGlass } from "@/components/dashboard/StatsGlass";
import { StudioOnboarding } from "@/components/dashboard/StudioOnboarding";
import { StudioSidebar } from "@/components/dashboard/StudioSidebar";
import { StudioTopbar } from "@/components/dashboard/StudioTopbar";
import { ProjectShowcase, type StudioProject } from "@/components/dashboard/ProjectShowcase";
import { rise, stagger } from "@/components/dashboard/studio-motion";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Studio — Black Hole" },
      {
        name: "description",
        content: "Describe what you want to build in the Black Hole AI studio.",
      },
      { property: "og:title", content: "Studio — Black Hole" },
      {
        property: "og:description",
        content: "Describe what you want to build in the Black Hole AI studio.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Dashboard,
});

function greetingFor(date: Date): string {
  const hour = date.getHours();
  if (hour < 5) return "Still up";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function firstNameOf(displayName?: string | null): string {
  const trimmed = (displayName ?? "").trim();
  if (!trimmed) return "Builder";
  return trimmed.split(/\s+/)[0];
}

function Dashboard() {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const makeProject = useServerFn(createProject);
  const fetchProjects = useServerFn(listProjects);

  const [prompt, setPrompt] = useState("");
  const [creating, setCreating] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const { modelId, choose } = useModelChoice();
  const { mode, setMode, reasoning, setReasoning } = useBuildPreferences();
  const { data: me, isLoading: meLoading } = useMe();

  const projectsQuery = useQuery({
    queryKey: ["dashboard-projects"],
    queryFn: async () => (await fetchProjects()) as StudioProject[],
    staleTime: 20_000,
  });

  // A brief typed on the public homepage before sign-in lands here once —
  // and only into an empty composer, never over what the user has started.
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

  const projects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);
  const publishedCount = useMemo(
    () => projects.filter((project) => project.published).length,
    [projects],
  );

  const balance = me?.credits?.balance ?? 0;
  const allowance = me?.monthlyAllowance ?? 500;
  const plan = me?.profile?.plan ?? "free";
  const name = firstNameOf(me?.profile?.display_name);

  const greeting = useMemo(() => greetingFor(new Date()), []);

  return (
    <div className="studio-root studio-shell relative min-h-[100dvh] bg-[#030407] text-[#f2f7fa]">
      <StudioSidebar balance={balance} allowance={allowance} plan={plan} loading={meLoading} />

      <div className="studio-main relative flex min-h-[100dvh] min-w-0 flex-col">
        <StudioTopbar balance={balance} loading={meLoading} />

        <main className="grow">
          {/* ── The singularity: canvas sky + the prompt bar ─────────────── */}
          <section className="relative flex min-h-[calc(100dvh-3.5rem)] flex-col items-center justify-center overflow-hidden px-4 pb-16 pt-10 sm:px-6">
            <NebulaCanvas className="absolute inset-0 h-full w-full" />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#05060a]"
              aria-hidden="true"
            />

            <div className="relative z-10 mx-auto flex w-full max-w-[820px] flex-col items-center">
              <motion.div
                className="flex flex-col items-center text-center"
                variants={stagger(0, 0.08)}
                initial="hidden"
                animate="show"
              >
                <motion.p
                  variants={rise}
                  className="inline-flex items-center gap-2.5 rounded-full border border-[#22d3ee]/20 bg-white/[0.03] px-3.5 py-1.5 backdrop-blur-md"
                >
                  <span className="studio-signal" aria-hidden="true" />
                  <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7f939d]">
                    Studio online
                  </span>
                </motion.p>

                <motion.h1
                  variants={rise}
                  className="mt-5 font-display text-[28px] font-bold leading-[1.1] tracking-[-0.02em] text-[#f2f7fa] sm:text-[38px]"
                >
                  {greeting},{" "}
                  <span
                    className="bg-clip-text text-transparent"
                    style={{
                      backgroundImage:
                        "linear-gradient(100deg, #22d3ee 0%, #a78bfa 45%, #e879f9 80%, #22d3ee 100%)",
                      backgroundSize: "200% 100%",
                      animation: reduce
                        ? undefined
                        : "home-gradient-drift 8s ease-in-out infinite alternate",
                    }}
                  >
                    {name}
                  </span>
                </motion.h1>

                <motion.p
                  variants={rise}
                  className="mt-3 max-w-md text-[14px] leading-relaxed text-[#8fa3ad]"
                >
                  Describe what you want to exist. Black Hole plans it, builds it, and hands you a
                  live URL.
                </motion.p>
              </motion.div>

              <div className="mt-8 w-full sm:mt-9">
                <SingularityComposer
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
              </div>

              <motion.div
                className="mt-8 w-full"
                variants={rise}
                initial="hidden"
                animate="show"
              >
                <p className="mb-3 text-center text-[11px] font-semibold uppercase tracking-[0.22em] text-[#4d5f68]">
                  Or start from a blueprint
                </p>
                <StudioBlueprints onPick={applyBlueprint} disabled={creating} />
              </motion.div>
            </div>
          </section>

          {/* ── Mission control ──────────────────────────────────────────── */}
          <section className="relative border-t border-white/[0.05] bg-[#05060a] px-4 py-16 sm:px-6 sm:py-20">
            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-16">
              <StatsGlass
                balance={balance}
                allowance={allowance}
                plan={plan}
                projectCount={projects.length}
                publishedCount={publishedCount}
                loading={meLoading || projectsQuery.isLoading}
              />

              <ProjectShowcase projects={projects} loading={projectsQuery.isLoading} />

              <StudioPipeline />
            </div>
          </section>
        </main>

        <footer className="border-t border-white/[0.05] bg-[#05060a] px-4 py-8 sm:px-6">
          <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-3 text-[12.5px] text-[#4d5f68] sm:flex-row">
            <p>Describe an idea. Watch it become a real, published website.</p>
            <div className="flex items-center gap-5">
              <Link to="/projects" className="transition-colors hover:text-[#9db0bb]">
                Projects
              </Link>
              <Link to="/usage" className="transition-colors hover:text-[#9db0bb]">
                Usage
              </Link>
              <Link to="/pricing" className="transition-colors hover:text-[#9db0bb]">
                Pricing
              </Link>
            </div>
          </div>
        </footer>

        <StudioOnboardingLazy userId={me?.userId ?? null} />
      </div>
    </div>
  );
}

function StudioOnboardingLazy({ userId }: { userId: string | null }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (!userId) return;
    const id = window.setTimeout(() => setMounted(true), 900);
    return () => window.clearTimeout(id);
  }, [userId]);

  if (!mounted) return null;
  return <StudioOnboarding userId={userId} />;
}
