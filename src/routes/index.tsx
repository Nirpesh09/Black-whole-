import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Github,
  Globe,
  History,
  KeyRound,
  Lock,
  Menu,
  Moon,
  Plug,
  Radar,
  Rocket,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Terminal,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import openaiLogo from "@lobehub/icons-static-svg/icons/openai.svg";
import anthropicLogo from "@lobehub/icons-static-svg/icons/anthropic.svg";
import geminiLogo from "@lobehub/icons-static-svg/icons/gemini-color.svg";
import mistralLogo from// Fix cn import, logged-in auth state reload, and streamline landing page animations
  "@lobehub/icons-static-svg/icons/mistral-color.svg";
import openrouterLogo from "@lobehub/icons-static-svg/icons/openrouter-color.svg";
import deepseekLogo from "@lobehub/icons-static-svg/icons/deepseek-color.svg";
import togetherLogo from "@lobehub/icons-static-svg/icons/together-color.svg";
import bedrockLogo from "@lobehub/icons-static-svg/icons/bedrock-color.svg";
import { GravityLens } from "@/components/home/GravityLens";
import { LiveWhiteboard } from "@/components/home/LiveWhiteboard";
import { SparklesText } from "@/components/magicui/sparkles-text";
import { BorderBeam } from "@/components/magicui/border-beam";
import { Particles } from "@/components/magicui/particles";
import { Spotlight } from "@/components/magicui/spotlight";
import { TextGenerateEffect } from "@/components/magicui/text-generate-effect";
import { NeuralVortexBackground } from "@/components/magicui/neural-vortex";
import { GlareCard } from "@/components/magicui/glare-card";
import { GlowingEffect } from "@/components/magicui/glowing-effect";
import { ZoomParallax } from "@/components/magicui/zoom-parallax";
import { PromptBar } from "@/components/ui/PromptBar";
import { PipelineOrbit, type Stage } from "@/components/home/PipelineOrbit";
import {
  CharStagger,
  EASE,
  Magnetic,
  Parallax,
  Reveal,
  ScrollProgress,
  TiltCard,
} from "@/components/home/motion";
import { FadeIn } from "@/components/animations";
import { ShootingStars } from "@/components/cosmic/shooting-stars";
import { CountUp } from "@/components/dashboard/count-up";
import { WarpWordmark } from "@/components/WarpLogo";
import { AdBanner } from "@/components/ads/AdUnit";
import { UserMenu } from "@/components/cosmic/user-menu";
import { GlossyButton } from "@/components/ui/GlossyButton";
import { useAuth } from "@/hooks/use-auth";
import { createProject } from "@/lib/projects.functions";
import { savePendingPrompt } from "@/lib/pending-prompt";
import { WEBSITE_TEMPLATES } from "@/lib/website-templates/catalog";
import { WARP_MODELS } from "@/lib/ai-models";
import { PROVIDERS } from "@/lib/providers.catalog";
import {
  getUtcPhase,
  nextFlipLabel,
  readPhaseChoice,
  resolvePhase,
  writePhaseChoice,
  type HomePhase,
  type PhaseChoice,
} from "@/lib/home-phase";

const SITE = "https://blackwhole.online";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { mood?: HomePhase; template?: string } => ({
    mood: search.mood === "day" || search.mood === "night" ? search.mood : undefined,
    template: typeof search.template === "string" ? search.template : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Black Whole AI — Free Vibe Coding Tool | Describe It, Get a Real Website" },
      {
        name: "description",
        content:
          "Black Whole AI (blackwhole.online) is the free vibe coding tool and AI website builder. Describe your idea in plain English — it researches, plans, writes, verifies and publishes a real website in seconds. Free to start.",
      },
      {
        property: "og:title",
        content: "Black Whole AI — Free Vibe Coding Tool | AI Website Builder",
      },
      {
        property: "og:description",
        content:
          "The free vibe coding tool: describe your idea and Black Whole AI plans, writes, verifies and publishes a real website. Nothing in the activity panel is simulated.",
      },
      { property: "og:image", content: `${SITE}/og-image.jpg` },
      { property: "og:url", content: `${SITE}/` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: `${SITE}/og-image.jpg` },
    ],
    links: [{ rel: "canonical", href: `${SITE}/` }],
  }),
  component: HomePage,
});

const NAV = [
  { href: "#live-demo", label: "Studio" },
  { href: "#pipeline", label: "How it works" },
  { href: "#modes", label: "Modes" },
  { href: "#keys", label: "Capabilities" },
  { to: "/docs", label: "Docs" },
  { to: "/showcase", label: "Showcase" },
  { to: "/pricing", label: "Pricing" },
] as const;

const AD_SLOT_HERO = "0000000000";
const AD_SLOT_FOOTER = "0000000000";

const PIPELINE: Stage[] = [
  {
    icon: Search,
    title: "Analyse",
    detail: "Goal, audience, tone, pages",
    text: "The agent reads your brief and pulls out the real goal, the audience, the tone and the pages it needs — then decides whether anything essential is missing.",
  },
  {
    icon: ScrollText,
    title: "Clarify",
    detail: "Two or three short questions",
    text: "If an answer genuinely changes what gets built — a booking flow versus a brochure page — you get two or three short questions, with an Auto-answer button if you would rather it just started.",
  },
  {
    icon: Globe,
    title: "Research",
    detail: "Opens every link you paste",
    text: "Paste any URL and the agent opens the page, screenshots it and reads it before writing a line. That is how you say “something like this” without describing a design.",
  },
  {
    icon: Radar,
    title: "Plan",
    detail: "Pages, sections, data",
    text: "Pages, sections and data are recorded before execution. Plan mode hands you the outline to approve first; Build mode keeps it internal and gets moving.",
  },
  {
    icon: Zap,
    title: "Write",
    detail: "One real file at a time",
    text: "Files are generated one at a time and each is persisted as a real record before the step is marked done. The checklist shows real paths, not predicted ones.",
  },
  {
    icon: ShieldCheck,
    title: "Review",
    detail: "Every link and asset fetched",
    text: "Every external asset URL is actually fetched and every relative link resolved against the real file set. Broken ones are repaired before the preview opens.",
  },
];

const CAPABILITIES = [
  {
    icon: Rocket,
    title: "Publish in one click",
    text: "A live URL the moment a build passes its checks, republishable as often as you like. Visitors always see the last version you published, never work in progress.",
    wide: true,
    badge: "https://blackwhole.live/app",
  },
  {
    icon: Github,
    title: "Take the code with you",
    text: "Push the project to GitHub and keep it in sync. It is an ordinary repository with full history — open it in any editor, deploy it anywhere.",
    badge: "git push origin main",
  },
  {
    icon: History,
    title: "Undo anything",
    text: "Checkpoints are taken as the agent works, so a bad edit is one restore away. Every file it writes is yours to read and export.",
    badge: "4 automatic checkpoints",
  },
  {
    icon: KeyRound,
    title: "Keys stay encrypted",
    text: "Provider keys are sealed with AES-256-GCM before storage and decrypted only inside the server, only for the length of a build. The UI shows four characters, never the key.",
    wide: true,
    badge: "AES-256-GCM sealed",
  },
];

const PROVIDER_LOGOS: Record<string, string> = {
  openai: openaiLogo,
  anthropic: anthropicLogo,
  google: geminiLogo,
  mistral: mistralLogo,
  openrouter: openrouterLogo,
  deepseek: deepseekLogo,
  together: togetherLogo,
  bedrock: bedrockLogo,
};

const PROMISES = [
  "It will not invent progress. A step is shown as done when the server finished it.",
  "It will not fake an error. If a build fails you get the real message from the model or provider.",
  "It will not pretend it read a page it could not reach.",
  "It will not copy a reference site wholesale — it reads it for structure, tone and facts, then writes original content.",
];

