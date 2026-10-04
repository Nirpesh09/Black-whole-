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
import { SingularityComposer } from "@/components/dashboard/SingularityComposer";
import { HeroAtmosphere } from "@/components/dashboard/HeroAtmosphere";
import { StudioSuggestions } from "@/components/dashboard/StudioSuggestions";
import { EmergentTopbar } from "@/components/dashboard/EmergentTopbar";
import { AppShelf, type StudioProject } from "@/components/dashboard/AppShelf";
import { LiveBoard } from "@/components/dashboard/LiveBoard";
import { OwnItBanner } from "@/components/dashboard/OwnItBanner";
import { DotMatrixCTA } from "@/components/dashboard/DotMatrixCTA";
import { StudioOnboarding } from "@/components/dashboard/StudioOnboarding";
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
  const heroRef = useRef<HTMLDivElement | null>(null);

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

  function keepBuilding() {
    const node = textareaRef.current;
    node?.focus();
    heroRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  const projects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);
  const isPremium = me?.profile?.plan === "premium";
  const ultraRuns = me?.credits?.ultra_balance ?? 0;
  const name = firstNameOf(me?.profile?.display_name);
  const returning = projects.length > 0;

  return (
    <div className="studio-root relative flex min-h-[100dvh] flex-col bg-[#04060a] text-[#f2f7fa]">
      <EmergentTopbar ultraRuns={ultraRuns} showUltra={isPremium} loading={meLoading} />

      <main className="grow">
        {/* ── The prompt is the hero ──────────────────────────────────── */}
        <section
          ref={heroRef}
          className="relative flex min-h-[calc(100dvh-3.5rem)] flex-col items-center justify-center overflow-hidden px-4 pb-16 pt-12 sm:px-6"
        >
          {/* The owner's summit-and-tents shot, full-bleed behind the hero.
              Scrims darken the top (topbar), the copy band, and the fade into
              the page below — the photo itself stays crisp and untinted. */}
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
            <picture className="hero-photo absolute inset-0 block h-full w-full">
              <source srcSet="/images/hero-camp.webp" type="image/webp" />
              <img
                src="/images/hero-camp.jpg"
                alt=""
                className="h-full w-full object-cover"
                fetchPriority="high"
                decoding="async"
              />
            </picture>
            <HeroAtmosphere />
            <div className="absolute inset-0 bg-[#04060a]/30" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#04060a]/80 via-transparent to-transparent" />
            <div className="absolute inset-x-0 top-1/4 bottom-0 bg-gradient-to-b from-transparent via-[#04060a]/30 to-[#04060a]" />
          </div>

          <div className="relative z-10 mx-auto flex w-full max-w-[760px] flex-col items-center">
            <motion.div
              className="flex flex-col items-center text-center"
              variants={stagger(0, 0.08)}
              initial="hidden"
              animate="show"
            >
              <motion.h1
                variants={rise}
                className="max-w-[540px] font-display text-[26px] font-bold leading-[1.12] tracking-[-0.02em] text-[#f2f7fa] sm:text-[34px] [text-shadow:0_2px_28px_rgba(0,0,0,0.6)]"
              >
                {returning ? (
                  <>
                    What do you want to build next,{" "}
                    <span
                      className="bg-clip-text text-transparent"
                      style={{
                        backgroundImage:
                          "linear-gradient(100deg, #38d9f5 0%, #a78bfa 45%, #e879f9 80%, #38d9f5 100%)",
                        backgroundSize: "200% 100%",
                        animation: reduce
                          ? undefined
                          : "home-gradient-drift 8s ease-in-out infinite alternate",
                      }}
                    >
                      {name}
                    </span>
                    ?
                  </>
                ) : (
                  "Start with one prompt. You can change everything later."
                )}
              </motion.h1>

              {!returning && (
                <motion.p
                  variants={rise}
                  className="mt-3 max-w-md text-[13.5px] leading-relaxed text-[#a8bcc7] [text-shadow:0_1px_18px_rgba(0,0,0,0.7)]"
                >
                  Describe what you want to exist. Black Hole plans it, builds it, and hands you a
                  live URL.
                </motion.p>
              )}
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

            <div className="mt-8 w-full">
              <StudioSuggestions onPick={applyBlueprint} disabled={creating} />
            </div>
          </div>
        </section>

        {/* ── Your apps ─────────────────────────────────────────────────── */}
        <section className="relative border-t border-white/[0.05] bg-[#05060a] px-4 py-16 sm:px-6 sm:py-20">
          <div className="mx-auto flex w-full max-w-[880px] flex-col gap-16">
            <AppShelf projects={projects} loading={projectsQuery.isLoading} />

            <LiveBoard />

            <OwnItBanner />

            <DotMatrixCTA onKeepBuilding={keepBuilding} />
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.05] bg-[#05060a] px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-[880px] flex-col items-center justify-between gap-3 text-[12.5px] text-[#4d5f68] sm:flex-row">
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
