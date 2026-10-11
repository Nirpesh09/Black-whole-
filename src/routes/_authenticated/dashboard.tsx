import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Globe,
  LayoutTemplate,
  Search,
  Sparkles,
  Zap,
  ChevronRight,
  ImagePlus,
  Briefcase,
  ShoppingBag,
  LayoutDashboard,
  Rocket,
} from "lucide-react";
import { createProject, listProjects } from "@/lib/projects.functions";
import { WEBSITE_TEMPLATES, type WebsiteTemplate } from "@/lib/website-templates/catalog";
import { PromptBar } from "@/components/ui/PromptBar";
import { ShimmerButton } from "@/components/ui/animated-button";
import { CommandPalette, openCommandPalette } from "@/components/dashboard-v3/command-palette";
import { WarpLogo } from "@/components/WarpLogo";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Black Whole" },
      { name: "description", content: "What do you want to build?" },
      { property: "og:title", content: "Dashboard — Black Whole" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DashboardHome,
});

type Project = {
  id: string;
  name?: string | null;
  slug?: string | null;
  status?: string | null;
  published?: boolean | null;
  prompt?: string | null;
  updated_at?: string | null;
};

/* ── Suggestion chips ─────────────────────────────────────────────────── */

const SUGGESTIONS = [
  { icon: Rocket, label: "SaaS landing page", prompt: "Build a modern SaaS landing page with hero, features, pricing, and testimonials sections. Dark theme with indigo accents." },
  { icon: Briefcase, label: "Portfolio", prompt: "Build a stunning personal portfolio website with hero, about, projects gallery, and contact sections." },
  { icon: ShoppingBag, label: "E-commerce store", prompt: "Build an e-commerce store with product grid, product detail views, cart, and checkout flow." },
  { icon: LayoutDashboard, label: "AI dashboard", prompt: "Build an analytics dashboard with stat cards, charts, data tables, and a sidebar navigation. Dark theme." },
];

/* ── Featured templates (diverse categories) ──────────────────────────── */

const FEATURED_TEMPLATES: WebsiteTemplate[] = (() => {
  const pick = (category: WebsiteTemplate["category"]) =>
    WEBSITE_TEMPLATES.find((t) => t.category === category);
  return [
    "saas",
    "portfolio",
    "ecommerce",
    "restaurant",
    "agency",
    "blog",
    "fitness",
    "startup",
  ]
    .map(pick)
    .filter((t): t is WebsiteTemplate => Boolean(t));
})();

/* ── Helpers ──────────────────────────────────────────────────────────── */

function relativeTime(iso?: string | null): string {
  if (!iso) return "just now";
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "just now";
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

const CARD_GRADIENTS = [
  "from-indigo-600 via-violet-600 to-purple-700",
  "from-cyan-500 via-blue-600 to-indigo-700",
  "from-fuchsia-600 via-pink-600 to-rose-700",
  "from-emerald-500 via-teal-600 to-cyan-700",
  "from-amber-500 via-orange-600 to-red-700",
  "from-violet-600 via-purple-700 to-indigo-900",
];

function gradientFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return CARD_GRADIENTS[h % CARD_GRADIENTS.length];
}

function projectTitle(p: Project): string {
  if (p.name && p.name !== "New Project") return p.name;
  if (p.prompt) {
    const words = p.prompt.trim().split(/\s+/).slice(0, 6).join(" ");
    return words.length > 42 ? words.slice(0, 42) + "…" : words;
  }
  return "Untitled project";
}

/* ── Top bar ──────────────────────────────────────────────────────────── */

function TopBar({ onSearch }: { onSearch: () => void }) {
  const { user } = useAuth();
  const initial = (user?.email?.[0] ?? "B").toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#0A0A0B]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-6">
        <Link to="/dashboard" className="flex items-center gap-2.5" aria-label="Black Whole home">
          <WarpLogo size={26} animated={false} />
        </Link>

        <button
          onClick={onSearch}
          className="group mx-auto flex h-9 w-full max-w-md items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm text-zinc-500 transition-colors hover:border-white/20 hover:bg-white/[0.07] hover:text-zinc-300"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1 text-left">Search projects, actions…</span>
          <kbd className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
            ⌘K
          </kbd>
        </button>

        <div className="flex items-center gap-3">
          <Link
            to="/docs/credits"
            className="flex items-center gap-1.5 rounded-full border border-amber-400/20 bg-amber-400/[0.08] px-3 py-1.5 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-400/[0.14]"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Credits</span>
          </Link>
          <div
            className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-semibold text-white"
            title={user?.email ?? "Account"}
          >
            {initial}
          </div>
        </div>
      </div>
    </header>
  );
}

/* ── Project card ─────────────────────────────────────────────────────── */

