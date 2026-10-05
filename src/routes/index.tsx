import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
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
import SingularityHorizon from "@/components/cosmic/SingularityHorizon";
import { ShootingStars } from "@/components/cosmic/shooting-stars";
import { CountUp } from "@/components/dashboard/count-up";
import { WarpWordmark } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { createProject } from "@/lib/projects.functions";
import { savePendingPrompt } from "@/lib/pending-prompt";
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
  // `?mood=night` / `?mood=day` pins the homepage mood for a single visit. It exists
  // so the UTC night mode is previewable and reviewable at any hour, and it is read
  // during SSR (search params are available server-side), so the pinned mood is what
  // gets server-rendered — no hydration fight.
  validateSearch: (search: Record<string, unknown>): { mood?: HomePhase } => ({
    mood: search.mood === "day" || search.mood === "night" ? search.mood : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Black Hole — Describe it. Get a real website." },
      {
        name: "description",
        content:
          "Black Hole is an AI website builder that researches your brief, plans the pages, writes the files, verifies its own work and publishes a real website. Build free with your own provider key, or go Pro for hosted Power, Max and Ultra modes.",
      },
      { property: "og:title", content: "Black Hole — Describe it. Get a real website." },
      {
        property: "og:description",
        content:
          "An AI builder that plans, writes, verifies and publishes a real website from a plain-English brief. Nothing in the activity panel is simulated.",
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

/** Four briefs that show what a useful prompt actually looks like. */
const SUGGESTIONS = [
  "A one-page site for a ceramics studio in Pune — work, weekend classes, email to book",
  "Landing page for a family roofing firm: quotes, three customer reviews, areas covered",
  "Portfolio for a documentary photographer, full-bleed images and a contact form",
  "Menu and booking page for a neighbourhood café, with opening hours and a map",
];

const NAV = [
  { href: "#pipeline", label: "How it works" },
  { href: "#modes", label: "Modes" },
  { href: "#keys", label: "Bring your key" },
  { to: "/docs", label: "Docs" },
  { to: "/showcase", label: "Showcase" },
  { to: "/pricing", label: "Pricing" },
] as const;

/** The real pipeline, in the order the agent actually runs it. */
const PIPELINE = [
  {
    icon: Search,
    title: "Analyse",
    text: "The agent reads your brief and pulls out the real goal, the audience, the tone and the pages it needs — then decides whether anything essential is missing.",
  },
  {
    icon: ScrollText,
    title: "Clarify",
    text: "If an answer genuinely changes what gets built — a booking flow versus a brochure page — you get two or three short questions, with an Auto-answer button if you would rather it just started.",
  },
  {
    icon: Globe,
    title: "Research",
    text: "Paste any URL and the agent opens the page, screenshots it and reads it before writing a line. That is how you say “something like this” without describing a design.",
  },
  {
    icon: Radar,
    title: "Plan",
    text: "Pages, sections and data are recorded before execution. Plan mode hands you the outline to approve first; Build mode keeps it internal and gets moving.",
  },
  {
    icon: Zap,
    title: "Write",
    text: "Files are generated one at a time and each is persisted as a real record before the step is marked done. The checklist shows real paths, not predicted ones.",
  },
  {
    icon: ShieldCheck,
    title: "Review",
    text: "Every external asset URL is actually fetched and every relative link resolved against the real file set. Broken ones are repaired before the preview opens.",
  },
];

const CAPABILITIES = [
  {
    icon: Rocket,
    title: "Publish in one click",
    text: "A live URL the moment a build passes its checks, republishable as often as you like. Visitors always see the last version you published, never work in progress.",
  },
  {
    icon: Github,
    title: "Take the code with you",
    text: "Push the project to GitHub and keep it in sync. It is an ordinary repository with full history — open it in any editor, deploy it anywhere.",
  },
  {
    icon: History,
    title: "Undo anything",
    text: "Checkpoints are taken as the agent works, so a bad edit is one restore away. Every file it writes is yours to read and export.",
  },
  {
    icon: KeyRound,
    title: "Keys stay encrypted",
    text: "Provider keys are sealed with AES-256-GCM before storage and decrypted only inside the server, only for the length of a build. The UI shows four characters, never the key.",
  },
];

/** Re-reads the UTC clock so an open tab flips mood on the hour, live. */
function useUtcClock(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Scroll-triggered entrance. The text is still in the SSR HTML either way. */
function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-70px" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Word-by-word hero entrance with a blur-out, matching the app's motion voice. */
function WordStagger({ text, className = "" }: { text: string; className?: string }) {
  const words = text.split(" ");
  return (
    <span className={className} aria-label={text}>
      {words.map((word, i) => (
        <motion.span
          key={`${word}-${i}`}
          aria-hidden="true"
          initial={{ opacity: 0, y: 18, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.55, delay: 0.08 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block"
        >
          {word}
          {i < words.length - 1 ? "\u00A0" : ""}
        </motion.span>
      ))}
    </span>
  );
}

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { mood } = Route.useSearch();

  // Signed-in users go to the studio. The redirect happens after mount so the
  // landing is always server-rendered.
  useEffect(() => {
    if (user) navigate({ to: "/dashboard", replace: true });
  }, [navigate, user]);

  // Show the actual page while the session restores instead of a blocking splash.
  return <PublicLanding authed={Boolean(user)} mood={mood} />;
}

function PublicLanding({ authed, mood }: { authed: boolean; mood?: HomePhase }) {
  const navigate = useNavigate();
  const makeProject = useServerFn(createProject);
  const [prompt, setPrompt] = useState("");
  const [starting, setStarting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // ── Day / night ─────────────────────────────────────────────
  // Server render and first client paint both call the same pure UTC function, so
  // they agree and hydration is clean. The stored manual choice is applied in an
  // effect only, because touching localStorage during render would not.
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
    // A pinned ?mood= beats the stored choice, which beats the UTC clock.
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

  async function start() {
    const text = prompt.trim();
    if (!text || starting) return;

    if (!authed) {
      savePendingPrompt(text);
      navigate({ to: "/auth", search: { redirect: "/dashboard" } });
      return;
    }

    setStarting(true);
    try {
      const project = (await makeProject({ data: { prompt: text } })) as { id: string };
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

  return (
    <div
      data-phase={phase}
      className={`workspace-root min-h-screen bg-background text-foreground ${night ? "home-night" : "home-day"}`}
    >
      {/* Night sky rolls behind the *whole* page, not just the hero. */}
      {night && <ShootingStars className="z-0 opacity-95" />}

      {/* The horizon band that rolls down the page when the mood flips. */}
      {sweep && (
        <div
          key={sweep.key}
          aria-hidden="true"
          className={`home-sweep home-sweep--${sweep.phase}`}
          onAnimationEnd={() => setSweep(null)}
        />
      )}

      <div className="relative z-10">
        <a
          href="#brief"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
        >
          Skip to the prompt
        </a>

        {/* ── NAV ─────────────────────────────────────────────── */}
        <header className="fixed inset-x-0 top-0 z-50 border-b border-border/60 bg-background/70 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-8">
            <Link to="/" aria-label="Black Hole home">
              <WarpWordmark size={30} />
            </Link>

            <nav aria-label="Main" className="ml-auto hidden items-center gap-1 lg:flex">
              {NAV.map((item) =>
                "to" in item ? (
                  <Link
                    key={item.label}
                    to={item.to}
                    className="rounded-full px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <a
                    key={item.label}
                    href={item.href}
                    className="rounded-full px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {item.label}
                  </a>
                ),
              )}
            </nav>

            <div className="ml-auto flex items-center gap-2 lg:ml-0">
              {/* Day/night: follows the UTC clock unless the visitor pins it. */}
              <button
                type="button"
                onClick={cycleChoice}
                title={
                  choice === "auto"
                    ? `Following the UTC clock — flips at ${nextFlipLabel(clock)}. Click to pin.`
                    : "Pinned by you — click to return to the clock."
                }
                aria-label={`Homepage mood: ${night ? "night" : "day"}. ${choice === "auto" ? "Following the UTC clock." : "Pinned manually."} Activate to change.`}
                className="hidden items-center gap-2 rounded-full border border-border/70 bg-background/50 px-3 py-1.5 text-xs font-semibold text-muted-foreground backdrop-blur transition-colors hover:border-primary/45 hover:text-foreground sm:flex"
              >
                {night ? (
                  <Moon className="home-float h-3.5 w-3.5 text-primary" />
                ) : (
                  <Sun className="home-float h-3.5 w-3.5 text-primary" />
                )}
                {night ? "Night" : "Day"}
                <span className="font-normal text-muted-foreground/70">
                  {choice === "auto" ? `· flips ${nextFlipLabel(clock)}` : "· pinned"}
                </span>
              </button>

              {authed ? (
                <>
                  <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                    <Link to="/dashboard">Open studio</Link>
                  </Button>
                  <UserMenu showCredits={false} />
                </>
              ) : (
                <>
                  <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                    <Link to="/auth" search={{ redirect: "/dashboard" }}>
                      Log in
                    </Link>
                  </Button>
                  <Button asChild size="sm">
                    <Link to="/auth" search={{ redirect: "/dashboard" }}>
                      Start free
                    </Link>
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
              >
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </Button>
            </div>
          </div>

          {menuOpen && (
            <nav
              aria-label="Mobile"
              className="border-t border-border/60 bg-background/95 px-4 py-3 backdrop-blur-xl lg:hidden"
            >
              <ul className="grid gap-1">
                {NAV.map((item) => (
                  <li key={item.label}>
                    {"to" in item ? (
                      <Link
                        to={item.to}
                        onClick={() => setMenuOpen(false)}
                        className="block rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        {item.label}
                      </Link>
                    ) : (
                      <a
                        href={item.href}
                        onClick={() => setMenuOpen(false)}
                        className="block rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        {item.label}
                      </a>
                    )}
                  </li>
                ))}
                <li className="mt-1 border-t border-border/60 pt-2">
                  <button
                    type="button"
                    onClick={cycleChoice}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-primary"
                  >
                    {night ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                    Switch to {night ? "day" : "night"} mood
                  </button>
                </li>
                {!authed && (
                  <li>
                    <Link
                      to="/auth"
                      search={{ redirect: "/dashboard" }}
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-primary"
                    >
                      Log in
                    </Link>
                  </li>
                )}
              </ul>
            </nav>
          )}
        </header>

        <main id="main-content">
          {/* ── HERO ──────────────────────────────────────────── */}
          <section className="relative isolate flex min-h-[100svh] items-center overflow-hidden pt-16">
            {night ? (
              <div className="absolute inset-0 -z-10">
                <SingularityHorizon height="100%" particles={6500} hud={false} />
              </div>
            ) : (
              <div className="home-sky-day absolute inset-0 -z-10" />
            )}
            <div
              className={`pointer-events-none absolute inset-0 -z-10 ${
                night
                  ? "bg-[radial-gradient(ellipse_at_center,transparent_10%,color-mix(in_oklab,var(--background)_45%,transparent)_58%,var(--background)_100%)]"
                  : "bg-[linear-gradient(to_bottom,transparent_55%,var(--background)_100%)]"
              }`}
            />

            <div className="mx-auto w-full max-w-4xl px-4 py-16 sm:px-8 sm:py-24">
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="mx-auto flex w-fit items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-primary"
              >
                <Sparkles className="h-3.5 w-3.5" /> Real files. Real checks. No theatre.
              </motion.p>

              <h1 className="mt-7 text-center font-display text-[clamp(2.4rem,6.4vw,4.4rem)] font-bold leading-[1.04] tracking-[-0.04em] text-balance">
                <WordStagger text="Describe it." />
                <br />
                <span className="home-shimmer-text bg-gradient-to-r from-primary via-accent to-primary bg-clip-text text-transparent">
                  <WordStagger text="Get a real website." />
                </span>
              </h1>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.3 }}
                className="mx-auto mt-6 max-w-2xl text-center text-base leading-7 text-muted-foreground sm:text-lg"
              >
                Black Hole reads your brief, opens the links you paste, plans the pages, writes the
                files and verifies its own work — then hands you a live preview you can keep editing
                and publish in one click.
              </motion.p>

              {/* ── THE PROMPT ── */}
              <motion.form
                id="brief"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.4 }}
                onSubmit={(event) => {
                  event.preventDefault();
                  void start();
                }}
                className="studio-glass mx-auto mt-10 w-full max-w-3xl scroll-mt-24 rounded-md p-2 transition-shadow focus-within:shadow-[0_0_0_1px_color-mix(in_oklab,var(--primary)_45%,transparent),0_18px_60px_-18px_color-mix(in_oklab,var(--primary)_35%,transparent)]"
              >
                <label htmlFor="home-prompt" className="sr-only">
                  Describe the website you want
                </label>
                <textarea
                  id="home-prompt"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void start();
                  }}
                  rows={4}
                  placeholder="A one-page site for a ceramics studio in Pune — show the work, explain the weekend classes, let people email to book a place…"
                  className="min-h-32 w-full resize-none bg-transparent px-4 pt-4 text-base leading-7 text-foreground outline-none placeholder:text-muted-foreground/70 sm:text-lg"
                />
                <div className="flex flex-wrap items-center gap-2 border-t border-border/70 p-2">
                  <span className="px-2 text-xs text-muted-foreground">
                    {authed
                      ? "Starts a build in your studio"
                      : "Saves your brief — sign in to run it"}
                  </span>
                  <span className="hidden text-xs text-muted-foreground/70 sm:inline">⌘</span>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!prompt.trim() || starting}
                    className="ml-auto"
                  >
                    {starting ? "Starting…" : authed ? "Build it" : "Build it free"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </motion.form>

              <motion.ul
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.55 }}
                className="mx-auto mt-5 flex max-w-3xl flex-wrap justify-center gap-2"
              >
                {SUGGESTIONS.map((text) => (
                  <li key={text}>
                    <button
                      type="button"
                      onClick={() => {
                        setPrompt(text);
                        document.getElementById("home-prompt")?.focus();
                      }}
                      className="max-w-full truncate rounded-full border border-border/70 bg-background/50 px-3.5 py-1.5 text-xs text-muted-foreground backdrop-blur transition-all hover:-translate-y-0.5 hover:border-primary/45 hover:text-foreground"
                    >
                      {text}
                    </button>
                  </li>
                ))}
              </motion.ul>

              <p className="mt-8 text-center text-xs text-muted-foreground/80">
                Free with your own provider key · No card to start ·{" "}
                <Link to="/docs/credits" className="underline hover:text-foreground">
                  what a credit costs
                </Link>
              </p>
            </div>
          </section>

          {/* ── STATS: every number derived from real code ─────── */}
          <section className="border-t border-border/60 px-4 py-14 sm:px-8">
            <Reveal>
              <dl className="mx-auto grid max-w-4xl grid-cols-1 gap-8 text-center sm:grid-cols-3">
                {[
                  { value: PIPELINE.length, label: "stages in every build", suffix: "" },
                  { value: WARP_MODELS.length, label: "hosted build modes", suffix: "" },
                  { value: PROVIDERS.length, label: "providers you can plug in", suffix: "" },
                ].map((stat) => (
                  <div key={stat.label}>
                    <dd className="font-display text-5xl font-bold tracking-tight text-primary">
                      <CountUp value={stat.value} duration={1.4} />
                      {stat.suffix}
                    </dd>
                    <dt className="mt-2 text-sm text-muted-foreground">{stat.label}</dt>
                  </div>
                ))}
              </dl>
            </Reveal>

            {/* Provider marquee — reuses the orphaned animate-marquee-x utility. */}
            <Reveal
              delay={0.1}
              className="mt-12 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]"
            >
              <div className="animate-marquee-x flex w-max items-center gap-10 px-5">
                {[...PROVIDERS, ...PROVIDERS].map((provider, i) => (
                  <span
                    key={`${provider.id}-${i}`}
                    className="whitespace-nowrap text-sm font-semibold uppercase tracking-[0.14em] text-muted-foreground/60"
                  >
                    {provider.name}
                  </span>
                ))}
              </div>
            </Reveal>
          </section>

          {/* ── PIPELINE ──────────────────────────────────────── */}
          <section
            id="pipeline"
            className="scroll-mt-20 border-t border-border/60 px-4 py-24 sm:px-8"
          >
            <div className="mx-auto max-w-6xl">
              <Reveal>
                <SectionHead
                  kicker="The build pipeline"
                  title="Six stages, and you can watch every one"
                  lead="A build is not one call to a language model. Each request moves through a fixed sequence, and the activity panel beside the chat shows it happening. Nothing in that panel is decorative — a line appears because the server emitted a real event for it."
                />
              </Reveal>
              <ol className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {PIPELINE.map((stage, i) => (
                  <Reveal key={stage.title} delay={(i % 3) * 0.08}>
                    <li className="studio-panel group relative h-full rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40">
                      <span className="absolute right-5 top-5 font-mono text-xs text-muted-foreground/50">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary transition-all duration-300 group-hover:scale-110 group-hover:shadow-[0_0_24px_color-mix(in_oklab,var(--primary)_35%,transparent)]">
                        <stage.icon className="h-4.5 w-4.5" />
                      </span>
                      <h3 className="mt-5 font-display text-lg font-semibold">{stage.title}</h3>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">{stage.text}</p>
                    </li>
                  </Reveal>
                ))}
              </ol>
            </div>
          </section>

          {/* ── MODES: rendered from the real catalogue ────────── */}
          <section
            id="modes"
            className="scroll-mt-20 border-t border-border/60 bg-card/30 px-4 py-24 sm:px-8"
          >
            <div className="mx-auto max-w-5xl">
              <Reveal>
                <SectionHead
                  kicker="Build modes"
                  title="Three hosted modes, one honest gate"
                  lead="Hosted modes run on models Black Hole pays for, so they are gated by plan — and the gate is checked on the server, never in the browser. Connect your own key and you skip all of it: the same builder, the same pipeline, your provider's rates."
                />
              </Reveal>

              <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Reveal delay={0.24} className="lg:order-last">
                  <div className="studio-panel h-full rounded-2xl p-6 sm:col-span-2 lg:col-span-1">
                    <h3 className="font-display text-base font-semibold text-primary">
                      Bring your own key
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      OpenAI, Anthropic, Google AI Studio, Mistral, OpenRouter, DeepSeek, Together,
                      or any OpenAI-compatible endpoint you run.
                    </p>
                    <p className="mt-4 text-sm leading-6 text-muted-foreground">
                      Saving a key makes a real call to the provider and returns the model list your
                      account is actually entitled to — not a hardcoded catalogue.
                    </p>
                    <Link
                      to="/docs/api-keys"
                      className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                    >
                      Connect a key <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </Reveal>

                {WARP_MODELS.map((mode, i) => (
                  <Reveal key={mode.id} delay={i * 0.08}>
                    <div className="studio-panel flex h-full flex-col rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-base font-semibold">{mode.label}</h3>
                        <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                          {mode.premium ? "Premium" : "Pro"}
                        </span>
                      </div>
                      <p className="mt-2.5 flex-1 text-sm leading-6 text-muted-foreground">
                        {mode.hint}
                      </p>
                      <dl className="mt-5 space-y-2 border-t border-border/60 pt-4 text-xs">
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">Gateway model</dt>
                          <dd className="truncate font-mono text-foreground/85">{mode.gateway}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">Model passes</dt>
                          <dd className="font-mono text-foreground/85">
                            {mode.refine ? "2 (refines)" : "1"}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">Metered</dt>
                          <dd className="font-mono text-foreground/85">
                            {mode.premium ? "1 Ultra run" : "credits"}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </Reveal>
                ))}
              </div>

              <Reveal delay={0.1}>
                <p className="mt-8 text-center text-sm text-muted-foreground">
                  Current prices and what each action costs are on the{" "}
                  <Link to="/pricing" className="font-semibold text-primary hover:underline">
                    pricing page
                  </Link>{" "}
                  and in{" "}
                  <Link to="/docs/credits" className="font-semibold text-primary hover:underline">
                    credits and plans
                  </Link>
                  .
                </p>
              </Reveal>
            </div>
          </section>

          {/* ── CAPABILITIES ──────────────────────────────────── */}
          <section id="keys" className="scroll-mt-20 border-t border-border/60 px-4 py-24 sm:px-8">
            <div className="mx-auto max-w-6xl">
              <Reveal>
                <SectionHead
                  kicker="After the build"
                  title="It is your site, not ours"
                  lead="Everything the agent writes is a real file you can read, export and host anywhere. Publishing is a click; leaving is a git push."
                />
              </Reveal>
              <div className="mt-14 grid gap-5 sm:grid-cols-2">
                {CAPABILITIES.map((item, i) => (
                  <Reveal key={item.title} delay={(i % 2) * 0.08}>
                    <div className="studio-panel group flex h-full gap-4 rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary transition-all duration-300 group-hover:scale-110 group-hover:shadow-[0_0_24px_color-mix(in_oklab,var(--primary)_35%,transparent)]">
                        <item.icon className="h-4.5 w-4.5" />
                      </span>
                      <div>
                        <h3 className="font-display text-base font-semibold">{item.title}</h3>
                        <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                          {item.text}
                        </p>
                      </div>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>

          {/* ── HONESTY ───────────────────────────────────────── */}
          <section className="border-t border-border/60 bg-card/30 px-4 py-20 sm:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <Reveal>
                <h2 className="font-display text-2xl font-semibold sm:text-3xl">
                  What Black Hole will not do
                </h2>
                <ul className="mx-auto mt-8 max-w-xl space-y-3 text-left">
                  {[
                    "It will not invent progress. A step is shown as done when the server finished it.",
                    "It will not fake an error. If a build fails you get the real message from the model or provider.",
                    "It will not pretend it read a page it could not reach.",
                    "It will not copy a reference site wholesale — it reads it for structure, tone and facts, then writes original content.",
                  ].map((line, i) => (
                    <Reveal key={line} delay={i * 0.06}>
                      <li className="flex gap-3 text-sm leading-6 text-muted-foreground">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        {line}
                      </li>
                    </Reveal>
                  ))}
                </ul>
                <p className="mt-8 text-sm text-muted-foreground">
                  It also writes convincingly about your business — which is exactly why you should
                  check it. Anything factual you did not supply (hours, prices, phone numbers) is a
                  placeholder and must be replaced before you publish.
                </p>
              </Reveal>
            </div>
          </section>

          {/* ── CLOSING CTA ───────────────────────────────────── */}
          <section className="relative isolate overflow-hidden border-t border-border/60 px-4 py-28 sm:px-8">
            <div className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-primary/12 blur-[150px]" />
            <div className="mx-auto max-w-2xl text-center">
              <Reveal>
                <h2 className="font-display text-[clamp(2rem,4.6vw,3.2rem)] font-bold leading-[1.08] tracking-[-0.04em] text-balance">
                  Your first build takes about ten minutes
                </h2>
                <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-muted-foreground">
                  Most of that is you deciding what the site should say. Start with a brief, answer
                  two or three questions, then correct the result in one sentence rather than
                  rewriting the prompt.
                </p>
                <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Button asChild size="lg" className="w-full sm:w-auto">
                    <Link
                      {...(authed
                        ? { to: "/dashboard" as const }
                        : { to: "/auth" as const, search: { redirect: "/dashboard" } })}
                    >
                      {authed ? "Open the studio" : "Start building free"}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg" className="w-full sm:w-auto">
                    <Link to="/docs/getting-started">Read the walkthrough</Link>
                  </Button>
                </div>
                <p className="mt-6 text-xs text-muted-foreground/70">
                  No card required · Connect a provider key and the builder is free
                </p>
              </Reveal>
            </div>
          </section>
        </main>

        <SiteFooter />
      </div>
    </div>
  );
}

function SectionHead({ kicker, title, lead }: { kicker: string; title: string; lead: string }) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">{kicker}</p>
      <h2 className="mt-4 font-display text-[clamp(1.9rem,4vw,2.9rem)] font-bold leading-[1.1] tracking-[-0.035em] text-balance">
        {title}
      </h2>
      <p className="mt-5 text-base leading-7 text-muted-foreground">{lead}</p>
    </div>
  );
}

/** Real destinations only — the previous footer was nine `href="#"` dead links. */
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
    <footer className="border-t border-border/60 bg-background px-4 py-16 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div>
            <WarpWordmark size={28} />
            <p className="mt-4 max-w-xs text-sm leading-6 text-muted-foreground">
              Describe an idea in plain English and get a real, published website — planned, written
              and verified by an agent that shows its work.
            </p>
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
                      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-14 flex flex-col items-center justify-between gap-4 border-t border-border/60 pt-7 sm:flex-row">
          <p className="text-xs text-muted-foreground/70">
            © {new Date().getFullYear()} Black Hole. All rights reserved.
          </p>
          <ul className="flex gap-5">
            <li>
              <Link to="/privacy" className="text-xs text-muted-foreground hover:text-foreground">
                Privacy
              </Link>
            </li>
            <li>
              <Link to="/terms" className="text-xs text-muted-foreground hover:text-foreground">
                Terms
              </Link>
            </li>
            <li>
              <Link
                to="/adsense-policy"
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Ads policy
              </Link>
            </li>
            <li>
              <a
                href="mailto:support@blackwhole.online"
                className="text-xs text-muted-foreground hover:text-foreground"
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
