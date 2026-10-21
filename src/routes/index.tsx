import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, ArrowDown, Check, Github, Globe, History, KeyRound, Menu, Plus, Radar, Rocket, ScrollText, Search, ShieldCheck, X, Zap } from "lucide-react";
import { toast } from "sonner";
import openaiLogo from "@lobehub/icons-static-svg/icons/openai.svg";
import anthropicLogo from "@lobehub/icons-static-svg/icons/anthropic.svg";
import geminiLogo from "@lobehub/icons-static-svg/icons/gemini-color.svg";
import mistralLogo from "@lobehub/icons-static-svg/icons/mistral-color.svg";
import openrouterLogo from "@lobehub/icons-static-svg/icons/openrouter-color.svg";
import deepseekLogo from "@lobehub/icons-static-svg/icons/deepseek-color.svg";
import togetherLogo from "@lobehub/icons-static-svg/icons/together-color.svg";
import bedrockLogo from "@lobehub/icons-static-svg/icons/bedrock-color.svg";
import { PromptBar } from "@/components/ui/PromptBar";
import { Button } from "@/components/ui/button";
import editorialImage from "@/assets/home-editorial.jpg";
import { WarpWordmark } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { useAuth } from "@/hooks/use-auth";
import { createProject } from "@/lib/projects.functions";
import { savePendingPrompt } from "@/lib/pending-prompt";
import { WEBSITE_TEMPLATES } from "@/lib/website-templates/catalog";
import { PROVIDERS } from "@/lib/providers.catalog";
import type { HomePhase } from "@/lib/home-phase";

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
      { property: "og:url", content: `${SITE}/` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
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
    text: "Prefer your own provider account? Connect a key in Settings and flip one switch — builds then run on your key at raw provider rates and use no credits. Off by default; entirely your choice.",
    chip: "Optional, opt-in",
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
    name: "Free",
    price: "$0",
    period: "forever",
    description: "Start building on Black Whole's own capacity — no API key, no card.",
    featured: false,
    cta: "Start free",
    to: "/auth",
    features: [
      "25 build credits every month",
      "Full code export to GitHub & ZIP",
      "Real-time pipeline & activity stream",
      "All 6 verification stages included",
      "Optionally build on your own provider key",
    ],
  },
  {
    name: "Pro",
    price: "$9",
    period: "per month",
    description: "For shipping real projects: a deep monthly credit allotment and every pro feature.",
    featured: true,
    cta: "Upgrade to Pro",
    to: "/pricing",
    features: [
      "300 build credits every month",
      "Black Whole Agent + Superagent",
      "Custom domain hosting with auto-SSL",
      "Instant 1-click publishing",
      "Analytics dashboard",
      "Checkpoint restore history",
    ],
  },
  {
    name: "Premium",
    price: "$14",
    period: "per month",
    description: "The most building capacity Black Whole offers, for the hardest work.",
    featured: false,
    cta: "Get Premium",
    to: "/pricing",
    features: [
      "1,000 build credits every month",
      "Deep builds for complex, multi-page work",
      "Top up credits any time — they never expire",
      "Highest build quality on Black Whole",
      "Priority support",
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
    a: "You can start building free — every account gets 25 build credits a month on Black Whole's own capacity, no API key and no card needed. A question or small edit costs 1 credit, a new build 2, a deep build 4, and failed runs are refunded automatically. Paid plans include far more credits each month, and top-ups never expire.",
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

function SectionHead({ kicker, title, lead }: { kicker: string; title: string; lead: string }) {
  return <div className="max-w-2xl"><p className="text-xs text-muted-foreground">{kicker}</p><h2 className="mt-5 text-4xl leading-tight sm:text-5xl">{title}</h2><p className="mt-5 text-base leading-7 text-muted-foreground">{lead}</p></div>;
}

// ─────────────────────────────────────────────────────────────────────────
// Reveal — scroll-triggered entrance using the animation-templates library.
// The at-scroll-* classes are one-shot (both fill); this wrapper plays them
// the first time the element enters the viewport. Reduced-motion users and
// no-IO environments get the plain, always-visible content instead.
// ─────────────────────────────────────────────────────────────────────────

function Reveal({
  children,
  className = "",
  anim = "at-scroll-fade-up",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  anim?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setReduced(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            io.disconnect();
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -6% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (reduced) return <div className={className}>{children}</div>;

  return (
    <div
      ref={ref}
      className={visible ? `${anim} ${className}` : `opacity-0 ${className}`}
      style={visible && delay ? { animationDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}

// Hover micro-interactions, wired to the animation-templates keyframes
// (bw-*) so hovers replay the same motion language as the entrances.
const HOVER_FX = `
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .bw-h-lift:hover { animation: bw-hover-lift 0.35s cubic-bezier(0.16, 1, 0.3, 1) both; }
  .bw-h-grow:hover { animation: bw-hover-grow 0.35s cubic-bezier(0.16, 1, 0.3, 1) both; }
  .bw-h-glow:hover { animation: bw-hover-glow 0.35s cubic-bezier(0.16, 1, 0.3, 1) both; }
}
@media (prefers-reduced-motion: reduce) {
  .home-marquee, .home-marquee--rev { animation: none !important; }
}
`;

// ─────────────────────────────────────────────────────────────────────────
// Boot gate — the app shows a full-viewport LoadingScreen for ~1.5s+ on every
// load. Hero entrance animations must wait until it lifts (it dispatches
// `bw:boot-done`), otherwise they play behind it and no visitor ever sees
// them. Reduced-motion users get the content immediately, without animation.
// ─────────────────────────────────────────────────────────────────────────

function useHeroReady() {
  const [state, setState] = useState({ ready: false, reduced: false });
  useEffect(() => {
    if (typeof window === "undefined") return;
    let reduced = false;
    try {
      reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      /* ignore */
    }
    if (reduced) {
      setState({ ready: true, reduced: true });
      return;
    }
    const onBoot = () => setState({ ready: true, reduced: false });
    window.addEventListener("bw:boot-done", onBoot, { once: true });
    // Fallback in case the event fired before we listened (or no loader).
    const fallback = window.setTimeout(onBoot, 6000);
    return () => {
      window.removeEventListener("bw:boot-done", onBoot);
      window.clearTimeout(fallback);
    };
  }, []);
  return state;
}

function BootIn({
  ready,
  reduced,
  children,
  className = "",
  anim = "at-fade-up",
  delay = 0,
}: {
  ready: boolean;
  reduced: boolean;
  children: ReactNode;
  className?: string;
  anim?: string;
  delay?: number;
}) {
  if (reduced || ready) {
    return (
      <div
        className={ready && !reduced ? `${anim} ${className}` : className}
        style={ready && !reduced && delay ? { animationDelay: `${delay}ms` } : undefined}
      >
        {children}
      </div>
    );
  }
  return <div className={`opacity-0 ${className}`}>{children}</div>;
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
  const [prompt, setPrompt] = useState("");
  const [starting, setStarting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const heroBoot = useHeroReady();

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

  return (
    <div className="editorial-home min-h-screen bg-background text-foreground selection:bg-secondary">
      <style>{HOVER_FX}</style>
      <BootIn ready={heroBoot.ready} reduced={heroBoot.reduced} anim="at-fade-down">
      <header className="editorial-nav border-b border-border">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-10">
          <Link to="/" aria-label="Black Whole home" className="flex items-center gap-2.5 text-sm font-medium">
            <WarpWordmark size={30} /><span>Black Whole</span>
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-7 lg:flex">
            {NAV.map((item) => "to" in item ? <Link key={item.label} to={item.to} className="text-sm text-muted-foreground hover:text-foreground">{item.label}</Link> : <a key={item.label} href={item.href} className="text-sm text-muted-foreground hover:text-foreground">{item.label}</a>)}
          </nav>
          <div className="flex items-center gap-2">
            {authed ? <UserMenu /> : <Button onClick={() => navigate({ to: "/auth", search: { redirect: "/dashboard", verify: undefined, email: undefined } })}>Open Studio <ArrowUpRight /></Button>}
            <Button variant="ghost" size="icon" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)} className="lg:hidden">{menuOpen ? <X /> : <Menu />}</Button>
          </div>
        </div>
        {menuOpen && <nav aria-label="Mobile navigation" className="at-fade-down grid gap-4 border-t border-border bg-background px-5 py-5 lg:hidden">{NAV.map((item) => "to" in item ? <Link key={item.label} to={item.to} onClick={() => setMenuOpen(false)} className="text-sm">{item.label}</Link> : <a key={item.label} href={item.href} onClick={() => setMenuOpen(false)} className="text-sm">{item.label}</a>)}</nav>}
      </header>
      </BootIn>
      <main id="main-content">
        <section id="brief" aria-label="Describe your website" className="editorial-hero relative isolate overflow-hidden">
          <img src={editorialImage} alt="Polished graphite ring sculpture in a sunlit studio" width={1920} height={1024} fetchPriority="high" className="editorial-hero-image absolute inset-0 -z-10 h-full w-full object-cover" />
          <div className="editorial-hero-wash absolute inset-0 -z-10" aria-hidden="true" />
          <div className="mx-auto max-w-7xl px-5 pb-14 pt-14 sm:px-10 sm:pb-20 sm:pt-20">
            <div className="max-w-[650px]">
              <BootIn ready={heroBoot.ready} reduced={heroBoot.reduced} anim="at-fade-down" delay={90}><p className="mb-6 text-xs font-medium uppercase text-muted-foreground">A little idea. A whole new possibility.</p></BootIn>
              <BootIn ready={heroBoot.ready} reduced={heroBoot.reduced} anim="at-text-tracking-in"><h1 className="editorial-title">Black Whole<span className="mt-1 block italic">Make it yours.</span></h1></BootIn>
              <BootIn ready={heroBoot.ready} reduced={heroBoot.reduced} anim="at-fade-up" delay={220}><p className="mt-6 max-w-md text-base leading-7 text-muted-foreground">Describe the website you have in mind. Build it, refine it, and put something of your own into the world.</p></BootIn>
              <BootIn ready={heroBoot.ready} reduced={heroBoot.reduced} anim="at-fade-up" delay={360}><div className="mt-8"><PromptBar value={prompt} onChange={setPrompt} onSubmit={start} sending={starting} placeholder="What would you like to create?" defaultLayout="wide" className="editorial-composer" /></div></BootIn>
              <BootIn ready={heroBoot.ready} reduced={heroBoot.reduced} anim="at-fade-up" delay={500}><div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground"><span>Start with an idea:</span>{["A café", "A portfolio", "An online store"].map((label, i) => <Button key={label} variant="link" size="sm" className="h-7 px-0 text-xs" onClick={() => { setPrompt(["Create a neighborhood café website with a menu and opening hours", "Create a photographer portfolio with projects and a contact form", "Create an online store with product pages and a shopping cart"][i] ?? ""); }}>{label}<ArrowUpRight className="size-3" /></Button>)}</div></BootIn>
            </div>
          </div>
          <BootIn ready={heroBoot.ready} reduced={heroBoot.reduced} anim="at-fade-in" delay={700} className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-5 pb-6 text-xs text-muted-foreground sm:px-10"><span>Your ideas. Your code. Your website.</span><a href="#pipeline" className="flex items-center gap-2">A closer look <ArrowDown className="size-3" /></a></BootIn>
        </section>

        <section aria-label="Supported providers" className="border-y border-border bg-secondary/40">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-9 sm:px-10 lg:flex-row lg:items-center">
            <Reveal className="shrink-0">
              <p className="text-xs text-muted-foreground">The models you know.<br />The freedom to choose.</p>
            </Reveal>
            <div className="min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
              <div className="home-marquee flex w-max items-center gap-x-7 px-2">
                {[...PROVIDERS, ...PROVIDERS].map((p, i) => (
                  <div key={`${p.id}-${i}`} className="flex items-center gap-2 text-sm" aria-hidden={i >= PROVIDERS.length}>
                    {PROVIDER_LOGOS[p.id] && <img src={PROVIDER_LOGOS[p.id]} alt="" width={18} height={18} loading="lazy" className="editorial-provider-logo size-[18px]" />}
                    <span className="whitespace-nowrap">{p.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="pipeline" className="editorial-section" aria-label="How it works">
          <div className="editorial-inner"><Reveal><SectionHead kicker="01 / From thought to website" title="Good work has a process." lead="An idea takes shape, one considered step at a time." /></Reveal>
            <div className="mt-12 grid gap-x-12 sm:grid-cols-2 lg:grid-cols-3">{PIPELINE.map((stage, i) => <Reveal key={stage.title} delay={i * 90}><article className="border-t border-border py-7"><span className="text-xs text-muted-foreground">0{i + 1}</span><h3 className="mt-4 text-3xl">{stage.title}</h3><p className="mt-3 text-sm leading-6 text-muted-foreground">{stage.text}</p></article></Reveal>)}</div>
          </div>
        </section>
        <section id="live-demo" className="editorial-section border-y border-border bg-secondary/35" aria-label="Studio">
          <div className="editorial-inner"><Reveal className="flex flex-col justify-between gap-7 sm:flex-row sm:items-end"><SectionHead kicker="02 / The studio" title="Room for your next idea." lead="Start with a brief. Keep refining until it feels like you." /><Button asChild variant="outline"><Link to="/showcase">Explore the showcase <ArrowUpRight /></Link></Button></Reveal>
            <div className="mt-12 grid gap-7 sm:grid-cols-3">{["portfolio", "restaurant", "agency"].map((name, i) => <Reveal key={name} delay={i * 110}><figure className="bw-h-lift"><img src={`/templates/thumbs/${name}.jpg`} alt={`${name} website example`} width={640} height={400} loading="lazy" className="aspect-[8/5] w-full object-cover" /><figcaption className="mt-4 flex justify-between text-sm capitalize">{name}<ArrowUpRight className="size-4" /></figcaption></figure></Reveal>)}</div>
          </div>
        </section>
        <section id="modes" className="editorial-section" aria-label="Build modes"><div className="editorial-inner"><Reveal><SectionHead kicker="03 / Your way of working" title="Think it through. Or dive right in." lead="You choose the pace." /></Reveal><div className="mt-12 divide-y divide-border">{MODES.map((m, i) => <Reveal key={m.title} delay={i * 100} anim="at-scroll-fade-left"><article className="grid gap-4 py-8 sm:grid-cols-[1fr_2fr]"><h3 className="text-3xl">{m.title}</h3><p className="max-w-xl text-sm leading-7 text-muted-foreground">{m.text}</p></article></Reveal>)}</div></div></section>
        <section id="keys" className="editorial-section border-y border-border bg-secondary/35" aria-label="Capabilities"><div className="editorial-inner"><Reveal><SectionHead kicker="04 / Made to be yours" title="Create without the lock-in." lead="Keep the files. Take the code. Make the next change." /></Reveal><div className="mt-12 grid gap-x-16 sm:grid-cols-2">{CAPABILITIES.map((c, i) => <Reveal key={c.title} delay={i * 90}><article className="border-t border-border py-8"><c.icon className="bw-h-glow size-5 text-muted-foreground" /><h3 className="mt-4 text-3xl">{c.title}</h3><p className="mt-3 max-w-lg text-sm leading-7 text-muted-foreground">{c.text}</p></article></Reveal>)}</div><Reveal><ul className="mt-8 border-t border-border pt-8">{PROMISES.map((p) => <li key={p} className="flex gap-3 py-2 text-sm text-muted-foreground"><Check className="mt-1 size-4 shrink-0" />{p}</li>)}</ul></Reveal></div></section>
        <section id="pricing" className="editorial-section" aria-label="Pricing"><div className="editorial-inner"><Reveal><SectionHead kicker="05 / Pricing" title="Start small. Build from there." lead="Choose the way you want to build." /></Reveal><div className="mt-12 divide-y divide-border border-y border-border">{PRICING_TIERS.map((tier, i) => <Reveal key={tier.name} delay={i * 100}><article className="grid gap-6 py-9 md:grid-cols-[1fr_1.5fr_auto]"><div><h3 className="text-3xl">{tier.name}</h3><p className="mt-3 text-2xl">{tier.price}<span className="ml-2 text-xs text-muted-foreground">{tier.period}</span></p></div><div><p className="text-sm leading-6 text-muted-foreground">{tier.description}</p><ul className="mt-4 space-y-2 text-xs text-muted-foreground">{tier.features.map((f) => <li key={f}>{f}</li>)}</ul></div><Button asChild variant={tier.featured ? "default" : "outline"} className={tier.featured ? "at-pulse-soft bw-h-grow self-start" : "bw-h-grow self-start"}><Link to={tier.to}>{tier.cta}<ArrowUpRight /></Link></Button></article></Reveal>)}</div></div></section>
        <section className="editorial-section border-t border-border" aria-label="Questions"><div className="editorial-inner"><Reveal><SectionHead kicker="A few things worth knowing" title="Before you begin." lead="Straight answers, without the small print." /></Reveal><div className="mt-10 divide-y divide-border border-y border-border">{FAQ_ITEMS.map((item, i) => <Reveal key={item.q} delay={Math.min(i, 5) * 60}><details className="editorial-faq py-6"><summary className="flex cursor-pointer items-center justify-between gap-5 text-base font-medium">{item.q}<Plus className="size-4 shrink-0" /></summary><p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground">{item.a}</p></details></Reveal>)}</div></div></section>
        <section className="border-t border-border bg-secondary/45 px-5 py-20 sm:px-10" aria-label="Get started"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 sm:flex-row sm:items-center"><Reveal anim="at-scroll-blur-in"><h2 className="text-5xl leading-tight sm:text-6xl">What will you<br /><em>make of it?</em></h2></Reveal><Reveal delay={150} className="flex flex-col items-start gap-5"><Button size="lg" className="at-pulse-soft bw-h-grow" onClick={() => navigate({ to: authed ? "/dashboard" : "/auth" })}>Open the studio <ArrowUpRight /></Button><Link to="/docs/getting-started" className="text-sm text-muted-foreground underline underline-offset-4">Read the walkthrough</Link></Reveal></div></section>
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
      <Reveal className="mx-auto max-w-6xl">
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
      </Reveal>
    </footer>
  );
}