function ProjectCard({ project, index }: { project: Project; index: number }) {
  const reduceMotion = useReducedMotion();
  const published = Boolean(project.published);
  const title = projectTitle(project);

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.06, 0.4), type: "spring", stiffness: 120, damping: 20 }}
    >
      <Link
        to="/workspace/$projectId"
        params={{ projectId: project.id }}
        className="group block overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141416] transition-all duration-300 hover:-translate-y-1 hover:border-white/[0.16] hover:shadow-[0_20px_60px_-15px_rgba(99,102,241,0.35)]"
      >
        {/* Visual preview */}
        <div className={cn("relative h-36 bg-gradient-to-br", gradientFor(project.id))}>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-5xl font-light text-white/90 drop-shadow-lg">
              {title.charAt(0).toUpperCase()}
            </span>
          </div>
          {/* Subtle grid texture */}
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.15) 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }}
          />
          {/* Hover overlay with open arrow */}
          <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 backdrop-blur-[2px] transition-opacity duration-300 group-hover:opacity-100">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-black shadow-xl transition-transform duration-300 group-hover:scale-110">
              <ArrowUpRight className="h-5 w-5" />
            </span>
          </div>
          {/* Status dot */}
          <div className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            <span className={cn("h-1.5 w-1.5 rounded-full", published ? "bg-emerald-400" : "bg-amber-400")} />
            {published ? "Live" : "Draft"}
          </div>
        </div>

        {/* Meta */}
        <div className="p-4">
          <h3 className="truncate text-[15px] font-semibold text-white">{title}</h3>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-500">
            <Clock className="h-3 w-3" />
            <span>Edited {relativeTime(project.updated_at)}</span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

/* ── Template card ────────────────────────────────────────────────────── */

