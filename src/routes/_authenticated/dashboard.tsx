import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion, useScroll, useSpring, useMotionValue, useMotionTemplate } from "framer-motion";
import { createProject, listProjects } from "@/lib/projects.functions";
import { useModelChoice } from "@/components/agent/ModelPicker";
import { useBuildPreferences } from "@/hooks/use-build-preferences";
import { useMe } from "@/hooks/use-me";
import { takePendingPrompt } from "@/lib/pending-prompt";
import { BlackHoleBackdrop } from "@/components/dashboard-v2/BlackHoleBackdrop";
import { StudioTopbar } from "@/components/dashboard-v2/StudioTopbar";
import { HeroComposer } from "@/components/dashboard-v2/HeroComposer";
import { SuggestionChips } from "@/components/dashboard-v2/SuggestionChips";
import { ProjectShelf, type StudioProject } from "@/components/dashboard-v2/ProjectShelf";
import { StudioStatsOverview } from "@/components/dashboard-v2/StudioStatsOverview";
import { LiveActivityBoard } from "@/components/dashboard-v2/LiveActivityBoard";
import { BuildActivityChart } from "@/components/dashboard-v2/BuildActivityChart";
import { OwnershipBanner } from "@/components/dashboard-v2/OwnershipBanner";
import { StudioFooterCTA } from "@/components/dashboard-v2/StudioFooterCTA";
import { StudioOnboardingModal } from "@/components/dashboard-v2/StudioOnboardingModal";
import { InvitesAlert } from "@/components/dashboard-v2/InvitesAlert";
import { STUDIO_EASE, stagger, rise, heroReveal } from "@/components/dashboard-v2/motion";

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

function FooterLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <motion.div variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}>
      <Link to={to} className="group relative inline-block transition-colors hover:text-indigo-600">
        {children}
        <span className="absolute -bottom-1 left-0 h-[1px] w-0 bg-indigo-600 transition-all duration-300 ease-out group-hover:w-full" />
      </Link>
    </motion.div>
  );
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
  const isPremium = me?.profile?.plan === "premium";
  const ultraRuns = me?.credits?.ultra_balance ?? 0;
  const balance = me?.credits?.balance ?? 0;
  const plan = me?.profile?.plan ?? "free";
  const allowance = isPremium ? 200 : plan === "pro" ? 100 : 25;
  const name = firstNameOf(me?.profile?.display_name);
  const returning = projects.length > 0;
  const publishedCount = useMemo(() => projects.filter((p) => p.published).length, [projects]);

  // Ambient Cursor Glow
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [mouseX, mouseY]);

  // Scroll Progress Indicator
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <div
      className="studio-root relative flex min-h-[100dvh] flex-col bg-slate-50 text-slate-900 selection:bg-indigo-500 selection:text-white"
      style={{ scrollBehavior: "smooth" }}
    >
      {/* Scroll Progress Indicator */}
      <motion.div
        className="fixed top-0 left-0 right-0 h-[2px] z-[100] origin-left bg-gradient-to-r from-indigo-500 via-purple-500 to-sky-500"
        style={{ scaleX }}
      />

      {/* Ambient Cursor Glow */}
      <motion.div
        className="pointer-events-none fixed inset-0 z-40"
        style={{
          background: useMotionTemplate`radial-gradient(800px circle at ${mouseX}px ${mouseY}px, rgba(99, 102, 241, 0.03), transparent 80%)`,
        }}
      />

      {/* Cinematic one-time light sweep across the page on initial arrival */}
      {!reduce && (
        <>
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: "200%" }}
            transition={{ duration: 1.4, ease: STUDIO_EASE }}
            className="pointer-events-none fixed inset-0 z-50 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-12 w-[150%] -left-[25%]"
            aria-hidden="true"
          />
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: "200%" }}
            transition={{ duration: 1.2, ease: STUDIO_EASE, delay: 0.4 }}
            className="pointer-events-none fixed inset-0 z-50 skew-x-12 w-[40%] blur-[2px] mix-blend-overlay"
            style={{
              backgroundImage: "linear-gradient(90deg, transparent, rgba(236,72,153,0.1), rgba(139,92,246,0.3), rgba(56,189,248,0.1), transparent)",
            }}
            aria-hidden="true"
          />
        </>
      )}

      {/* Page-Level Stagger Wrapper */}
      <motion.div
        initial="hidden"
        animate="show"
        variants={{
          hidden: {},
          show: { transition: { staggerChildren: 0.1 } },
        }}
        className="flex flex-col grow relative z-10"
      >
        {/* Glassmorphic Topbar */}
        <motion.div variants={{ hidden: { opacity: 0, y: -10 }, show: { opacity: 1, y: 0 } }}>
          <StudioTopbar ultraRuns={ultraRuns} showUltra={isPremium} loading={meLoading} />
        </motion.div>

        <main className="grow">
          {/* ── HERO SECTION: Singularity & Prompt Composer ──────────────── */}
          <section
            ref={heroRef}
            className="relative flex min-h-[calc(100dvh-3.5rem)] flex-col items-center justify-center overflow-hidden px-4 pb-20 pt-10 sm:px-6"
          >
            {/* Living Black Hole Backdrop calibrated for light theme */}
            <BlackHoleBackdrop />

            <div className="relative z-10 mx-auto flex w-full max-w-[840px] flex-col items-center">
              {/* Header copy with spring entrance */}
              <motion.div
                className="flex flex-col items-center text-center mb-8 sm:mb-9"
                variants={stagger(0.04, 0.08)}
                initial="hidden"
                animate="show"
              >
                <motion.div
                  variants={rise}
                  className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/90 px-3.5 py-1 text-xs font-bold text-indigo-700 shadow-sm backdrop-blur-md mb-3"
                >
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-500 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500" />
                  </span>
                  <span>Studio OS 2.0</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-500 font-medium">Kinetic Workspace</span>
                </motion.div>

                <motion.h1
                  variants={headlineReveal}
                  className="max-w-[620px] font-display text-[30px] sm:text-[44px] font-extrabold leading-[1.14] text-slate-900"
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
                        ? "font-accent font-semibold bg-gradient-to-r from-indigo-600 via-sky-600 to-purple-600 bg-clip-text text-transparent"
                        : ""}`}
                    >
                      {w.t}
                      {i > 0 ? " " : ""}
                    </motion.span>
                  ))}
                </motion.h1>

                <motion.p
                  variants={rise}
                  className="mt-3 max-w-lg text-sm sm:text-base leading-relaxed text-slate-600"
                >
                  Describe what you want to exist. Black Whole plans the full-stack architecture,
                  writes verified production code, and provisions a live preview URL.
                </motion.p>
              </motion.div>

              {/* Pending Collaboration Invites Alert */}
              <InvitesAlert />

              {/* Centerpiece Hero Prompt Composer */}
              <motion.div
                variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: STUDIO_EASE, delay: 0.1 } } }}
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
                variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: STUDIO_EASE, delay: 0.3 } } }}
                className="mt-8 w-full"
              >
                <SuggestionChips onPick={applyBlueprint} disabled={creating} />
              </motion.div>
            </div>
          </section>

          {/* ── WORKSPACE SECTION: Shelf, Activity, Stats & Assurance ────── */}
          <motion.section
            initial={{ opacity: 0, scale: 0.98, filter: "blur(6px)" }}
            whileInView={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.9, ease: STUDIO_EASE }}
            className="relative border-t border-slate-200/80 bg-white/60 px-4 py-16 sm:px-6 sm:py-24 backdrop-blur-md"
          >
            <div className="mx-auto flex w-full max-w-[960px] flex-col gap-16">
              {/* Quick Metrics Overview */}
              <StudioStatsOverview
                balance={balance}
                allowance={allowance}
                plan={plan}
                projectCount={projects.length}
                publishedCount={publishedCount}
                loading={meLoading || projectsQuery.isLoading}
              />

              {/* App Shelf with 3D Tilt Cards */}
              <ProjectShelf
                projects={projects}
                loading={projectsQuery.isLoading}
                onNewProject={keepBuilding}
              />

              {/* Build Activity Area Chart (21st.dev charts-2 adapted) */}
              <BuildActivityChart />

              {/* Live Activity Board */}
              <LiveActivityBoard />

              {/* IP Ownership Guarantee Banner */}
              <OwnershipBanner />

              {/* Closing Kinetic Call To Action */}
              <StudioFooterCTA onKeepBuilding={keepBuilding} />
            </div>
          </motion.section>
        </main>

        {/* Pristine Light Theme Studio Footer */}
        <motion.footer
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-50px" }}
          variants={{
            hidden: { opacity: 0 },
            show: {
              opacity: 1,
              transition: {
                staggerChildren: 0.08,
              },
            },
          }}
          className="border-t border-slate-200 bg-white px-4 py-8 sm:px-6"
        >
          <div className="mx-auto flex max-w-[960px] flex-col items-center justify-between gap-4 text-xs font-medium text-slate-500 sm:flex-row">
            <p>Describe an idea. Watch it become a real, published website.</p>
            <div className="flex items-center gap-6">
              <FooterLink to="/projects">Projects</FooterLink>
              <FooterLink to="/usage">Usage & Credits</FooterLink>
              <FooterLink to="/pricing">Pricing Plans</FooterLink>
            </div>
          </div>
        </motion.footer>
      </motion.div>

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