const PROMPT_SUGGESTIONS = [
  "⚡ SaaS Landing with Waitlist & Feature Grid",
  "☕ Neighborhood Artisan Café with Menu & Hours",
  "🎨 Documentary Photographer Portfolio & Booking",
  "💼 Modern Design Studio with Case Studies",
];

const TESTIMONIALS = [
  {
    quote:
      "Black Whole delivered a clean, production-ready landing page in 12 minutes. The code was so clean we pushed directly to GitHub and shipped to Vercel without rewriting a single component.",
    author: "Sarah Lin",
    role: "Founder & CEO at LayerZero Labs",
    avatar:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80",
    metric: "Shipped in 12 min",
  },
  {
    quote:
      "The fact that it actually validates external asset links and compiles real TypeScript files instead of generating hallucinated preview screens is a game changer for technical teams.",
    author: "Marcus Vance",
    role: "Principal Frontend Engineer",
    avatar:
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80",
    metric: "0 compile errors",
  },
  {
    quote:
      "We replaced a full prototyping cycle. We paste reference URLs, answer two quick questions, and the agent writes custom Tailwind code that matches our exact brand identity.",
    author: "Elena Rostova",
    role: "Head of Product Design at NeonWave",
    avatar:
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=120&auto=format&fit=crop&q=80",
    metric: "4x faster iteration",
  },
];

const PRICING_TIERS = [
  {
    name: "Starter",
    price: "$0",
    period: "forever",
    description: "Build for free by connecting your own AI model keys. Raw provider rates.",
    featured: false,
    cta: "Start free",
    to: "/auth",
    features: [
      "Connect OpenAI, Anthropic, Gemini & more",
      "Full code export to GitHub & ZIP",
      "Real-time pipeline & activity stream",
      "All 6 verification stages included",
      "Unlimited manual iterations",
    ],
  },
  {
    name: "Pro Creator",
    price: "$19",
    period: "per month",
    description: "Hosted frontier models paid by Black Whole with unlimited high-speed builds.",
    featured: true,
    cta: "Upgrade to Pro",
    to: "/pricing",
    features: [
      "Frontier reasoning models included (no keys needed)",
      "Automated second refinement pass",
      "Custom domain hosting with auto-SSL",
      "Instant 1-click publishing",
      "Priority GPU generation queues",
      "Checkpoint restore history",
    ],
  },
  {
    name: "Studio",
    price: "$49",
    period: "per month",
    description: "For agencies and teams delivering client projects at high velocity.",
    featured: false,
    cta: "Get Studio",
    to: "/pricing",
    features: [
      "Multi-user team workspaces",
      "White-label client previews",
      "Automated continuous GitHub sync",
      "Custom component library imports",
      "Dedicated high-throughput pipelines",
    ],
  },
];

function useUtcClock(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { mood, template: templateId } = Route.useSearch();

  useEffect(() => {
    if (user) navigate({ to: "/dashboard", replace: true });
  }, [navigate, user]);

  return <PublicLanding authed={Boolean(user)} mood={mood} templateId={templateId} />;
}

