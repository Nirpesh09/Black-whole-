import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { createProject, listProjects } from "@/lib/projects.functions";
import { ModelPicker, useModelChoice } from "@/components/agent/ModelPicker";
import { useBuildPreferences } from "@/hooks/use-build-preferences";
import { useMe } from "@/hooks/use-me";
import { takePendingPrompt } from "@/lib/pending-prompt";
import { StudioBackdrop } from "@/components/dashboard/StudioBackdrop";
import { StudioBlueprints } from "@/components/dashboard/StudioBlueprints";
import { StudioComposer } from "@/components/dashboard/StudioComposer";
import { StudioPipeline } from "@/components/dashboard/StudioPipeline";
import { StudioStats } from "@/components/dashboard/StudioStats";
import { StudioOnboarding } from "@/components/dashboard/StudioOnboarding";
import { StudioTopbar } from "@/components/dashboard/StudioTopbar";
import { RecentProjects, type StudioProject } from "@/components/dashboard/RecentProjects";
import { EASE, rise, stagger } from "@/components/dashboard/studio-motion";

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

/** Client-side only: the `_authenticated` route tree is `ssr: false`. */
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

  // Shares the cache key with /projects so opening the studio after visiting
  // the grid is instant, and vice versa.
  const projectsQuery = useQuery({
    queryKey: ["dashboard-projects"],
    queryFn: async () => (await fetchProjects()) as StudioProject[],
    staleTime: 20_000,
  });

  // Pick up a brief typed on the public homepage before sign-in. Runs once and
  // only into an empty composer, so it can never overwrite what the user has
  // already started typing here.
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
    // Put the caret at the end so the brief is immediately editable.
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
    <div className="studio-root relative min-h-[100dvh] overflow-x-hidden bg-[#04060a] text-[#f2f7fa]">
      <StudioTopbar balance={balance} loading={meLoading} />

      <main>
        {/* ── Hero: the singularity, the greeting, the composer ─────────── */}
        <section className="relative flex min-h-[calc(100dvh-4rem)] flex-col justify-center overflow-hidden px-4 pb-24 pt-14 sm:px-6 lg:px-8">
          <StudioBackdrop />

          <div className="relative z-10 mx-auto w-full max-w-[1000px]">
            <motion.div
              className="text-center"
              variants={stagger(0, 0.09)}
              initial="hidden"
              animate="show"
            >
              <motion.p
                variants={rise}
                className="inline-flex items-center gap-2.5 rounded-full border border-[rgba(145,213,225,0.16)] bg-white/[0.03] px-3.5 py-1.5 backdrop-blur-md"
              >
                <span className="studio-signal" aria-hidden="true" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7f939d]">
                  Studio online
                </span>
              </motion.p>

              <motion.h1
                variants={rise}
                className="mt-6 font-display text-[40px] font-bold leading-[1.05] tracking-[-0.03em] text-[#f2f7fa] sm:text-[56px] lg:text-[64px]"
              >
                {greeting},{" "}
                <span
                  className="bg-clip-text text-transparent"
                  style={{
                    backgroundImage:
                      "linear-gradient(100deg, #38d9f5 0%, #a78bfa 45%, #38d9f5 90%)",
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
                className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-[#8fa3ad] sm:text-[17px]"
              >
                Describe what you want to exist. Black Hole plans it, builds it, and hands you a
                live URL.
              </motion.p>
            </motion.div>

            <div className="mt-10 sm:mt-12">
              <StudioComposer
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

            <div className="mt-8">
              <p className="mb-3.5 text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-[#5d707a]">
                Or start from a blueprint
              </p>
              <StudioBlueprints onPick={applyBlueprint} disabled={creating} />
            </div>
          </div>

          {/* Scroll affordance — only when there is actually more below. */}
          <motion.div
            className="absolute inset-x-0 bottom-7 z-10 hidden justify-center sm:flex"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.5, duration: 0.8, ease: EASE }}
            aria-hidden="true"
          >
            <ChevronDown
              className="h-5 w-5 animate-bounce text-[#3f535c]"
              style={{ animationDuration: "2.4s" }}
            />
          </motion.div>

          {/* Fades the hero into the solid surface below. */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-40 bg-gradient-to-b from-transparent to-[#05070a]"
            aria-hidden="true"
          />
        </section>

        {/* ── Content: the actual command center ───────────────────────── */}
        <section className="relative border-t border-[rgba(145,213,225,0.08)] bg-[#05070a] px-4 py-20 sm:px-6 lg:px-8">
          <div
            className="pointer-events-none absolute inset-0 studio-gridlines opacity-40"
            aria-hidden="true"
          />
          <div className="relative mx-auto flex w-full max-w-[1280px] flex-col gap-20">
            <StudioStats
              balance={balance}
              allowance={allowance}
              plan={plan}
              projectCount={projects.length}
              publishedCount={publishedCount}
              loading={meLoading || projectsQuery.isLoading}
            />

            <RecentProjects projects={projects} loading={projectsQuery.isLoading} />

            <StudioPipeline />
          </div>
        </section>
      </main>

      <footer className="border-t border-[rgba(145,213,225,0.08)] bg-[#05070a] px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-4 text-[13px] text-[#5d707a] sm:flex-row">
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
  );
}

/**
 * The onboarding tour mounts a modal and is irrelevant until the account is
 * known. Deferring it keeps the hero's entrance clean.
 */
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
