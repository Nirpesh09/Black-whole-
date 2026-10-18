import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  Check,
  Github,
  Globe,
  History,
  KeyRound,
  Menu,
  Moon,
  Radar,
  Rocket,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import openaiLogo from "@lobehub/icons-static-svg/icons/openai.svg";
import anthropicLogo from "@lobehub/icons-static-svg/icons/anthropic.svg";
import geminiLogo from "@lobehub/icons-static-svg/icons/gemini-color.svg";
import mistralLogo from "@lobehub/icons-static-svg/icons/mistral-color.svg";
import openrouterLogo from "@lobehub/icons-static-svg/icons/openrouter-color.svg";
import deepseekLogo from "@lobehub/icons-static-svg/icons/deepseek-color.svg";
import togetherLogo from "@lobehub/icons-static-svg/icons/together-color.svg";
import bedrockLogo from "@lobehub/icons-static-svg/icons/bedrock-color.svg";
import { GravityLens } from "@/components/home/GravityLens";
import { LiveWhiteboard } from "@/components/home/LiveWhiteboard";
import { Meteors } from "@/components/home/rebuild/meteors";
import { BlackHoleVortex } from "@/components/home/rebuild/black-hole-vortex";
import { MovingBorder } from "@/components/home/rebuild/moving-border";
import { InfiniteMovingCards } from "@/components/home/rebuild/infinite-moving-cards";
import { SpotlightCard } from "@/components/home/rebuild/spotlight-card";
import { Card3D } from "@/components/home/rebuild/card-3d";
import { WobbleCard } from "@/components/home/rebuild/wobble-card";
import { TracingBeam } from "@/components/home/rebuild/tracing-beam";
import { BouncyAccordion } from "@/components/home/rebuild/bouncy-accordion";
import { RollingText } from "@/components/home/rebuild/rolling-text";
import { MouseGlow } from "@/components/home/rebuild/mouse-glow";
import { Aurora } from "@/components/home/rebuild/aurora";
import { DotGrid } from "@/components/home/rebuild/dot-grid";
import { FlipWords } from "@/components/home/rebuild/flip-words";
import { BackgroundBeams } from "@/components/home/rebuild/background-beams";
import { BuildLogFloater, SitePreviewFloater } from "@/components/home/rebuild/hero-floaters";
import { Spotlight } from "@/components/magicui/spotlight";
import { TextGenerateEffect } from "@/components/magicui/text-generate-effect";
import { GlowingEffect } from "@/components/magicui/glowing-effect";
import { ShootingStars } from "@/components/cosmic/shooting-stars";
import { CountUp } from "@/components/dashboard/count-up";
import { PromptBar } from "@/components/ui/PromptBar";
import { EASE, Reveal, ScrollProgress } from "@/components/home/motion";
import { WarpWordmark } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { GlossyButton } from "@/components/ui/GlossyButton";
import { useAuth } from "@/hooks/use-auth";
import { createProject } from "@/lib/projects.functions";
import { savePendingPrompt } from "@/lib/pending-prompt";
import { WEBSITE_TEMPLATES } from "@/lib/website-templates/catalog";
import { PROVIDERS } from "@/lib/providers.catalog";
import {
  getUtcPhase,
  readPhaseChoice,
  resolvePhase,
  writePhaseChoice,
  type HomePhase,
  type PhaseChoice,
} from "@/lib/home-phase";

// ─────────────────────────────────────────────────────────────────────────
// Route
// ─────────────────────────────────────────────────────────────────────────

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

// ─────────────────────────────────────────────────────────────────────────
// Content
// ─────────────────────────────────────────────────────────────────────────