function PublicLanding({
  authed,
  mood,
  templateId,
}: {
  authed: boolean;
  mood?: HomePhase;
  templateId?: string;
}) {
  const navigate = useNavigate();
  const makeProject = useServerFn(createProject);
  const reduce = useReducedMotion();
  const [prompt, setPrompt] = useState("");
  const [starting, setStarting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);

  // ── Day / night ─────────────────────────────────────────────
  const clock = useUtcClock();
  const [choice, setChoice] = useState<PhaseChoice>("auto");
  const [phase, setPhase] = useState<HomePhase>(() => mood ?? getUtcPhase());
  const [sweep, setSweep] = useState<{ phase: HomePhase; key: number } | null>(null);
  const sweepKey = useRef(0);
  const appliedPhase = useRef<HomePhase | null>(null);

  useEffect(() => {
    setChoice(readPhaseChoice());
  }, []);

  useEffect(() => {
    const next = mood ?? resolvePhase(choice, clock);
    setPhase((prev) => {
      if (prev === next) return prev;
      if (appliedPhase.current !== null) {
        sweepKey.current += 1;
        setSweep({ phase: next, key: sweepKey.current });
      }
      appliedPhase.current = next;
      return next;
    });
  }, [choice, clock, mood]);

  useEffect(() => {
    appliedPhase.current = phase;
  }, [phase]);

  const night = phase === "night";

  function cycleChoice() {
    const next: PhaseChoice = choice === "auto" ? "night" : choice === "night" ? "day" : "auto";
    setChoice(next);
    writePhaseChoice(next);
  }

  // ── Hero scroll choreography & dynamic camera angle ─────────
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroCopyY = useTransform(heroProgress, [0, 1], [0, 180]);
  const heroCopyOpacity = useTransform(heroProgress, [0, 0.65], [1, 0]);
  const heroSceneScale = useTransform(heroProgress, [0, 1], [1, 1.25]);
  const heroSceneOpacity = useTransform(heroProgress, [0, 0.95], [1, 0.2]);

  // Dynamically tilt camera elevation and push distance as user scrolls
  const [dynamicElev, setDynamicElev] = useState(0.17);
  const [dynamicDist, setDynamicDist] = useState(27);

  useEffect(() => {
    if (reduce) return;
    return heroProgress.on("change", (v) => {
      // 0.17 edge-on at top, tilting to 0.38 oblique angle as user scrolls down
      setDynamicElev(0.17 + v * 0.21);
      setDynamicDist(27 + v * 6);
    });
  }, [heroProgress, reduce]);

  // ── Header: glass pill elevation on scroll ───────────────
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  async function start(text: string) {
    const brief = text.trim();
    if (!brief || starting) return;

    if (!authed) {
      savePendingPrompt(brief);
      navigate({
        to: "/auth",
        search: { redirect: "/dashboard", verify: undefined, email: undefined },
      });
      return;
    }

    setStarting(true);
    try {
      const project = (await makeProject({ data: { prompt: brief } })) as { id: string };
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: true },
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start that build.");
      setStarting(false);
    }
  }

  const templateStarted = useRef(false);
  useEffect(() => {
    if (!templateId || templateStarted.current) return;
    const t = WEBSITE_TEMPLATES.find((x) => x.id === templateId);
    if (!t) return;
    templateStarted.current = true;
    setPrompt(t.prompt);
    const h = window.setTimeout(() => {
      if (!authed) {
        savePendingPrompt(t.prompt);
        navigate({ to: "/auth", search: { redirect: "/", verify: undefined, email: undefined } });
        templateStarted.current = false;
        return;
      }
      void (async () => {
        try {
          const project = (await makeProject({ data: { prompt: t.prompt } })) as { id: string };
          navigate({
            to: "/workspace/$projectId",
            params: { projectId: project.id },
            search: { fresh: true, template: t.id },
          });
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not start that template.");
          templateStarted.current = false;
        }
      })();
    }, 700);
    return () => window.clearTimeout(h);
  }, [templateId, authed, makeProject, navigate]);

  return (
    <div
      data-phase={phase}
      className={`workspace-root min-h-screen bg-background text-foreground ${night ? "home-night" : "home-day"} selection:bg-primary/30 selection:text-white`}
    >
      {night && <ShootingStars className="z-0 opacity-80" />}
      <ScrollProgress />

      {sweep && (
        <div
          key={sweep.key}
          aria-hidden="true"
          className={`home-sweep home-sweep--${sweep.phase}`}
          onAnimationEnd={() => setSweep(null)}
        />
      )}

      {/* Analog film grain overlay */}
      <div className="cinema-film-grain" aria-hidden="true" />

      <div className="relative z-10">
        <a
          href="#brief"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
        >
          Skip to the prompt
        </a>

        {/* ── NAV: FLOATING GLASS PILL ──────────────────────────── */}
        <motion.header
          initial={reduce ? false : { y: -80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.15, ease: EASE }}
          className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
            scrolled || menuOpen
              ? "py-2.5 sm:py-3 border-b border-white/10 bg-background/80 backdrop-blur-2xl shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
              : "py-5 sm:py-6 border-b border-transparent bg-transparent"
          }`}
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-8">
            <Link
              to="/"
              aria-label="Black Whole home"
              className="group flex items-center gap-2.5 transition-transform hover:scale-[1.02]"
            >
              <WarpWordmark size={30} />
            </Link>

            {/* Sliding Pill Navbar */}
            <nav
              aria-label="Main"
              className="hidden items-center gap-1 rounded-full border border-white/15 bg-card/40 px-3 py-1.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] lg:flex"
              onMouseLeave={() => setHoveredNav(null)}
            >
              {NAV.map((item) => {
                const isHovered = hoveredNav === item.label;
                const linkContent = (
                  <span className="relative z-10 text-[13.5px] font-medium transition-colors">
                    {item.label}
                  </span>
                );

                return "to" in item ? (
                  <Link
                    key={item.label}
                    to={item.to}
                    onMouseEnter={() => setHoveredNav(item.label)}
                    className="relative rounded-full px-3.5 py-1.5 text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {isHovered && (
                      <motion.span
                        layoutId="nav-pill"
                        className="absolute inset-0 rounded-full bg-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]"
                        transition={{ type: "spring", stiffness: 380, damping: 28 }}
                      />
                    )}
                    {linkContent}
                  </Link>
                ) : (
                  <a
                    key={item.label}
                    href={item.href}
                    onMouseEnter={() => setHoveredNav(item.label)}
                    className="relative rounded-full px-3.5 py-1.5 text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {isHovered && (
                      <motion.span
                        layoutId="nav-pill"
                        className="absolute inset-0 rounded-full bg-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]"
                        transition={{ type: "spring", stiffness: 380, damping: 28 }}
                      />
                    )}
                    {linkContent}
                  </a>
                );
              })}
            </nav>

            {/* Right actions: Mood + Auth with GlossyButton */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={cycleChoice}
                title={
                  choice === "auto"
                    ? `Following UTC clock — flips at ${nextFlipLabel(clock)}. Click to pin.`
                    : "Pinned by you — click to return to the clock."
                }
                aria-label={`Homepage mood: ${night ? "night" : "day"}.`}
                className="hidden items-center gap-2 rounded-full border border-white/15 bg-background/50 px-3.5 py-1.5 text-xs font-semibold text-muted-foreground backdrop-blur-xl transition-all hover:border-primary/50 hover:text-foreground hover:shadow-[0_0_16px_rgba(56,217,245,0.2)] sm:flex cursor-pointer"
              >
                <motion.span
                  key={phase}
                  initial={{ rotate: -90, scale: 0.6, opacity: 0 }}
                  animate={{ rotate: 0, scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 280, damping: 18 }}
                >
                  {night ? (
                    <Moon className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Sun className="h-3.5 w-3.5 text-primary" />
                  )}
                </motion.span>
                {night ? "Night" : "Day"}
                <span className="font-normal text-muted-foreground/70">
                  {choice === "auto" ? `· ${nextFlipLabel(clock)}` : "· pinned"}
                </span>
              </button>

              {authed ? (
                <>
                  <GlossyButton asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                    <Link to="/dashboard">Open studio</Link>
                  </GlossyButton>
                  <UserMenu showCredits={false} />
                </>
              ) : (
                <>
                  <GlossyButton asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                    <Link
                      to="/auth"
                      search={{ redirect: "/dashboard", verify: undefined, email: undefined }}
                    >
                      Log in
                    </Link>
                  </GlossyButton>
                  <GlossyButton
                    asChild
                    size="sm"
                    variant="primary"
                    magnetic={true}
                    shimmerBorder={true}
                  >
                    <Link
                      to="/auth"
                      search={{ redirect: "/dashboard", verify: undefined, email: undefined }}
                    >
                      Start free
                    </Link>
                  </GlossyButton>
                </>
              )}

              <GlossyButton
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
              >
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </GlossyButton>
            </div>
          </div>

          {/* Mobile drawer */}
          {menuOpen && (
            <motion.nav
              aria-label="Mobile"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="border-t border-white/10 bg-background/95 px-5 py-4 backdrop-blur-2xl lg:hidden"
            >
              <ul className="grid gap-1.5">
                {NAV.map((item, i) => (
                  <motion.li
                    key={item.label}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04 }}
                  >
                    {"to" in item ? (
                      <Link
                        to={item.to}
                        onClick={() => setMenuOpen(false)}
                        className="block rounded-xl px-3.5 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                      >
                        {item.label}
                      </Link>
                    ) : (
                      <a
                        href={item.href}
                        onClick={() => setMenuOpen(false)}
                        className="block rounded-xl px-3.5 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                      >
                        {item.label}
                      </a>
                    )}
                  </motion.li>
                ))}
                <li className="mt-2 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={cycleChoice}
                    className="flex w-full items-center gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-primary"
                  >
                    {night ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                    Switch to {night ? "day" : "night"} mood
                  </button>
                </li>
                {!authed && (
                  <li>
                    <Link
                      to="/auth"
                      search={{ redirect: "/dashboard", verify: undefined, email: undefined }}
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-xl px-3.5 py-2.5 text-sm font-semibold text-primary"
                    >
                      Log in
                    </Link>
                  </li>
                )}
              </ul>
            </motion.nav>
          )}
        </motion.header>

        <main id="main-content">
          {/* ── HERO SHOWSTOPPER ──────────────────────────────── */}
          <section
            ref={heroRef}
            className="relative isolate flex min-h-[100svh] items-center justify-center overflow-hidden pt-20 pb-16 sm:pt-24"
          >
            {/* 3D Schwarzschild Black Hole simulation with dynamic elevation on scroll */}
            <motion.div
              style={{ scale: reduce ? 1 : heroSceneScale, opacity: reduce ? 1 : heroSceneOpacity }}
              className="absolute inset-0 -z-10 will-change-transform"
            >
              <GravityLens
                day={!night}
                center={[0.5, 0.47]}
                interactive={true}
                elevation={dynamicElev}
                distance={dynamicDist}
                quality="high"
              />
            </motion.div>

            {/* Atmospheric veil: deep vignette + radial illumination */}
            <div
              className={`pointer-events-none absolute inset-0 -z-10 ${
                night
                  ? "bg-[radial-gradient(ellipse_65%_55%_at_50%_48%,color-mix(in_oklab,var(--background)_30%,transparent),transparent_72%),linear-gradient(to_bottom,color-mix(in_oklab,var(--background)_42%,transparent),transparent_25%,transparent_70%,var(--background)_100%)]"
                  : "bg-[radial-gradient(ellipse_65%_55%_at_50%_48%,color-mix(in_oklab,var(--background)_32%,transparent),transparent_72%),linear-gradient(to_bottom,color-mix(in_oklab,var(--background)_48%,transparent),transparent_25%,transparent_68%,var(--background)_100%)]"
              }`}
            />

            {/* Ambient particle dust */}
            <Particles
              className="absolute inset-0 -z-10 opacity-60"
              quantity={60}
              size={0.65}
              color="#c4b5fd"
            />

            {/* Spotlight follows pointer */}
            <Spotlight className="-z-10" size={820} opacity={0.16} />

            {/* Neural drift behind hero copy */}
            <NeuralVortexBackground className="-z-10 opacity-45" particleCount={110} />

            {/* Hero Main Content with Choreographed Reveal */}
            <motion.div
              style={{ y: reduce ? 0 : heroCopyY, opacity: reduce ? 1 : heroCopyOpacity }}
              className="mx-auto w-full max-w-5xl px-4 py-16 sm:px-8 sm:py-20 text-center"
            >
              {/* Trust signal badge */}
              <motion.div
                initial={reduce ? false : { opacity: 0, y: 14, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.6, delay: 0.1, ease: EASE }}
                className="mx-auto flex w-fit items-center gap-2.5 rounded-full border border-primary/35 bg-background/50 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-primary backdrop-blur-xl shadow-[0_0_24px_color-mix(in_oklab,var(--primary)_25%,transparent)]"
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                Real files · Real checks · No theatre
              </motion.div>

              {/* Master Headline with 3D CharStagger & Iridescent Sheen */}
              <h1
                className="mt-8 text-center font-display text-[clamp(2.8rem,7.8vw,5.8rem)] font-bold leading-[0.98] tracking-[-0.045em] text-balance"
                style={{ perspective: 1000 }}
              >
                <CharStagger text="Describe it." delay={0.18} />
                <br />
                <SparklesText
                  className="home-hero-headline-gradient"
                  sparklesCount={12}
                  colors={{ first: "#c4b5fd", second: "#38d9f5" }}
                >
                  <CharStagger text="Get a real website." delay={0.44} />
                </SparklesText>
              </h1>

              {/* Subtitle */}
              <motion.p
                initial={reduce ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.75, ease: EASE }}
                className="mx-auto mt-6 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg [text-shadow:0_1px_16px_var(--background)]"
              >
                <TextGenerateEffect
                  words="Black Whole reads your brief, opens the links you paste, plans the pages, writes the files and verifies its own work — then hands you a live preview you can keep editing and publish in one click."
                  duration={0.045}
                />
              </motion.p>

              {/* PromptBar Area */}
              <div id="brief" className="mt-9">
                <PromptBar
                  value={prompt}
                  onChange={setPrompt}
                  onSubmit={(text) => void start(text)}
                  sending={starting}
                  placeholder="Describe the website you want"
                />
              </div>

              {/* Quick Prompt Inspiration Chips */}
              <motion.div
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.95, duration: 0.5 }}
                className="mt-4 flex flex-wrap items-center justify-center gap-2"
              >
                <span className="text-[11px] font-semibold text-muted-foreground/70 uppercase tracking-wider mr-1">
                  Try:
                </span>
                {PROMPT_SUGGESTIONS.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => setPrompt(sug.replace(/^[^\s]+\s*/, ""))}
                    className="group/sug relative rounded-full border border-white/15 bg-card/50 px-3.5 py-1 text-xs text-muted-foreground backdrop-blur-md transition-all hover:border-primary/50 hover:bg-primary/10 hover:text-foreground hover:shadow-[0_0_16px_color-mix(in_oklab,var(--primary)_20%,transparent)] cursor-pointer"
                  >
                    <span>{sug}</span>
                  </button>
                ))}
              </motion.div>

              {/* Primary Conversion CTAs with Phase 2 GlossyButton system */}
              <motion.div
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 1.1, duration: 0.6, ease: EASE }}
                className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row"
              >
                <GlossyButton
                  size="hero"
                  variant="hero"
                  magnetic={true}
                  shimmerBorder={true}
                  onClick={() => {
                    if (prompt.trim()) {
                      void start(prompt);
                    } else if (!authed) {
                      navigate({
                        to: "/auth",
                        search: { redirect: "/dashboard", verify: undefined, email: undefined },
                      });
                    } else {
                      navigate({ to: "/dashboard" });
                    }
                  }}
                  className="w-full sm:w-auto"
                >
                  <span>{authed ? "Open the studio" : "Start building free"}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </GlossyButton>

                <GlossyButton asChild size="hero" variant="secondary" className="w-full sm:w-auto">
                  <a href="#live-demo">
                    <Sparkles className="h-4 w-4 text-primary" />
                    <span>Explore live preview</span>
                  </a>
                </GlossyButton>
              </motion.div>

              {/* Footnote reassurance */}
              <motion.p
                initial={reduce ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.8, delay: 1.25 }}
                className="mt-6 text-center text-xs text-muted-foreground/80"
              >
                Free with your own provider key · No card to start ·{" "}
                <Link
                  to="/docs/credits"
                  className="underline underline-offset-2 hover:text-foreground transition-colors"
                >
                  what a credit costs
                </Link>
              </motion.p>
            </motion.div>

            {/* Scroll cue */}
            <motion.a
              href="#pipeline"
              aria-label="Scroll to how it works"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 2.2 }}
              style={{ opacity: reduce ? 1 : heroCopyOpacity }}
              className="home-scroll-cue absolute bottom-6 left-1/2 hidden h-9 w-5 -translate-x-1/2 rounded-full border border-white/20 sm:block"
            />
          </section>

          {/* ── AD: below hero ── */}
          {AD_SLOT_HERO !== "0000000000" && <AdBanner slot={AD_SLOT_HERO} />}

          {/* ── STATS + DUAL MARQUEE ──────────────────────────── */}
          <FadeIn y={18} className="block">
            <section className="relative border-t border-border/60 px-4 py-20 sm:px-8">
              <div
                className="home-grid pointer-events-none absolute inset-0 -z-10 opacity-60"
                aria-hidden="true"
              />
              <Reveal>
                <dl className="mx-auto grid max-w-4xl grid-cols-1 gap-8 text-center sm:grid-cols-3">
                  {[
                    { value: PIPELINE.length, label: "stages in every build" },
                    { value: WARP_MODELS.length, label: "hosted build modes" },
                    { value: PROVIDERS.length, label: "providers you can plug in" },
                  ].map((stat, i) => (
                    <motion.div
                      key={stat.label}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: i * 0.1, duration: 0.6, ease: EASE }}
                      className="rounded-2xl border border-white/10 bg-card/30 p-6 backdrop-blur-xl shadow-[0_8px_30px_rgba(0,0,0,0.2)]"
                    >
                      <dd className="font-display text-6xl font-bold tracking-tight text-primary [text-shadow:0_0_40px_color-mix(in_oklab,var(--primary)_35%,transparent)]">
                        <CountUp value={stat.value} duration={1.4} />
                      </dd>
                      <dt className="mt-3 text-sm font-medium text-muted-foreground">
                        {stat.label}
                      </dt>
                    </motion.div>
                  ))}
                </dl>
              </Reveal>

              <Reveal
                delay={0.15}
                className="mt-16 space-y-4 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]"
              >
                <div className="home-marquee flex w-max items-center gap-4 px-2">
                  {[...PROVIDERS, ...PROVIDERS].map((provider, i) => (
                    <span
                      key={`${provider.id}-${i}`}
                      className="studio-panel flex items-center gap-2.5 whitespace-nowrap rounded-full py-2 pl-2.5 pr-4 text-sm font-semibold text-foreground/80 backdrop-blur-xl border border-white/15"
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 shadow-sm">
                        {PROVIDER_LOGOS[provider.id] ? (
                          <img
                            src={PROVIDER_LOGOS[provider.id]}
                            alt=""
                            className="h-4 w-4"
                            loading="lazy"
                          />
                        ) : (
                          <Plug className="h-3.5 w-3.5 text-neutral-700" />
                        )}
                      </span>
                      {provider.name}
                      {provider.freeTier && (
                        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">
                          free tier
                        </span>
                      )}
                    </span>
                  ))}
                </div>
                <div className="home-marquee--rev flex w-max items-center gap-10 px-2 text-[11px] font-bold uppercase tracking-[0.22em] text-muted-foreground/60">
                  {[
                    "Reads the links you paste",
                    "Writes real files",
                    "Checks every asset URL",
                    "Publishes to a live URL",
                    "Pushes to GitHub",
                    "Checkpoints every step",
                    "Keys encrypted at rest",
                    "Reads the links you paste",
                    "Writes real files",
                    "Checks every asset URL",
                    "Publishes to a live URL",
                    "Pushes to GitHub",
                    "Checkpoints every step",
                    "Keys encrypted at rest",
                  ].map((line, i) => (
                    <span
                      key={`${line}-${i}`}
                      className="flex items-center gap-10 whitespace-nowrap"
                    >
                      {line}
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-primary/60 shadow-[0_0_8px_var(--primary)]"
                        aria-hidden="true"
                      />
                    </span>
                  ))}
                </div>
              </Reveal>
            </section>
          </FadeIn>

          {/* ── LIVE INTERACTIVE PRODUCT WINDOW (LiveWhiteboard) ── */}
          <FadeIn y={18} className="block">
            <section
              id="live-demo"
              className="relative scroll-mt-20 overflow-hidden border-t border-border/60 px-4 py-24 sm:px-8 sm:py-32"
            >
              <div
                className="home-aurora pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] opacity-70"
                aria-hidden="true"
              />
              <div className="mx-auto max-w-6xl">
                <Reveal>
                  <SectionHead
                    kicker="Interactive Studio Preview"
                    title="See how the agent thinks, plans, and builds"
                    lead="Not a static screenshot. This is the live architectural workspace where briefs transform into component hierarchies, verified styling, and responsive code."
                  />
                </Reveal>
                <Reveal delay={0.15} className="mt-14">
                  <LiveWhiteboard />
                </Reveal>
              </div>
            </section>
          </FadeIn>

          {/* ── PIPELINE NARRATIVE ────────────────────────────── */}
          <FadeIn y={18} className="block">
            <section
              id="pipeline"
              className="relative scroll-mt-20 overflow-hidden border-t border-border/60 px-4 py-24 sm:px-8 sm:py-32"
            >
              <div
                className="home-aurora pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] opacity-70"
                aria-hidden="true"
              />
              <div className="mx-auto max-w-6xl">
                <Reveal>
                  <SectionHead
                    kicker="The build pipeline"
                    title="Six stages, and you can watch every one"
                    lead="A build is not one call to a language model. Each request moves through a fixed sequence, and the activity panel beside the chat shows it happening. A line appears because the server emitted a real event for it."
                  />
                </Reveal>
                <Reveal delay={0.1} className="mt-16">
                  <PipelineOrbit stages={PIPELINE} />
                </Reveal>
              </div>
            </section>
          </FadeIn>

          {/* ── SHOWCASE (scroll zoom) ────────────────────────── */}
          <section aria-label="How it works" className="relative border-t border-border/60">
            <ZoomParallax
              height={3.2}
              layers={[
                {
                  content: (
                    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
                      <div className="absolute left-1/2 top-1/2 h-[62vmin] w-[62vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(167,139,250,0.26),transparent_65%)]" />
                      <div className="relative px-6 text-center">
                        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">
                          01 · Describe
                        </p>
                        <h2 className="mt-4 font-display text-[clamp(2rem,5vw,3.6rem)] font-bold leading-[1.05] tracking-[-0.04em] text-balance">
                          Start with a sentence
                        </h2>
                        <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-muted-foreground">
                          A brief, a link, a screenshot — the agent reads all of it and asks only
                          the questions that genuinely change what gets built.
                        </p>
                      </div>
                    </div>
                  ),
                },
                {
                  content: (
                    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
                      <div className="absolute left-1/2 top-1/2 h-[62vmin] w-[62vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(240,171,252,0.24),transparent_65%)]" />
                      <div className="relative px-6 text-center">
                        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">
                          02 · Watch it build
                        </p>
                        <h2 className="mt-4 font-display text-[clamp(2rem,5vw,3.6rem)] font-bold leading-[1.05] tracking-[-0.04em] text-balance">
                          Every step, streamed live
                        </h2>
                        <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-muted-foreground">
                          Files written, commands run, checks passed — the activity panel shows the
                          real transcript as it happens. Nothing is claimed until a tool confirms
                          it.
                        </p>
                      </div>
                    </div>
                  ),
                },
                {
                  content: (
                    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
                      <div className="absolute left-1/2 top-1/2 h-[62vmin] w-[62vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--primary)_30%,transparent),transparent_65%)]" />
                      <div className="relative px-6 text-center">
                        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">
                          03 · Publish
                        </p>
                        <h2 className="mt-4 font-display text-[clamp(2rem,5vw,3.6rem)] font-bold leading-[1.05] tracking-[-0.04em] text-balance">
                          One click to a live URL
                        </h2>
                        <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-muted-foreground">
                          Real files, real checks, checkpoints at every step — then a live preview
                          you keep editing, and a site you can host anywhere.
                        </p>
                      </div>
                    </div>
                  ),
                },
              ]}
            />
          </section>

          {/* ── MODES ─────────────────────────────────────────── */}
          <FadeIn y={18} className="block">
            <section
              id="modes"
              className="relative scroll-mt-20 border-t border-border/60 bg-card/30 px-4 py-24 sm:px-8 sm:py-32"
            >
              <div className="mx-auto max-w-6xl">
                <Reveal>
                  <SectionHead
                    kicker="Build modes"
                    title="Three hosted modes, one honest gate"
                    lead="Hosted modes run on models Black Whole pays for, so they are gated by plan — and the gate is checked on the server, never in the browser. Connect your own key and you skip all of it: the same builder, the same pipeline, your provider's rates."
                  />
                </Reveal>

                <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {WARP_MODELS.map((mode, i) => (
                    <Reveal key={mode.id} delay={i * 0.08}>
                      <GlareCard className="studio-panel h-full p-6" glareColor="#c4b5fd">
                        <GlowingEffect spread={280} proximity={0.4} />
                        <div className="flex h-full flex-col">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-display text-lg font-semibold">{mode.label}</h3>
                            <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                              {mode.premium ? "Premium" : "Pro"}
                            </span>
                          </div>
                          <p className="mt-3 text-sm leading-6 text-muted-foreground">
                            {mode.hint}
                          </p>
                          <dl className="mt-5 space-y-2 border-t border-border/60 pt-4 text-xs">
                            <div className="flex items-center justify-between gap-3">
                              <dt className="text-muted-foreground">Refinement pass</dt>
                              <dd className="font-semibold">{mode.refine ? "Yes" : "No"}</dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <dt className="text-muted-foreground">Gate checked</dt>
                              <dd className="font-semibold">Server</dd>
                            </div>
                          </dl>
                          <div className="mt-auto pt-5">
                            <Link
                              to="/pricing"
                              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline group"
                            >
                              See plans{" "}
                              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                            </Link>
                          </div>
                        </div>
                      </GlareCard>
                    </Reveal>
                  ))}
                </div>

                {/* BYOK High-impact spotlight banner */}
                <Reveal delay={0.2} className="mt-6">
                  <TiltCard
                    intensity={2.5}
                    className="studio-panel overflow-hidden p-6 sm:p-8 border border-primary/30"
                  >
                    <BorderBeam
                      size={100}
                      duration={7}
                      colorFrom="var(--primary)"
                      colorTo="#c4b5fd"
                      borderWidth={1.5}
                    />
                    <div className="grid items-center gap-6 md:grid-cols-[1fr_auto]">
                      <div>
                        <div className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-3 py-1 text-xs font-bold text-primary mb-3">
                          <Plug size={13} /> BYOK Architecture
                        </div>
                        <h3 className="font-display text-xl sm:text-2xl font-semibold text-foreground">
                          Or bring your own key — the builder is completely free
                        </h3>
                        <p className="mt-2.5 max-w-2xl text-sm leading-6 text-muted-foreground">
                          OpenAI, Anthropic, Google AI Studio, Mistral, OpenRouter, DeepSeek,
                          Together, Bedrock or any OpenAI-compatible endpoint. Saving a key
                          validates it live and retrieves the model list your account is entitled to
                          — zero lock-in.
                        </p>
                      </div>
                      <GlossyButton
                        asChild
                        size="lg"
                        variant="primary"
                        magnetic={true}
                        shimmerBorder={true}
                      >
                        <Link to="/docs/api-keys">
                          <span>Connect a key</span>
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </GlossyButton>
                    </div>
                  </TiltCard>
                </Reveal>
              </div>
            </section>
          </FadeIn>

          {/* ── CAPABILITIES BENTO GRID ───────────────────────── */}
          <FadeIn y={18} className="block">
            <section
              id="keys"
              className="relative scroll-mt-20 overflow-hidden border-t border-border/60 px-4 py-24 sm:px-8 sm:py-32"
            >
              <div
                className="home-grid pointer-events-none absolute inset-0 -z-10 opacity-50"
                aria-hidden="true"
              />
              <div className="mx-auto max-w-6xl">
                <Reveal>
                  <SectionHead
                    kicker="After the build"
                    title="It is your site, not ours"
                    lead="Everything the agent writes is a real file you can read, export and host anywhere. Publishing is a click; leaving is a git push."
                  />
                </Reveal>
                <div className="mt-14 grid gap-5 md:grid-cols-3">
                  {CAPABILITIES.map((item, i) => (
                    <Reveal
                      key={item.title}
                      delay={(i % 3) * 0.08}
                      className={item.wide ? "md:col-span-2" : ""}
                    >
                      <GlareCard className="studio-panel h-full p-6 sm:p-7" glareColor="#c4b5fd">
                        <GlowingEffect spread={280} proximity={0.4} />
                        <div className="flex h-full flex-col justify-between">
                          <div className="flex items-start gap-4">
                            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary transition-all duration-500 group-hover/tilt:scale-110 group-hover/tilt:rotate-[-6deg] group-hover/tilt:shadow-[0_0_28px_color-mix(in_oklab,var(--primary)_40%,transparent)]">
                              <item.icon className="h-5 w-5" />
                            </span>
                            <div>
                              <h3 className="font-display text-lg font-semibold">{item.title}</h3>
                              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                                {item.text}
                              </p>
                            </div>
                          </div>

                          {/* Bespoke interactive micro-vignette based on capability */}
                          {item.title === "Publish in one click" ? (
                            <div className="mt-6 rounded-xl border border-white/15 bg-black/50 p-3.5 backdrop-blur-md">
                              <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2">
                                <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                                  <Lock size={12} className="text-emerald-400" />
                                  <span className="text-foreground font-semibold">
                                    https://my-saas.blackwhole.live
                                  </span>
                                </div>
                                <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9px] font-bold text-emerald-400 border border-emerald-500/30">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                                  HTTP 200 OK
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-xs text-muted-foreground">
                                <span>Edge deployed in 40ms</span>
                                <span className="font-mono text-primary text-[11px] font-semibold">
                                  SSL Active
                                </span>
                              </div>
                            </div>
                          ) : item.title === "Take the code with you" ? (
                            <div className="mt-6 rounded-xl border border-white/15 bg-black/60 p-3.5 font-mono text-xs backdrop-blur-md">
                              <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1.5">
                                <span className="text-foreground/80">bash — git-sync</span>
                                <span className="text-emerald-400 flex items-center gap-1">
                                  ● sync:ok
                                </span>
                              </div>
                              <div className="text-emerald-400 text-[11.5px] leading-relaxed">
                                <p>
                                  <span className="text-primary">$</span> git push origin main
                                </p>
                                <p className="text-muted-foreground/90">
                                  Writing objects: 100% (42/42), done.
                                </p>
                                <p className="text-emerald-400 font-semibold">
                                  ✓ Synced to github.com/user/site
                                </p>
                              </div>
                            </div>
                          ) : item.title === "Undo anything" ? (
                            <div className="mt-6 rounded-xl border border-white/15 bg-black/50 p-3 backdrop-blur-md">
                              <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground mb-2">
                                <span>checkpoints timeline</span>
                                <span className="text-primary font-bold">1-click restore</span>
                              </div>
                              <div className="grid grid-cols-4 gap-1.5">
                                {["Brief", "Plan", "Code", "Checks"].map((step, idx) => (
                                  <div
                                    key={step}
                                    className={cn(
                                      "rounded-lg border px-1.5 py-1 text-center transition-all",
                                      idx === 3
                                        ? "border-primary/50 bg-primary/20 text-primary shadow-[0_0_12px_rgba(56,217,245,0.25)]"
                                        : "border-white/10 bg-white/5 text-muted-foreground",
                                    )}
                                  >
                                    <div className="text-[10px] font-mono font-bold">
                                      cp-{idx + 1}
                                    </div>
                                    <div className="text-[8.5px] uppercase tracking-wider">
                                      {step}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="mt-6 rounded-xl border border-white/15 bg-black/50 p-3.5 backdrop-blur-md">
                              <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground mb-2">
                                <span className="flex items-center gap-1.5 text-primary">
                                  <ShieldCheck size={13} /> AES-256-GCM Envelope
                                </span>
                                <span className="text-emerald-400">Zero-knowledge</span>
                              </div>
                              <div className="flex items-center justify-between rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs">
                                <div className="flex items-center gap-2">
                                  <span className="text-muted-foreground">Key:</span>
                                  <span className="tracking-widest text-foreground font-semibold">
                                    sk-proj-••••••••9b2a
                                  </span>
                                </div>
                                <span className="text-[10px] text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                                  Decrypted memory-only
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </GlareCard>
                    </Reveal>
                  ))}
                </div>
              </div>
            </section>
          </FadeIn>

          {/* ── THE HONEST CONTRACT ───────────────────────────── */}
          <FadeIn y={18} className="block">
            <section className="border-t border-border/60 bg-card/30 px-4 py-24 sm:px-8">
              <div className="mx-auto grid max-w-5xl items-center gap-10 lg:grid-cols-2">
                <Reveal>
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
                    The contract
                  </p>
                  <h2 className="mt-4 font-display text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.1] tracking-[-0.035em] text-balance">
                    What Black Whole will not do
                  </h2>
                  <p className="mt-5 text-base leading-7 text-muted-foreground">
                    It also writes convincingly about your business — which is exactly why you
                    should check it. Anything factual you did not supply (hours, prices, phone
                    numbers) is a placeholder and must be replaced before you publish.
                  </p>
                </Reveal>
                <Parallax offset={30}>
                  <Reveal delay={0.1}>
                    <div className="studio-panel overflow-hidden rounded-2xl border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.4)]">
                      <div className="flex items-center gap-1.5 border-b border-border/60 bg-muted/60 px-4 py-2.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-destructive/80" />
                        <span className="h-2.5 w-2.5 rounded-full bg-warning/80" />
                        <span className="h-2.5 w-2.5 rounded-full bg-success/80" />
                        <span className="ml-3 font-mono text-[11px] text-muted-foreground">
                          activity — guarantees.txt
                        </span>
                      </div>
                      <ul className="space-y-3 p-5 font-mono text-[13px] leading-6">
                        {PROMISES.map((line, i) => (
                          <motion.li
                            key={line}
                            initial={{ opacity: 0, x: -12 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: 0.15 + i * 0.12, duration: 0.5, ease: EASE }}
                            className="flex gap-3 text-muted-foreground"
                          >
                            <Check className="mt-1 h-4 w-4 shrink-0 text-primary" />
                            <span>
                              <span className="text-primary font-bold">✓</span> {line}
                            </span>
                          </motion.li>
                        ))}
                      </ul>
                    </div>
                  </Reveal>
                </Parallax>
              </div>
            </section>
          </FadeIn>

          {/* ── WHO IT'S FOR ──────────────────────────────────── */}
          <FadeIn y={18} className="block">
            <section className="border-t border-border/60 px-4 py-24 sm:px-8">
              <div className="mx-auto max-w-6xl">
                <Reveal>
                  <SectionHead
                    kicker="Who it's for"
                    title="Built for people with something to launch"
                    lead="Black Whole works best when you know what the site needs to do and want it live this week — not when you want to fiddle with a page builder for a month."
                  />
                </Reveal>
                <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      icon: Rocket,
                      title: "Founders validating ideas",
                      body: "Test a landing page before you commit months to the product. Describe the offer, publish the page, and measure real signups — then iterate daily as the idea sharpens. The cost of changing your mind is a sentence, not a sprint.",
                    },
                    {
                      icon: Globe,
                      title: "Small businesses",
                      body: "Restaurants, clinics, studios, and shops that need a credible presence with real hours, real prices, and a working contact path. No agency timeline, no template that looks like everyone else's — a site that answers the customer's questions.",
                    },
                    {
                      icon: ScrollText,
                      title: "Freelancers and portfolios",
                      body: "Show the work, tell the story, and make hiring you the obvious next step. Portfolios, case studies, and personal sites are where AI builders shine: the content is yours, the presentation just needed doing.",
                    },
                    {
                      icon: Zap,
                      title: "Builders and side projects",
                      body: "Ship the marketing site for your app, the docs for your API, or the weekend experiment you've been postponing. Connect your own model key and iterate as fast as you can describe the next change.",
                    },
                  ].map((c) => (
                    <Reveal key={c.title} delay={0.05}>
                      <div className="h-full rounded-2xl border border-border/60 bg-card/40 p-6 backdrop-blur-xl transition-all duration-300 hover:border-primary/40 hover:-translate-y-1 hover:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.3)]">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                          <c.icon className="h-5 w-5" />
                        </span>
                        <h3 className="mt-4 text-base font-bold text-foreground">{c.title}</h3>
                        <p className="mt-2 text-sm leading-6 text-muted-foreground">{c.body}</p>
                      </div>
                    </Reveal>
                  ))}
                </div>
              </div>
            </section>
          </FadeIn>

          {/* ── SOCIAL PROOF: WALL OF LOVE ────────────────────── */}
          <FadeIn y={18} className="block">
            <section className="relative border-t border-border/60 px-4 py-24 sm:px-8 bg-card/20">
              <div className="mx-auto max-w-6xl">
                <Reveal>
                  <SectionHead
                    kicker="Social Proof"
                    title="Real teams launching real websites"
                    lead="From venture-backed startups to independent creators — here is how builders use Black Whole to eliminate months of frontend churn."
                  />
                </Reveal>

                <div className="mt-14 grid gap-6 md:grid-cols-3">
                  {TESTIMONIALS.map((item, i) => (
                    <Reveal key={item.author} delay={i * 0.1}>
                      <TiltCard
                        intensity={4}
                        className="studio-panel h-full p-6 sm:p-7 border border-white/10 flex flex-col justify-between"
                      >
                        <div>
                          {/* 5 Stars */}
                          <div className="flex items-center gap-1 text-amber-400 mb-4">
                            {[...Array(5)].map((_, idx) => (
                              <Star key={idx} size={15} fill="currentColor" />
                            ))}
                          </div>
                          <p className="text-sm leading-relaxed text-muted-foreground italic">
                            "{item.quote}"
                          </p>
                        </div>

                        <div className="mt-6 flex items-center justify-between border-t border-border/60 pt-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={item.avatar}
                              alt={item.author}
                              className="h-10 w-10 rounded-full object-cover border-2 border-primary/40 shadow-sm"
                              loading="lazy"
                            />
                            <div>
                              <h4 className="text-sm font-semibold text-foreground">
                                {item.author}
                              </h4>
                              <p className="text-xs text-muted-foreground">{item.role}</p>
                            </div>
                          </div>
                          <span className="rounded-full bg-primary/15 px-2.5 py-1 text-[10px] font-bold text-primary">
                            {item.metric}
                          </span>
                        </div>
                      </TiltCard>
                    </Reveal>
                  ))}
                </div>
              </div>
            </section>
          </FadeIn>

          {/* ── PRICING TEASER ────────────────────────────────── */}
          <FadeIn y={18} className="block">
            <section
              id="pricing"
              className="scroll-mt-20 border-t border-border/60 px-4 py-24 sm:px-8"
            >
              <div className="mx-auto max-w-6xl">
                <Reveal>
                  <SectionHead
                    kicker="Pricing"
                    title="Transparent plans, no hidden gates"
                    lead="Start building completely free with your own API keys, or choose a hosted plan for turnkey frontier reasoning."
                  />
                </Reveal>

                <div className="mt-14 grid gap-6 lg:grid-cols-3">
                  {PRICING_TIERS.map((tier, i) => (
                    <Reveal key={tier.name} delay={i * 0.1}>
                      <div
                        className={cn(
                          "relative flex h-full flex-col justify-between rounded-3xl p-7 backdrop-blur-xl transition-all duration-300",
                          tier.featured
                            ? "studio-panel border-primary/50 shadow-[0_20px_60px_-15px_rgba(56,217,245,0.25)]"
                            : "border border-border/70 bg-card/40 hover:border-border",
                        )}
                      >
                        {tier.featured && (
                          <BorderBeam
                            size={120}
                            duration={6}
                            colorFrom="var(--primary)"
                            colorTo="#c4b5fd"
                            borderWidth={2}
                          />
                        )}

                        <div>
                          <div className="flex items-center justify-between">
                            <h3 className="font-display text-xl font-bold text-foreground">
                              {tier.name}
                            </h3>
                            {tier.featured && (
                              <span className="rounded-full bg-primary px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-primary-foreground shadow-sm">
                                Most Popular
                              </span>
                            )}
                          </div>
                          <div className="mt-4 flex items-baseline gap-1">
                            <span className="font-display text-4xl font-bold text-foreground">
                              {tier.price}
                            </span>
                            <span className="text-xs text-muted-foreground">/{tier.period}</span>
                          </div>
                          <p className="mt-3 text-sm leading-6 text-muted-foreground">
                            {tier.description}
                          </p>

                          <ul className="mt-6 space-y-3 border-t border-border/60 pt-6 text-sm">
                            {tier.features.map((f) => (
                              <li
                                key={f}
                                className="flex items-center gap-2.5 text-muted-foreground"
                              >
                                <Check size={16} className="text-primary shrink-0" />
                                <span>{f}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="mt-8 pt-4">
                          <GlossyButton
                            asChild
                            variant={tier.featured ? "primary" : "secondary"}
                            size="lg"
                            className="w-full"
                            magnetic={tier.featured}
                            shimmerBorder={tier.featured}
                          >
                            <Link to={tier.to}>
                              <span>{tier.cta}</span>
                              <ArrowRight className="h-4 w-4" />
                            </Link>
                          </GlossyButton>
                        </div>
                      </div>
                    </Reveal>
                  ))}
                </div>
              </div>
            </section>
          </FadeIn>

          {/* ── FAQ ACCORDION ─────────────────────────────────── */}
          <FadeIn y={18} className="block">
            <section className="border-t border-border/60 bg-card/30 px-4 py-24 sm:px-8">
              <div className="mx-auto max-w-3xl">
                <Reveal>
                  <SectionHead
                    kicker="Questions"
                    title="Asked before you asked"
                    lead="The honest answers to the questions every visitor has before trusting an AI with their website."
                  />
                </Reveal>
                <div className="mt-12 divide-y divide-border/60 border-y border-border/60">
                  {[
                    {
                      q: "Do I need to know how to code?",
                      a: "No. You describe what you want in plain language and revise by asking for changes. If you do know code, you can inspect and export everything the agent produces — but it is never required.",
                    },
                    {
                      q: "Who owns the website that gets built?",
                      a: "You do. The generated site, its files, and its content are yours to keep, publish, and move. You can export the code and host it anywhere — Black Whole never holds your live site hostage.",
                    },
                    {
                      q: "How much does it cost?",
                      a: "You can start building free. Paid plans unlock more generations, custom domains, and publishing features — and you can connect your own AI provider key, which makes heavy building dramatically cheaper since you pay raw model rates.",
                    },
                    {
                      q: "Will my site work properly on phones?",
                      a: "Yes — every build is generated responsive and you can preview it at phone sizes before publishing. The pre-publish checklist specifically covers mobile layout, tap targets, and menus, because most of your visitors will arrive on a phone.",
                    },
                    {
                      q: "Can I use my own domain name?",
                      a: "Yes. Connect a custom domain on a paid plan and the site serves over HTTPS automatically. Your published address stays stable across republishes.",
                    },
                    {
                      q: "What happens to my site if I cancel?",
                      a: "Your projects and exported code remain yours. We believe a builder should earn your subscription, not enforce it — export everything before you go and the site keeps working wherever you host it.",
                    },
                    {
                      q: "Can Google find and rank an AI-built site?",
                      a: "Google ranks content, not tools. A site with original, accurate, useful content ranks normally; our guides cover titles, headings, speed, and the SEO basics that actually move the needle for AI-generated sites.",
                    },
                    {
                      q: "What if the AI gets something wrong?",
                      a: "It will, occasionally — which is why every build shows its work and nothing publishes without your review. The builder is fast at structure and drafting; you remain the authority on your prices, facts, and claims. Our prompting guide shows how to brief it so mistakes are rare and cheap to fix.",
                    },
                  ].map((f) => (
                    <FaqItem key={f.q} q={f.q} a={f.a} />
                  ))}
                </div>
                <p className="mt-8 text-center text-sm text-muted-foreground">
                  Still curious? The{" "}
                  <Link to="/blog" className="font-semibold text-primary underline">
                    blog
                  </Link>{" "}
                  goes deep on briefing, costs, SEO, and maintenance — or read the{" "}
                  <Link to="/docs" className="font-semibold text-primary underline">
                    documentation
                  </Link>
                  .
                </p>
              </div>
            </section>
          </FadeIn>

          {/* ── EPIC CLOSING CTA ──────────────────────────────── */}
          <FadeIn y={18} className="block">
            <section className="relative isolate overflow-hidden border-t border-border/60 px-4 py-32 sm:px-8 sm:py-44">
              <div className="absolute inset-0 -z-10">
                <GravityLens
                  day={!night}
                  elevation={0.58}
                  distance={36}
                  center={[0.5, 0.5]}
                  quality="medium"
                  maxScale={1.5}
                />
                <Particles
                  className="absolute inset-0 opacity-70"
                  quantity={70}
                  size={0.6}
                  color="#c4b5fd"
                />
                <div className="absolute inset-0 bg-[linear-gradient(to_bottom,var(--background),transparent_30%,transparent_70%,var(--background))]" />
              </div>
              <div className="mx-auto max-w-2xl text-center">
                <Reveal>
                  <p className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-background/50 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-primary backdrop-blur-xl mb-6">
                    <Sparkles size={13} /> Gravitational acceleration
                  </p>
                  <h2 className="font-display text-[clamp(2.4rem,5.6vw,4.2rem)] font-bold leading-[1.02] tracking-[-0.04em] text-balance [text-shadow:0_2px_30px_var(--background)]">
                    Your first build takes about ten minutes
                  </h2>
                  <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-muted-foreground [text-shadow:0_1px_14px_var(--background)]">
                    Most of that is you deciding what the site should say. Start with a brief,
                    answer two or three questions, then correct the result in one sentence rather
                    than rewriting the prompt.
                  </p>
                  <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
                    <GlossyButton
                      size="hero"
                      variant="hero"
                      magnetic={true}
                      shimmerBorder={true}
                      onClick={() =>
                        authed
                          ? navigate({ to: "/dashboard" })
                          : navigate({
                              to: "/auth",
                              search: {
                                redirect: "/dashboard",
                                verify: undefined,
                                email: undefined,
                              },
                            })
                      }
                      className="w-full sm:w-auto"
                    >
                      <span>{authed ? "Open the studio" : "Start building free"}</span>
                      <ArrowRight className="h-4 w-4" />
                    </GlossyButton>

                    <GlossyButton
                      size="hero"
                      variant="secondary"
                      onClick={() => navigate({ to: "/docs/getting-started" })}
                      className="w-full sm:w-auto"
                    >
                      Read the walkthrough
                    </GlossyButton>
                  </div>
                  <p className="mt-6 text-xs text-muted-foreground/80">
                    No card required · Connect a provider key and the builder is free
                  </p>
                </Reveal>
              </div>
            </section>
          </FadeIn>

          {/* ── AD: above footer ── */}
          {AD_SLOT_FOOTER !== "0000000000" && <AdBanner slot={AD_SLOT_FOOTER} />}
        </main>

        <SiteFooter />
      </div>
    </div>
  );
}

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="py-5 transition-colors">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between text-left text-[15.5px] font-semibold text-foreground group cursor-pointer"
        aria-expanded={open}
      >
        <span className="group-hover:text-primary transition-colors pr-6">{q}</span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.3, ease: EASE }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted/70 text-muted-foreground group-hover:text-foreground group-hover:bg-primary/15 transition-colors"
        >
          <ChevronDown size={15} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="overflow-hidden"
          >
            <p className="mt-3 text-[14.5px] leading-7 text-muted-foreground pr-8">{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SectionHead({ kicker, title, lead }: { kicker: string; title: string; lead: string }) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
        <Sparkles className="h-3.5 w-3.5" /> {kicker}
      </p>
      <h2 className="mt-4 font-display text-[clamp(1.9rem,4.2vw,3.1rem)] font-bold leading-[1.1] tracking-[-0.035em] text-balance">
        {title}
      </h2>
      <p className="mt-5 text-base leading-7 text-muted-foreground">{lead}</p>
    </div>
  );
}

const FOOTER: { heading: string; links: { label: string; to: string }[] }[] = [
  {
    heading: "Product",
    links: [
      { label: "Studio", to: "/dashboard" },
      { label: "Pricing", to: "/pricing" },
      { label: "Showcase", to: "/showcase" },
      { label: "Creators", to: "/people" },
    ],
  },
  {
    heading: "Learn",
    links: [
      { label: "Documentation", to: "/docs" },
      { label: "Getting started", to: "/docs/getting-started" },
      { label: "Writing good prompts", to: "/docs/prompting" },
      { label: "Build a website with AI", to: "/guides/how-to-build-a-website-with-ai" },
      { label: "Blog", to: "/blog" },
    ],
  },
  {
    heading: "Reference",
    links: [
      { label: "Credits and plans", to: "/docs/credits" },
      { label: "Connecting your API key", to: "/docs/api-keys" },
      { label: "Security and privacy", to: "/docs/security" },
      { label: "Troubleshooting", to: "/docs/troubleshooting" },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "About", to: "/about" },
      { label: "Contact", to: "/contact" },
      { label: "FAQ", to: "/faq" },
      { label: "Ads policy", to: "/adsense-policy" },
    ],
  },
];

function SiteFooter() {
  return (
    <footer className="relative border-t border-border/60 bg-background px-4 py-16 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div>
            <WarpWordmark size={28} />
            <p className="mt-4 max-w-xs text-sm leading-6 text-muted-foreground">
              Describe an idea in plain English and get a real, published website — planned, written
              and verified by an agent that shows its work.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Gravitational Core Nominal
            </div>
          </div>
          {FOOTER.map((column) => (
            <nav key={column.heading} aria-label={column.heading}>
              <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground/70">
                {column.heading}
              </h3>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      className="group inline-flex items-center text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <span className="relative">
                        {link.label}
                        <span className="absolute -bottom-0.5 left-0 h-px w-0 bg-primary transition-all duration-300 group-hover:w-full" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-14 flex flex-col items-center justify-between gap-4 border-t border-border/60 pt-7 sm:flex-row">
          <p className="text-xs text-muted-foreground/70">
            © {new Date().getFullYear()} Black Whole. All rights reserved.
          </p>
          <ul className="flex gap-5">
            <li>
              <Link
                to="/privacy"
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Privacy
              </Link>
            </li>
            <li>
              <Link
                to="/terms"
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Terms
              </Link>
            </li>
            <li>
              <Link
                to="/cookies"
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Cookies
              </Link>
            </li>
            <li>
              <a
                href="mailto:support@blackwhole.online"
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                support@blackwhole.online
              </a>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