function TemplateCard({
  template,
  onUse,
}: {
  template: WebsiteTemplate;
  onUse: (t: WebsiteTemplate) => void;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.button
      initial={reduceMotion ? false : { opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      whileHover={reduceMotion ? undefined : { y: -4 }}
      whileTap={reduceMotion ? undefined : { scale: 0.98 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
      onClick={() => onUse(template)}
      className="group w-64 shrink-0 snap-start overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141416] text-left transition-colors hover:border-white/[0.16]"
    >
      {/* Mini browser mockup in template palette */}
      <div
        className="relative h-32 p-3"
        style={{ backgroundColor: template.palette.bg }}
      >
        <div className="flex h-full flex-col overflow-hidden rounded-lg border border-black/10 bg-white/[0.04]">
          <div className="flex items-center gap-1 border-b border-black/10 px-2 py-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-black/20" />
            <span className="h-1.5 w-1.5 rounded-full bg-black/20" />
            <span className="h-1.5 w-1.5 rounded-full bg-black/20" />
          </div>
          <div className="flex flex-1 flex-col items-start justify-center gap-1.5 p-3">
            <div
              className="h-2.5 w-3/4 rounded-full"
              style={{ backgroundColor: template.palette.accent }}
            />
            <div className="h-1.5 w-1/2 rounded-full bg-black/15" />
            <div
              className="mt-1 h-5 w-16 rounded-full"
              style={{ backgroundColor: template.palette.accent2 }}
            />
          </div>
        </div>
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
          <span className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black">
            Use template
          </span>
        </div>
      </div>
      <div className="p-3.5">
        <h4 className="truncate text-sm font-semibold text-white">{template.name}</h4>
        <p className="mt-0.5 truncate text-xs capitalize text-zinc-500">{template.category}</p>
      </div>
    </motion.button>
  );
}

/* ── Main dashboard ───────────────────────────────────────────────────── */

function DashboardHome() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [prompt, setPrompt] = useState("");
  const [starting, setStarting] = useState(false);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const makeProject = useServerFn(createProject);
  const listFn = useServerFn(listProjects);

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: () => listFn(),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openCommandPalette();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const startBuild = async (text: string) => {
    const brief = text.trim();
    if (!brief || starting) return;
    setStarting(true);
    try {
      const project = (await makeProject({ data: { prompt: brief } })) as { id: string };
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: true },
      });
    } catch {
      setStarting(false);
    }
  };

  const useTemplate = async (t: WebsiteTemplate) => {
    if (starting) return;
    setStarting(true);
    try {
      const project = (await makeProject({ data: { prompt: t.prompt } })) as { id: string };
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: true, template: t.id },
      });
    } catch {
      setStarting(false);
    }
  };

  const recent = (projects as Project[]).slice(0, 8);

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white">
      <TopBar onSearch={openCommandPalette} />
      <CommandPalette />

      {/* Ambient glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
        <div className="absolute -top-40 left-1/2 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-indigo-600/[0.07] blur-[120px]" />
        <div className="absolute right-[10%] top-[30%] h-[300px] w-[300px] rounded-full bg-violet-600/[0.05] blur-[100px]" />
      </div>

      <main className="relative mx-auto max-w-6xl px-6 pb-24">
        {/* ── Hero: prompt-first ── */}
        <motion.section
          initial={reduceMotion ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="mx-auto max-w-3xl pt-16 text-center sm:pt-20"
        >
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            What do you want to{" "}
            <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
              build?
            </span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-zinc-400">
            Describe your idea and Black Whole turns it into a real, working web app — design,
            code, and deployment handled.
          </p>

          <div className="mt-8">
            <PromptBar
              value={prompt}
              onChange={setPrompt}
              onSubmit={startBuild}
              sending={starting}
              maxLength={4000}
              defaultLayout="wide"
              externalTextareaRef={promptRef}
              placeholder="Describe the app you want to build…"
            />
          </div>

          {/* Suggestion chips */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {SUGGESTIONS.map((s) => (
              <motion.button
                key={s.label}
                whileHover={reduceMotion ? undefined : { scale: 1.04, y: -1 }}
                whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                transition={{ type: "spring", stiffness: 400, damping: 22 }}
                onClick={() => {
                  setPrompt(s.prompt);
                  promptRef.current?.focus();
                }}
                className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[13px] text-zinc-300 transition-colors hover:border-indigo-400/40 hover:bg-indigo-500/[0.1] hover:text-white"
              >
                <s.icon className="h-3.5 w-3.5 text-indigo-400" />
                {s.label}
              </motion.button>
            ))}
          </div>
        </motion.section>

        {/* ── Recent projects ── */}
        <motion.section
          initial={reduceMotion ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.5, ease: "easeOut" }}
          className="mt-20"
        >
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl font-semibold tracking-tight">Recent projects</h2>
            {recent.length > 0 && (
              <Link
                to="/projects"
                className="group flex items-center gap-1 text-sm text-zinc-400 transition-colors hover:text-white"
              >
                View all
                <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            )}
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#141416]">
                  <div className="h-36 animate-pulse bg-white/[0.04]" />
                  <div className="space-y-2 p-4">
                    <div className="h-4 w-3/4 animate-pulse rounded bg-white/[0.06]" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-white/[0.04]" />
                  </div>
                </div>
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="flex flex-col items-center rounded-3xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20">
                <Sparkles className="h-7 w-7 text-indigo-400" />
              </div>
              <h3 className="mt-5 text-lg font-semibold">No projects yet</h3>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-500">
                Describe your idea above and watch it become a real app in minutes.
              </p>
              <ShimmerButton
                onClick={() => promptRef.current?.focus()}
                className="mt-6"
              >
                Build your first app
                <ArrowRight className="h-4 w-4" />
              </ShimmerButton>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {recent.map((p, i) => (
                <ProjectCard key={p.id} project={p} index={i} />
              ))}
            </div>
          )}
        </motion.section>

        {/* ── Templates ── */}
        <motion.section
          initial={reduceMotion ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.5, ease: "easeOut" }}
          className="mt-16"
        >
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <LayoutTemplate className="h-5 w-5 text-indigo-400" />
              <h2 className="text-xl font-semibold tracking-tight">Start from a template</h2>
            </div>
            <Link
              to="/templates"
              className="group flex items-center gap-1 text-sm text-zinc-400 transition-colors hover:text-white"
            >
              Browse all 204
              <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>

          <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FEATURED_TEMPLATES.map((t) => (
              <TemplateCard key={t.id} template={t} onUse={useTemplate} />
            ))}
          </div>
        </motion.section>

        {/* ── Quick links ── */}
        <motion.section
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.35, duration: 0.5 }}
          className="mt-16 grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          {[
            { icon: Globe, title: "Publish & share", desc: "Ship your app to a live URL", to: "/projects" },
            { icon: ImagePlus, title: "Import a design", desc: "Start from a screenshot or Figma", to: "/projects" },
            { icon: Zap, title: "Connect services", desc: "GitHub, Stripe, databases & more", to: "/agent/connectors" },
          ].map((c) => (
            <Link
              key={c.title}
              to={c.to}
              className="group flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-[#141416] p-5 transition-all hover:-translate-y-0.5 hover:border-white/[0.16]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/[0.12]">
                <c.icon className="h-5 w-5 text-indigo-400" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold">{c.title}</h3>
                <p className="mt-0.5 truncate text-xs text-zinc-500">{c.desc}</p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-zinc-600 transition-all group-hover:translate-x-1 group-hover:text-white" />
            </Link>
          ))}
        </motion.section>
      </main>
    </div>
  );
}