const PIPELINE = [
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

const MODES = [
  {
    title: "Plan mode",
    text: "The agent hands you the outline — pages, sections, data — and waits for your approval before a single file is written. Best when the brief matters.",
    chip: "Approve first, then build",
  },
  {
    title: "Build mode",
    text: "Hands off the wheel. The agent keeps its plan internal and starts writing immediately, pausing only for questions that genuinely change the outcome.",
    chip: "Full speed ahead",
  },
  {
    title: "Bring your own key",
    text: "Connect an OpenAI, Anthropic, Gemini or OpenRouter key and every build bills at raw provider rates. The studio itself stays free, forever.",
    chip: "$0 studio fee",
  },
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

const FAQ_ITEMS = [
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
];

const HERO_STATS = [
  { value: 12480, suffix: "+", label: "sites described into existence" },
  { value: 9, suffix: " providers", label: "bring your own key" },
  { value: 6, suffix: " stages", label: "every build is verified" },
  { value: 10, suffix: " min", label: "first build end to end" },
];

// ─────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────

function useUtcClock(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function SectionHead({ kicker, title, lead }: { kicker: string; title: string; lead: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <Reveal>
        <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-primary">{kicker}</p>
        <h2 className="font-display mt-4 text-balance text-3xl font-bold tracking-[-0.03em] sm:text-4xl">
          {title}
        </h2>
        <p className="mt-4 text-base leading-7 text-muted-foreground">{lead}</p>
      </Reveal>
    </div>
  );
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

// ─────────────────────────────────────────────────────────────────────────
// Landing
// ─────────────────────────────────────────────────────────────────────────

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

  // ── Day / night cycle ────────────────────────────────────────────────────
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

  // ── Hero scroll choreography: the lens tilts as you scroll ────────────────
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroCopyY = useTransform(heroProgress, [0, 1], [0, 160]);
  const heroCopyOpacity = useTransform(heroProgress, [0, 0.6], [1, 0]);
  const heroSceneY = useTransform(heroProgress, [0, 1], [0, -120]);
  const heroSceneY2 = useTransform(heroProgress, [0, 1], [0, 90]);
  const heroSceneOpacity = useTransform(heroProgress, [0, 0.5], [1, 0]);

  const [dynamicElev, setDynamicElev] = useState(0.17);
  const [dynamicDist, setDynamicDist] = useState(27);
  useEffect(() => {
    if (reduce) return;
    let lastE = 0.17;
    let queued = false;
    return heroProgress.on("change", (v) => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const e = Math.round((0.17 + v * 0.21) * 50) / 50;
        if (Math.abs(e - lastE) < 0.02) return;
        lastE = e;
        setDynamicElev(e);
        setDynamicDist(27 + v * 6);
      });
    });
  }, [heroProgress, reduce]);

  // ── Floating navbar appears once you leave the hero ─────────────────────
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 320);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // ── Start a build (real flow: authed → create project) ──────────────────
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

  const phaseIcon =
    choice === "auto" ? (
      <Globe className="h-4 w-4" />
    ) : night ? (
      <Moon className="h-4 w-4" />
    ) : (
      <Sun className="h-4 w-4" />
    );

  return (
    <div
      data-phase={phase}
      className={`workspace-root min-h-screen bg-background text-foreground ${night ? "home-night" : "home-day"} selection:bg-primary/30 selection:text-white`}
    >
      {night && <ShootingStars className="z-0 opacity-80" />}
      <ScrollProgress />
      <MouseGlow />

      {sweep && (
        <div
          key={sweep.key}
          aria-hidden="true"
          className={`home-sweep home-sweep--${sweep.phase}`}
          onAnimationEnd={() => setSweep(null)}
        />
      )}

      <div className="cinema-film-grain" aria-hidden="true" />

      <a
        href="#brief"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to the prompt
      </a>

      {/* ══ FLOATING NAVBAR ════════════════════════════════════════════ */}
      <motion.header
        initial={reduce ? false : { y: -90, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.7, delay: 0.2, ease: EASE }}
        className={cn(
          "fixed inset-x-0 top-0 z-50 transition-all duration-500",
          scrolled
            ? "border-b border-white/10 bg-background/70 py-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.5)] backdrop-blur-2xl sm:py-3"
            : "border-b border-transparent bg-transparent py-5 sm:py-6",
        )}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-8">
          <Link
            to="/"
            aria-label="Black Whole home"
            className="transition-transform hover:scale-[1.02]"
          >
            <WarpWordmark size={30} />
          </Link>

          <nav
            aria-label="Main"
            className="hidden items-center gap-1 rounded-full border border-white/15 bg-card/40 px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] backdrop-blur-xl lg:flex"
          >
            {NAV.map((item) => (
              <span key={item.label} className="contents">
                {"to" in item ? (
                  <Link
                    to={item.to}
                    className="rounded-full px-3.5 py-1.5 text-[13.5px] font-medium text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <a
                    href={item.href}
                    className="rounded-full px-3.5 py-1.5 text-[13.5px] font-medium text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
                  >
                    {item.label}
                  </a>
                )}
              </span>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={cycleChoice}
              title={`Theme: ${choice} (click to change)`}
              aria-label={`Theme: ${choice}. Click to change.`}
              className="flex h-9 items-center gap-2 rounded-full border border-white/15 bg-card/40 px-3.5 text-xs font-semibold text-muted-foreground backdrop-blur-xl transition-colors hover:text-foreground"
            >
              {phaseIcon}
              <span className="hidden sm:inline capitalize">{choice}</span>
            </button>
            {authed ? (
              <UserMenu />
            ) : (
              <GlossyButton
                size="sm"
                onClick={() =>
                  navigate({
                    to: "/auth",
                    search: { redirect: "/dashboard", verify: undefined, email: undefined },
                  })
                }
              >
                Open Studio
              </GlossyButton>
            )}
            <button
              type="button"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-card/40 backdrop-blur-xl lg:hidden"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <motion.nav
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-4 mt-3 flex flex-col gap-1 rounded-2xl border border-white/10 bg-background/95 p-3 backdrop-blur-2xl lg:hidden"
          >
            {NAV.map((item) =>
              "to" in item ? (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-white/10 hover:text-foreground"
                >
                  {item.label}
                </Link>
              ) : (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-white/10 hover:text-foreground"
                >
                  {item.label}
                </a>
              ),
            )}
          </motion.nav>
        )}
      </motion.header>

      <main>
        {/* ══ HERO — WebGL lens + meteors + spotlight ═══════════════════════ */}
        <section
          ref={heroRef}
          id="brief"
          aria-label="Describe your website"
          className="relative flex min-h-[100svh] items-center justify-center overflow-hidden px-4 pb-24 pt-32 sm:px-8"
        >
          <div className="absolute inset-0 -z-10">
            <BlackHoleVortex night={night} className="opacity-60 sm:opacity-100" />
            <Aurora night={night} />
            <DotGrid opacity={night ? 0.35 : 0.5} />
            <GravityLens
              day={!night}
              elevation={dynamicElev}
              distance={dynamicDist}
              center={[0.5, 0.52]}
              quality="high"
            />
            <Meteors number={night ? 18 : 14} />
            <Spotlight
              className="-top-40 left-0 md:-top-20 md:left-60"
              color={night ? "rgba(56, 217, 245, 0.16)" : "rgba(255, 246, 234, 0.22)"}
            />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_44%,var(--background)_100%)]" />
          </div>

          {/* Floating studio artifacts — fill the frame sides */}
          <motion.div
            style={reduce ? undefined : { y: heroSceneY, opacity: heroSceneOpacity }}
            className="pointer-events-none absolute left-6 top-1/2 hidden -translate-y-1/2 lg:block xl:left-16"
            aria-hidden="true"
          >
            <BuildLogFloater />
          </motion.div>
          <motion.div
            style={reduce ? undefined : { y: heroSceneY2, opacity: heroSceneOpacity }}
            className="pointer-events-none absolute right-6 top-1/2 hidden -translate-y-1/2 lg:block xl:right-16"
            aria-hidden="true"
          >
            <SitePreviewFloater />
          </motion.div>

          <motion.div
            style={reduce ? undefined : { y: heroCopyY, opacity: heroCopyOpacity }}
            className="mx-auto flex w-full max-w-3xl flex-col items-center text-center"
          >
            <Reveal delay={0.1}>
              <p className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-background/50 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.24em] text-primary backdrop-blur-xl">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
                </span>
                Free vibe-coding studio
              </p>
            </Reveal>

            <Reveal delay={0.2}>
              <h1 className="font-display mt-7 text-balance text-[clamp(2.8rem,9vw,6.5rem)] font-bold uppercase leading-[0.94] tracking-[-0.05em] [text-shadow:0_4px_60px_var(--background)]">
                Describe it.
                <span className="mt-1 block bg-gradient-to-r from-primary via-primary/70 to-primary bg-clip-text text-transparent drop-shadow-[0_0_24px_color-mix(in_oklab,var(--primary)_55%,transparent)]">
                  We build it.
                </span>
              </h1>
            </Reveal>

            <Reveal delay={0.3}>
              <p className="mx-auto mt-6 max-w-xl text-balance text-base leading-7 text-muted-foreground [text-shadow:0_1px_16px_var(--background)] sm:text-lg">
                <TextGenerateEffect words="One prompt in — a researched, verified, publishable website out. Real files, real links, real code. Nothing simulated." />
              </p>
            </Reveal>

            <Reveal delay={0.35}>
              <p className="mt-4 text-sm font-semibold text-muted-foreground [text-shadow:0_1px_14px_var(--background)]">
                Perfect for{" "}
                <FlipWords
                  words={[
                    "landing pages",
                    "portfolios",
                    "online stores",
                    "game portals",
                    "docs & blogs",
                  ]}
                  className="text-primary"
                />
              </p>
            </Reveal>

            <Reveal delay={0.4} className="mt-10 w-full max-w-2xl">
              <PromptBar
                value={prompt}
                onChange={setPrompt}
                onSubmit={start}
                sending={starting}
                placeholder="Describe the website you want…"
                defaultLayout="wide"
                className="w-full"
              />
            </Reveal>

            <Reveal delay={0.5}>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {PROMPT_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setPrompt(s.slice(2));
                      void start(s.slice(2));
                    }}
                    className="rounded-full border border-white/15 bg-card/40 px-3.5 py-1.5 text-xs text-muted-foreground backdrop-blur-xl transition-all hover:border-primary/40 hover:text-foreground"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </Reveal>

            <Reveal delay={0.6}>
              <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <MovingBorder
                  as="button"
                  duration={4200}
                  radius="999px"
                  onClick={() =>
                    authed
                      ? navigate({ to: "/dashboard" })
                      : navigate({
                          to: "/auth",
                          search: { redirect: "/dashboard", verify: undefined, email: undefined },
                        })
                  }
                  className="px-1 py-1"
                >
                  <span className="flex items-center gap-2 px-6 py-3 text-sm font-bold text-foreground">
                    {authed ? "Open the studio" : "Start building free"}
                    <ArrowRight className="h-4 w-4 text-primary" />
                  </span>
                </MovingBorder>
                <RollingText
                  text="See it work first"
                  className="cursor-pointer"
                  labelClassName="text-sm font-semibold"
                ></RollingText>
              </div>
            </Reveal>

            <Reveal delay={0.7}>
              <dl className="mt-16 grid grid-cols-2 gap-x-8 gap-y-8 sm:grid-cols-4">
                {HERO_STATS.map((s) => (
                  <div key={s.label} className="flex flex-col items-center">
                    <dd className="font-display text-3xl font-bold tracking-tight text-foreground [text-shadow:0_0_30px_var(--background)]">
                      <CountUp value={s.value} duration={1.6} />
                      <span className="text-primary">{s.suffix}</span>
                    </dd>
                    <dt className="mt-1.5 max-w-[11rem] text-[11px] leading-4 text-muted-foreground">
                      {s.label}
                    </dt>
                  </div>
                ))}
              </dl>
            </Reveal>

            <motion.div
              animate={reduce ? undefined : { y: [0, 8, 0], opacity: [0.45, 1, 0.45] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
              className="mt-16 text-primary"
              aria-hidden="true"
            >
              <svg width="22" height="14" viewBox="0 0 22 14" fill="none" className="mx-auto">
                <path
                  d="M2 2l9 9 9-9"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </motion.div>
          </motion.div>
        </section>

        {/* ══ PROVIDERS MARQUEE — infinite moving cards ══════════════════════ */}
        <section
          aria-label="Supported providers"
          className="relative overflow-hidden border-t border-border/60 py-14"
        >
          <DotGrid opacity={0.3} size={30} panSec={80} />
          <p className="mb-8 text-center text-[11px] font-bold uppercase tracking-[0.28em] text-muted-foreground">
            Bring keys from
          </p>
          <InfiniteMovingCards direction="left" speedSec={38}>
            {PROVIDERS.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-card/50 px-6 py-4 backdrop-blur-xl"
              >
                {PROVIDER_LOGOS[p.id] ? (
                  <img
                    src={PROVIDER_LOGOS[p.id]}
                    alt=""
                    className="h-5 w-5 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <Sparkles className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                )}
                <span className="whitespace-nowrap text-sm font-semibold text-foreground">
                  {p.name}
                </span>
              </div>
            ))}
          </InfiniteMovingCards>
        </section>

        {/* ══ HOW IT WORKS — tracing beam + spotlight cards ═════════════════ */}
        <section id="pipeline" aria-label="How it works" className="relative overflow-x-clip px-4 py-24 sm:px-8">
          <SectionHead
            kicker="Pipeline"
            title="Six honest stages"
            lead="No fake progress bars. Each stage marks itself done only when the server has actually finished it."
          />
          <TracingBeam className="mx-auto mt-16 max-w-4xl">
            <div className="flex flex-col gap-10">
              {PIPELINE.map((stage, i) => (
                <Reveal key={stage.title} delay={0.05 * i}>
                  <div className="grid gap-0 sm:grid-cols-[3.5rem_1fr] sm:gap-6">
                    <div className="hidden sm:block">
                      <div className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-primary/30 bg-background/80 font-display text-lg font-bold text-primary backdrop-blur-xl">
                        {String(i + 1).padStart(2, "0")}
                      </div>
                    </div>
                    <SpotlightCard className="p-7">
                      <div className="flex items-center gap-3">
                        <stage.icon className="h-5 w-5 text-primary" aria-hidden="true" />
                        <h3 className="font-display text-xl font-bold tracking-tight">
                          {stage.title}
                        </h3>
                        <span className="ml-auto hidden rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:block">
                          {stage.detail}
                        </span>
                      </div>
                      <p className="mt-4 text-sm leading-6 text-muted-foreground">{stage.text}</p>
                    </SpotlightCard>
                  </div>
                </Reveal>
              ))}
            </div>
          </TracingBeam>
        </section>

        {/* ══ LIVE DEMO — spotlight card + whiteboard ════════════════════════ */}
        <section
          id="live-demo"
          aria-label="Live studio demo"
          className="relative overflow-x-clip px-4 py-24 sm:px-8"
        >
          <SectionHead
            kicker="Studio"
            title="Watch it write real files"
            lead="This is the real studio, not a video. Every keystroke in the panel below is a real server-side action."
          />
          <Reveal className="mx-auto mt-14 max-w-5xl">
            <SpotlightCard className="p-3 sm:p-5" spotlight="rgba(56, 217, 245, 0.18)">
              <LiveWhiteboard />
            </SpotlightCard>
          </Reveal>
        </section>

        {/* ══ MODES — wobble cards ═══════════════════════════════════════════ */}
        <section
          id="modes"
          aria-label="Build modes"
          className="relative overflow-hidden border-t border-border/60 px-4 py-24 sm:px-8"
        >
          <BackgroundBeams />
          <SectionHead
            kicker="Modes"
            title="Drive it your way"
            lead="Same verified pipeline, three ways to sit in the seat."
          />
          <div className="mx-auto mt-14 grid max-w-5xl gap-5 md:grid-cols-3">
            {MODES.map((m, i) => (
              <Reveal key={m.title} delay={0.08 * i}>
                <WobbleCard className="h-full p-8">
                  <p className="inline-flex rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
                    {m.chip}
                  </p>
                  <h3 className="font-display mt-5 text-2xl font-bold tracking-tight">{m.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">{m.text}</p>
                </WobbleCard>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ══ CAPABILITIES — bento grid with 3D + spotlight ══════════════════ */}
        <section
          id="keys"
          aria-label="Capabilities"
          className="relative overflow-hidden border-t border-border/60 px-4 py-24 sm:px-8"
        >
          <Aurora night={night} />
          <SectionHead
            kicker="Capabilities"
            title="Built to be kept"
            lead="Everything the agent writes is yours — exportable, versioned, and deployable anywhere."
          />
          <div className="mx-auto mt-14 grid max-w-5xl gap-5 sm:grid-cols-2">
            {CAPABILITIES.map((c, i) => (
              <Reveal
                key={c.title}
                delay={0.06 * i}
                className={c.wide ? "sm:col-span-2" : undefined}
              >
                <Card3D className="h-full" intensity={8}>
                  <SpotlightCard className="h-full p-8">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                        <c.icon className="h-5 w-5 text-primary" aria-hidden="true" />
                      </span>
                      <h3 className="font-display text-xl font-bold tracking-tight">{c.title}</h3>
                    </div>
                    <p className="mt-4 text-sm leading-6 text-muted-foreground">{c.text}</p>
                    <p className="mt-6">
                      <span className="inline-flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-1.5 font-mono text-xs text-primary">
                        {c.badge}
                      </span>
                    </p>
                  </SpotlightCard>
                </Card3D>
              </Reveal>
            ))}
          </div>

          {/* Honesty clause */}
          <div className="mx-auto mt-16 max-w-5xl">
            <p className="mb-6 text-center text-[11px] font-bold uppercase tracking-[0.28em] text-muted-foreground">
              The honesty clause
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {PROMISES.map((p) => (
                <Reveal key={p}>
                  <div className="group relative rounded-2xl border border-white/10 bg-card/40 p-6">
                    <GlowingEffect spread={220} proximity={0.35} />
                    <p className="relative z-10 text-sm leading-6 text-foreground/90">
                      <Check className="mr-2 inline h-4 w-4 text-primary" aria-hidden="true" />
                      {p}
                    </p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ══ TESTIMONIALS — vertical infinite moving cards ══════════════════ */}
        <section
          aria-label="Testimonials"
          className="relative overflow-x-clip border-t border-border/60 px-4 py-24 sm:px-8"
        >
          <SectionHead
            kicker="Shipped"
            title="What it feels like"
            lead="Builders who stopped prototyping and started publishing."
          />
          <div className="mx-auto mt-14 grid max-w-5xl gap-5 lg:grid-cols-2">
            <Reveal>
              <InfiniteMovingCards direction="up" speedSec={34}>
                {TESTIMONIALS.map((t) => (
                  <SpotlightCard key={t.author} className="p-7">
                    <p className="text-sm leading-6 text-foreground/90">“{t.quote}”</p>
                    <div className="mt-5 flex items-center gap-3">
                      <img src={t.avatar} alt="" className="h-9 w-9 rounded-full object-cover" />
                      <div>
                        <p className="text-sm font-semibold">{t.author}</p>
                        <p className="text-xs text-muted-foreground">{t.role}</p>
                      </div>
                      <span className="ml-auto rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[10px] font-bold text-primary">
                        {t.metric}
                      </span>
                    </div>
                  </SpotlightCard>
                ))}
              </InfiniteMovingCards>
            </Reveal>
            <Reveal delay={0.1} className="hidden lg:block">
              <InfiniteMovingCards direction="down" speedSec={38}>
                {[...TESTIMONIALS].reverse().map((t) => (
                  <SpotlightCard key={t.author} className="p-7">
                    <p className="text-sm leading-6 text-foreground/90">“{t.quote}”</p>
                    <div className="mt-5 flex items-center gap-3">
                      <img src={t.avatar} alt="" className="h-9 w-9 rounded-full object-cover" />
                      <div>
                        <p className="text-sm font-semibold">{t.author}</p>
                        <p className="text-xs text-muted-foreground">{t.role}</p>
                      </div>
                      <span className="ml-auto rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[10px] font-bold text-primary">
                        {t.metric}
                      </span>
                    </div>
                  </SpotlightCard>
                ))}
              </InfiniteMovingCards>
            </Reveal>
          </div>
        </section>

        {/* ══ PRICING ═════════════════════════════════════════════════════════ */}
        <section
          id="pricing"
          aria-label="Pricing"
          className="relative overflow-hidden border-t border-border/60 bg-card/30 px-4 py-24 sm:px-8"
        >
          <DotGrid opacity={0.25} size={34} panSec={90} />
          <SectionHead
            kicker="Pricing"
            title="Free where it counts"
            lead="Connect your own key and pay raw model rates — the studio itself costs nothing."
          />
          <div className="mx-auto mt-14 grid max-w-5xl items-stretch gap-5 lg:grid-cols-3">
            {PRICING_TIERS.map((tier, i) => (
              <Reveal key={tier.name} delay={0.08 * i} className="h-full">
                {tier.featured ? (
                  <MovingBorder duration={5200} radius="1.25rem" as="div" className="h-full">
                    <div className="relative flex h-full flex-col rounded-[calc(1.25rem-1.5px)] bg-card/90 p-8">
                      <p className="absolute right-6 top-6 rounded-full bg-primary px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary-foreground">
                        Most popular
                      </p>
                      <h3 className="font-display text-xl font-bold tracking-tight">{tier.name}</h3>
                      <p className="mt-2 text-sm text-muted-foreground">{tier.description}</p>
                      <p className="font-display mt-6 text-5xl font-bold tracking-tight">
                        {tier.price}
                        <span className="ml-1.5 text-sm font-medium text-muted-foreground">
                          {tier.period}
                        </span>
                      </p>
                      <ul className="mt-7 flex flex-col gap-3 text-sm">
                        {tier.features.map((f) => (
                          <li key={f} className="flex items-start gap-2.5 text-foreground/90">
                            <Check
                              className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                              aria-hidden="true"
                            />
                            {f}
                          </li>
                        ))}
                      </ul>
                      <Link
                        to={tier.to}
                        className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition-transform hover:scale-[1.02]"
                      >
                        {tier.cta}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </MovingBorder>
                ) : (
                  <SpotlightCard className="flex h-full flex-col p-8">
                    <h3 className="font-display text-xl font-bold tracking-tight">{tier.name}</h3>
                    <p className="mt-2 text-sm text-muted-foreground">{tier.description}</p>
                    <p className="font-display mt-6 text-5xl font-bold tracking-tight">
                      {tier.price}
                      <span className="ml-1.5 text-sm font-medium text-muted-foreground">
                        {tier.period}
                      </span>
                    </p>
                    <ul className="mt-7 flex flex-col gap-3 text-sm">
                      {tier.features.map((f) => (
                        <li key={f} className="flex items-start gap-2.5 text-foreground/90">
                          <Check
                            className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          {f}
                        </li>
                      ))}
                    </ul>
                    <Link
                      to={tier.to}
                      className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                      {tier.cta}
                    </Link>
                  </SpotlightCard>
                )}
              </Reveal>
            ))}
          </div>
        </section>

        {/* ══ FAQ — bouncy accordion ══════════════════════════════════════════ */}
        <section
          aria-label="Questions"
          className="relative overflow-x-clip border-t border-border/60 px-4 py-24 sm:px-8"
        >
          <div className="mx-auto max-w-3xl">
            <SectionHead
              kicker="Questions"
              title="Asked before you asked"
              lead="The honest answers to the questions every visitor has before trusting an AI with their website."
            />
            <Reveal className="mt-12">
              <BouncyAccordion items={FAQ_ITEMS} />
            </Reveal>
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

        {/* ══ CLOSING CTA — lens + meteors + moving border ══════════════════ */}
        <section
          aria-label="Get started"
          className="relative isolate overflow-hidden border-t border-border/60 px-4 py-32 sm:px-8 sm:py-40"
        >
          <div className="absolute inset-0 -z-10">
            <GravityLens
              day={!night}
              elevation={0.58}
              distance={36}
              center={[0.5, 0.5]}
              quality="medium"
              maxScale={1.5}
            />
            <Aurora night={night} />
            <Meteors number={16} />
            <div className="absolute inset-0 bg-[linear-gradient(to_bottom,var(--background),transparent_30%,transparent_70%,var(--background))]" />
          </div>
          <div className="mx-auto max-w-2xl text-center">
            <Reveal>
              <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-background/50 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-primary backdrop-blur-xl">
                <Sparkles size={13} /> Gravitational acceleration
              </p>
              <h2 className="font-display text-balance text-[clamp(2.4rem,5.6vw,4.2rem)] font-bold leading-[1.02] tracking-[-0.04em] [text-shadow:0_2px_30px_var(--background)]">
                Your first build takes about ten minutes
              </h2>
              <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-muted-foreground [text-shadow:0_1px_14px_var(--background)]">
                Most of that is you deciding what the site should say. Start with a brief, answer
                two or three questions, then correct the result in one sentence rather than
                rewriting the prompt.
              </p>
              <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <MovingBorder
                  as="button"
                  duration={4000}
                  radius="999px"
                  onClick={() =>
                    authed
                      ? navigate({ to: "/dashboard" })
                      : navigate({
                          to: "/auth",
                          search: { redirect: "/dashboard", verify: undefined, email: undefined },
                        })
                  }
                  className="px-1 py-1"
                >
                  <span className="flex items-center gap-2 px-7 py-3 text-sm font-bold text-foreground">
                    {authed ? "Open the studio" : "Start building free"}
                    <ArrowRight className="h-4 w-4 text-primary" />
                  </span>
                </MovingBorder>
                <Link
                  to="/docs/getting-started"
                  className="text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Read the walkthrough
                </Link>
              </div>
              <p className="mt-6 text-xs text-muted-foreground/80">
                No card required · Connect a provider key and the builder is free
              </p>
            </Reveal>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Footer
// ─────────────────────────────────────────────────────────────────────────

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
            <WarpWordmark size={34} />
            <p className="mt-4 max-w-xs text-sm leading-6 text-muted-foreground">
              The free vibe-coding studio. Describe it, and a real, verified website comes out the
              other end.
            </p>
          </div>
          {FOOTER.map((col) => (
            <nav key={col.heading} aria-label={col.heading}>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                {col.heading}
              </p>
              <ul className="mt-4 flex flex-col gap-2.5">
                {col.links.map((l) => (
                  <li key={l.to + l.label}>
                    <Link
                      to={l.to}
                      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-border/60 pt-8 text-xs text-muted-foreground sm:flex-row">
          <p>© {new Date().getFullYear()} Black Whole AI. All rights reserved.</p>
          <p className="font-mono">blackwhole.online</p>
        </div>
      </div>
    </footer>
  );
}
