import { DashboardOrbit } from "@/components/dashboard-shell/DashboardOrbit";
import { EffectsSwitch } from "@/components/global/Effects";
import { useQuietEffects } from "@/components/global/useQuietEffects";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderKanban,
  LayoutDashboard,
  LayoutTemplate,
  ListChecks,
  LogOut,
  Rocket,
  Search,
  Settings,
  ShoppingBag,
  Shuffle,
  X,
  Zap,
} from "lucide-react";
import { createProject, listProjects } from "@/lib/projects.functions";
import { diagCarryValue } from "@/lib/diag-flag";
import { ensureAgent } from "@/lib/agent-chat.functions";
import { listThreads } from "@/lib/agent-threads.functions";
import { useBuildPreferences } from "@/hooks/use-build-preferences";
import { GameBuilderPage } from "./agent.games";
import { useSubscription } from "@/hooks/useSubscription";
import { WEBSITE_COUNT, WEBSITE_TEMPLATES, type WebsiteTemplate } from "@/lib/website-templates/catalog";
import { useIdentity, UserAvatar } from "@/components/identity/user-identity";
import { VerifiedTick } from "@/components/identity/verified-tick";
import { RectanglePromptBar } from "@/components/ui/RectanglePromptBar";
import ShaderBackground from "@/components/ui/shader-background";
import { CommandPalette, openCommandPalette } from "@/components/dashboard-v3/command-palette";
import { DashboardShell } from "@/components/dashboard-shell/DashboardShell";
import { DashboardSidebar } from "@/components/dashboard-shell/DashboardSidebar";
import { DashboardChat } from "@/components/dashboard-shell/DashboardChat";
import { SlashMenu } from "@/components/dashboard-shell/SlashMenu";
import { MissionDialog } from "@/components/dashboard-shell/MissionDialog";
import { useSlashCommands } from "@/components/dashboard-shell/useSlashCommands";
import { detectOsKind, osBrief, type OsKind } from "@/lib/os-mode";
import type { DashboardTab, DashboardTabMode } from "@/components/dashboard-shell/DashboardTabs";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Black Whole" },
      { name: "description", content: "What do you want to build?" },
      { property: "og:title", content: "Dashboard — Black Whole" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/dashboard" }],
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

/* Rotating pool: three shown at a time, shuffle deals a new set. Clicking a
   chip fills the prompt box (it never submits on its own). */
const SUGGESTION_POOL = [
  {
    icon: Rocket,
    label: "SaaS landing page",
    prompt:
      "Build a modern SaaS landing page with hero, features, pricing, and testimonials sections. Dark theme.",
  },
  {
    icon: Briefcase,
    label: "Portfolio",
    prompt:
      "Build a stunning personal portfolio website with hero, about, projects gallery, and contact sections.",
  },
  {
    icon: ShoppingBag,
    label: "E-commerce store",
    prompt:
      "Build an e-commerce store with product grid, product detail views, cart, and checkout flow.",
  },
  {
    icon: LayoutDashboard,
    label: "AI dashboard",
    prompt:
      "Build an analytics dashboard with stat cards, charts, data tables, and a sidebar navigation. Dark theme.",
  },
  {
    icon: FolderKanban,
    label: "CRM for a salon",
    prompt: "Build me a CRM for a hair salon with each client's stylist, last visit, and notes.",
  },
  {
    icon: ShoppingBag,
    label: "Coffee shop menu",
    prompt:
      "Build a digital menu for a coffee shop with categories, prices, photos, and a daily specials section.",
  },
  {
    icon: Briefcase,
    label: "Tutor marketplace",
    prompt:
      "Build a tutor marketplace for a single subject with tutor profiles, ratings, and booking.",
  },
  {
    icon: LayoutDashboard,
    label: "Crypto portfolio",
    prompt:
      "Build a portfolio dashboard for a crypto investor with holdings, charts, and price alerts.",
  },
  {
    icon: Clock,
    label: "Yoga class scheduler",
    prompt:
      "Build a class scheduler for a yoga studio with a weekly timetable, instructor bios, and booking.",
  },
  {
    icon: ShoppingBag,
    label: "Bakery loyalty card",
    prompt: "Build a loyalty punch card for a bakery with stamps, rewards, and customer signup.",
  },
  {
    icon: LayoutTemplate,
    label: "Photographer gallery",
    prompt:
      "Build a client gallery for a wedding photographer with albums, favorites, and download requests.",
  },
  {
    icon: Zap,
    label: "Tattoo artist site",
    prompt:
      "Build a portfolio and booking site for a tattoo artist with a gallery, styles, and appointment requests.",
  },
  {
    icon: Search,
    label: "Cafe directory",
    prompt: "Build a directory site for cafes in a city with filters, maps, and reviews.",
  },
  {
    icon: FolderKanban,
    label: "Real estate listings",
    prompt:
      "Build a listing site for a real estate agent with property cards, filters, and contact forms.",
  },
  {
    icon: Rocket,
    label: "Waitlist page",
    prompt: "Build a waitlist landing page for a new app with email signup and referral count.",
  },
  {
    icon: Zap,
    label: "Festival landing page",
    prompt: "Build an event landing page for a music festival with lineup, tickets, and schedule.",
  },
];

function pickSuggestions(count = 3) {
  const pool = [...SUGGESTION_POOL];
  const picked: typeof SUGGESTION_POOL = [];
  while (picked.length < count && pool.length > 0) {
    const i = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(i, 1)[0]);
  }
  return picked;
}

/* ── Template carousel (12 cards) ─────────────────────────────────────── */

const FEATURED_TEMPLATES: WebsiteTemplate[] = (() => {
  const pick = (category: WebsiteTemplate["category"]) =>
    WEBSITE_TEMPLATES.find((t) => t.category === category);
  return (
    [
      "saas",
      "portfolio",
      "ecommerce",
      "restaurant",
      "agency",
      "blog",
      "fitness",
      "startup",
    ] as WebsiteTemplate["category"][]
  )
    .map(pick)
    .filter((t): t is WebsiteTemplate => Boolean(t));
})();

/* Only these categories have a real thumbnail in /public/templates/thumbs/;
   the rest fall back to the gradient. The carousel shows the 8 featured
   templates first, then fills up to 12 from the thumb categories. */
const THUMB_CATEGORIES = new Set([
  "saas",
  "portfolio",
  "ecommerce",
  "restaurant",
  "agency",
  "blog",
  "fitness",
  "startup",
]);

const TEMPLATE_CAROUSEL: WebsiteTemplate[] = (() => {
  const seen = new Set(FEATURED_TEMPLATES.map((t) => t.id));
  const extra = WEBSITE_TEMPLATES.filter(
    (t) => THUMB_CATEGORIES.has(t.category) && !seen.has(t.id),
  ).slice(0, 12 - FEATURED_TEMPLATES.length);
  return [...FEATURED_TEMPLATES, ...extra];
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
  "bg-muted",
  "bg-muted",
  "bg-muted",
  "bg-muted",
  "bg-muted",
  "bg-muted",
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

function titleForTab(text: string): string {
  const words = text.trim().split(/\s+/).slice(0, 5).join(" ");
  if (!words) return "New chat";
  return words.length > 28 ? words.slice(0, 28) + "…" : words;
}

/** Slash-command chip token shown at the start of the prompt box. */
function CodeChip({ label, onRemove, onClick }: { label: string; onRemove: () => void; onClick?: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted py-1 pl-2.5 pr-1 text-xs font-medium text-foreground">
      {onClick ? (
        <button type="button" onClick={onClick} className="hover:underline">
          {label}
        </button>
      ) : (
        label
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label}`}
        className="flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

/* ── Profile dropdown ─────────────────────────────────────────────────── */

function ProfileMenu({ projects, dropUp }: { projects: Project[]; dropUp?: boolean }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const ident = useIdentity();

  const initial = (user?.email?.[0] ?? "B").toUpperCase();
  const recent = projects.slice(0, 5);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      // Global scope (audit 2.5): revoke every refresh token, so logging
      // out ends a hijacked session too — not just this browser's.
      await supabase.auth.signOut({ scope: "global" });
    } catch {
      /* ignore */
    }
    navigate({ to: "/auth" });
  };

  return (
    <div ref={menuRef} className="relative">
      <motion.button
        whileHover={reduceMotion ? undefined : { scale: 1.06 }}
        whileTap={reduceMotion ? undefined : { scale: 0.94 }}
        transition={{ type: "spring", stiffness: 400, damping: 20 }}
        onClick={() => setOpen((v) => !v)}
        aria-label="Account menu"
        aria-expanded={open}
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-full bg-muted text-sm font-semibold text-foreground ring-2 ring-transparent transition-shadow",
          open && "ring-foreground/40",
        )}
      >
        {initial}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 400, damping: 28 }}
            className={cn(
              "absolute left-0 z-50 w-80 overflow-hidden rounded-2xl border border-border bg-card/95 shadow-[0_24px_80px_-12px_rgba(0,0,0,0.8)] backdrop-blur-xl",
              dropUp ? "bottom-12" : "top-12",
            )}
          >
            {/* User header — the same identity line the chat uses: real
                photo, real display name, and the verified tick. */}
            <div className="flex items-center gap-3 border-b border-border px-5 py-4">
              <UserAvatar identity={ident} size={38} />
              <div className="min-w-0">
                <p className="flex min-w-0 items-center gap-1">
                  <span className="truncate text-sm font-semibold text-foreground">
                    {ident.displayName}
                  </span>
                  <VerifiedTick tier={ident.tier} size={13} />
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {user?.email ?? "Personal workspace"}
                </p>
              </div>
            </div>

            {/* My projects */}
            <div className="px-2 py-2">
              <p className="px-3 pb-1.5 pt-1 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                My projects
              </p>
              {recent.length === 0 ? (
                <p className="px-3 py-3 text-[13px] text-muted-foreground">
                  No projects yet — describe an idea above to start.
                </p>
              ) : (
                recent.map((p) => (
                  <Link
                    key={p.id}
                    to="/workspace/$projectId"
                    params={{ projectId: p.id }}
                    onClick={() => setOpen(false)}
                    className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-accent"
                  >
                    <span
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-sm font-semibold text-foreground",
                        gradientFor(p.id),
                      )}
                    >
                      {projectTitle(p).charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-foreground">
                        {projectTitle(p)}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {relativeTime(p.updated_at)}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0.5 group-hover:text-foreground group-hover:opacity-100" />
                  </Link>
                ))
              )}
              <Link
                to="/projects"
                onClick={() => setOpen(false)}
                className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2.5 text-[13px] font-medium text-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <FolderKanban className="h-4 w-4" />
                View all projects
              </Link>
            </div>

            {/* Footer actions */}
            <div className="border-t border-border px-2 py-2">
              <Link
                to="/settings"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] text-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Settings className="h-4 w-4 text-muted-foreground" />
                Settings
              </Link>
              <button
                onClick={signOut}
                disabled={signingOut}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] text-foreground transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
              >
                <LogOut className="h-4 w-4 text-muted-foreground" />
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Template card (carousel) ─────────────────────────────────────────── */

function TemplateCard({
  template,
  onUse,
}: {
  template: WebsiteTemplate;
  onUse: (t: WebsiteTemplate) => void;
}) {
  const reduceMotion = useReducedMotion();
  // A <div>, not a <button>: the site's global button finish forces every
  // <button> (and [role="button"]) to a 999px pill radius, which turned
  // these cards into circles. Keyboard activation is wired by hand.
  return (
    <motion.div
      initial={false}
      whileHover={reduceMotion ? undefined : { y: -4 }}
      whileTap={reduceMotion ? undefined : { scale: 0.98 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
      onClick={() => onUse(template)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onUse(template);
        }
      }}
      tabIndex={0}
      aria-label={`Use template ${template.name}`}
      className="bw-template group w-[240px] shrink-0 cursor-pointer snap-start overflow-hidden rounded-xl border border-border bg-card text-left transition-colors hover:border-foreground/40"
    >
      {/* Real generated preview thumbnail (graceful gradient fallback until JPGs are uploaded) */}
      <div className="relative aspect-square overflow-hidden rounded-none bg-muted">
        <img
          src={`/templates/thumbs/${template.category}.jpg`}
          alt={`${template.name} preview`}
          loading="lazy"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = "none";
          }}
          className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
          <span className="rounded-md bg-primary px-3 py-1.5 text-[11px] font-semibold text-primary-foreground">
            Use template
          </span>
        </div>
      </div>
      <div className="p-2.5">
        <h4 className="truncate text-sm font-semibold text-foreground">{template.name}</h4>
        <p className="mt-0.5 truncate text-xs capitalize text-muted-foreground">{template.category}</p>
      </div>
    </motion.div>
  );
}

/* ── Main dashboard ───────────────────────────────────────────────────── */

function DashboardHome() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [prompt, setPrompt] = useState("");
  const [starting, setStarting] = useState(false);
  const quiet = useQuietEffects();
  const [shownSuggestions, setShownSuggestions] = useState(() => pickSuggestions());
  const shuffleSuggestions = () => setShownSuggestions(pickSuggestions());
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  // What the user is building. Handed to the agent as an explicit build-type
  // line so it runs the right playbook instead of guessing from wording.
  const [buildType, setBuildType] = useState<string>(() => {
    try {
      return localStorage.getItem("bw-build-type") ?? "web";
    } catch {
      return "web";
    }
  });
  const pickBuildType = (id: string) => {
    setBuildType(id);
    try {
      localStorage.setItem("bw-build-type", id);
    } catch {
      /* storage unavailable — session-only is fine */
    }
  };
  // OS kind for OS builds (Windows desktop / Android phone). The prompt
  // can still override it by naming a kind (see startBuild).
  const [osKind, setOsKind] = useState<OsKind>(() => {
    try {
      return (localStorage.getItem("bw-os-kind") as OsKind | null) ?? "windows";
    } catch {
      return "windows";
    }
  });
  const pickOsKind = (kind: OsKind) => {
    setOsKind(kind);
    try {
      localStorage.setItem("bw-os-kind", kind);
    } catch {
      /* storage unavailable — session-only is fine */
    }
  };

  /* ── Tabs: one tab per open conversation. The active tab's mode drives
     the Code/Superagent toggle and the hero. New Superagent chat → Superagent
     tab, New project → Code tab. Closing the last tab opens a fresh
     "New chat" tab. */
  const tabCounter = useRef(1);
  const [tabs, setTabs] = useState<DashboardTab[]>([
    { id: "tab-1", title: "New chat", mode: "code" },
  ]);
  const [activeTabId, setActiveTabId] = useState("tab-1");
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const mode: DashboardTabMode = activeTab.mode;

  const newTab = (tabMode: DashboardTabMode) => {
    tabCounter.current += 1;
    const id = `tab-${tabCounter.current}`;
    setTabs((prev) => [
      ...prev,
      {
        id,
        title: tabMode === "chat" ? "New Superagent chat" : "New chat",
        mode: tabMode,
      },
    ]);
    setActiveTabId(id);
    setPrompt("");
    promptRef.current?.focus();
  };
  const selectTab = (id: string) => setActiveTabId(id);
  const closeTab = (id: string) => {
    const remaining = tabs.filter((t) => t.id !== id);
    const next =
      remaining.length > 0
        ? remaining
        : [{ id: `tab-${++tabCounter.current}`, title: "New chat", mode: "code" } as DashboardTab];
    setTabs(next);
    if (id === activeTabId) setActiveTabId(next[next.length - 1].id);
  };
  const changeMode = (m: DashboardTabMode) => {
    setTabs((prev) => prev.map((t) => (t.id === activeTabId ? { ...t, mode: m } : t)));
  };
  const retitleActiveTab = (text: string) => {
    const title = titleForTab(text);
    setTabs((prev) => prev.map((t) => (t.id === activeTabId ? { ...t, title } : t)));
  };

  /* ── Slash commands (Code mode prompt bar) ── */
  const slash = useSlashCommands("code");
  const { setMode: setBuildMode } = useBuildPreferences();

  /* ── Superagent mode: the user's agent + past chat threads ── */
  const ensureAgentFn = useServerFn(ensureAgent);
  const listThreadsFn = useServerFn(listThreads);
  const [agentId, setAgentId] = useState<string | null>(null);
  const chatFocusRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (mode !== "chat" || agentId) return;
    let alive = true;
    ensureAgentFn()
      .then((a) => {
        if (alive) setAgentId(a.id);
      })
      .catch(() => {
        if (alive) toast.error("Could not reach the chat agent — try again in a moment.");
      });
    return () => {
      alive = false;
    };
  }, [mode, agentId, ensureAgentFn]);

  const threadsQ = useQuery({
    queryKey: ["chat-threads", agentId],
    queryFn: () => listThreadsFn({ data: { agentId: agentId as string } }),
    enabled: !!agentId,
  });
  const threads = (threadsQ.data ?? []) as {
    id: string;
    title?: string | null;
    updated_at?: string | null;
  }[];

  const openThread = (threadId: string) => {
    const existing = tabs.find((t) => t.mode === "chat" && t.threadId === threadId);
    if (existing) {
      setActiveTabId(existing.id);
      return;
    }
    const title = threads.find((t) => t.id === threadId)?.title ?? "Superagent";
    tabCounter.current += 1;
    const id = `tab-${tabCounter.current}`;
    setTabs((prev) => [...prev, { id, title, mode: "chat", threadId }]);
    setActiveTabId(id);
  };

  const handleThreadCreated = (threadId: string, title: string) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTabId ? { ...t, threadId, title } : t)),
    );
    queryClient.invalidateQueries({ queryKey: ["chat-threads", agentId] });
  };

  const makeProject = useServerFn(createProject);
  const listFn = useServerFn(listProjects);
  const queryClient = useQueryClient();

  // Prime the project list caches with the newly created project so the
  // dashboard, profile dropdown and projects page show it instantly without
  // waiting for a refetch.
  const primeProjectCaches = (project: { id: string }) => {
    for (const key of [["projects"], ["projects-page"]]) {
      queryClient.setQueryData(key, (old: unknown) => {
        const list = Array.isArray(old) ? old : [];
        if (list.some((p) => (p as { id?: string })?.id === project.id)) return old;
        return [project, ...list];
      });
    }
  };

  const { data: projects = [] } = useQuery({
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

  const BUILD_TYPE_BRIEF: Record<string, string> = {
    web: "Build type: Web application — a multi-screen product with real navigation, persistent state and a data layer. Build the working app shell first, then each screen.",
    mobile:
      "Build type: Mobile application — phone-first for a 390px viewport, bottom navigation, thumb-reachable primary actions, native-feeling transitions and an installable web-app manifest.",
    landing:
      "Build type: Landing page — one scrolling page built to convert: a single hero promise, proof, features, pricing, FAQ and one strong closing call to action. No app navigation.",
  };

  const startBuild = async (text: string) => {
    const body = text.trim();
    if (!body || starting) return;
    // /pause: the queue is paused — sending is held until the user resumes.
    if (slash.chips.paused) {
      toast.info("Queue is paused — resume it to send.");
      return;
    }
    // /plan: switch the build to plan mode for this send, and tell the
    // agent to plan before changing anything. /compact and /mission add
    // their instructions to the brief the same way.
    if (slash.chips.plan) setBuildMode("plan");
    const prefix = slash.sendPrefix();
    const briefBody = prefix ? `${prefix}\n\n${body}` : body;
    // OS builds: the kind named in the prompt wins over the switch
    // (e.g. "make me an Android OS" beats a Windows switch); otherwise
    // the switch decides. The brief line marks the project as an OS
    // build so every later run in it loads the OS spec.
    const brief =
      buildType === "os"
        ? osBrief(detectOsKind(body) ?? osKind, briefBody)
        : `${BUILD_TYPE_BRIEF[buildType] ?? BUILD_TYPE_BRIEF.web}\n\nRequest: ${briefBody}`;
    retitleActiveTab(body);
    setStarting(true);
    slash.clearChips();
    try {
      const project = (await makeProject({ data: { prompt: brief } })) as { id: string };
      primeProjectCaches(project);
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        // Carry ?diag=1 through: without it the fresh workspace URL drops
        // the diagnostic flag and the run carries no raw failure detail.
        // diagCarryValue reads the URL first and the session-remembered
        // flag second, so the carry survives a dashboard URL that already
        // lost the query string on the way in.
        search: { fresh: true, diag: diagCarryValue(window.location.search) },
      });
    } catch (err) {
      // Never swallow this silently again: a failed createProject used to look
      // exactly like a dead Send button (text stays, no error, no project).
      setStarting(false);
      toast.error(
        err instanceof Error && err.message
          ? `Could not start your project: ${err.message}`
          : "Could not start your project. Please try again.",
      );
    }
  };

  const useTemplate = async (t: WebsiteTemplate) => {
    if (starting) return;
    retitleActiveTab(t.name);
    setStarting(true);
    try {
      const project = (await makeProject({ data: { prompt: t.prompt } })) as { id: string };
      primeProjectCaches(project);
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        // Carry ?diag=1 through (see startBuild above).
        search: { fresh: true, template: t.id, diag: diagCarryValue(window.location.search) },
      });
    } catch (err) {
      setStarting(false);
      toast.error(
        err instanceof Error && err.message
          ? `Could not start from this template: ${err.message}`
          : "Could not start from this template. Please try again.",
      );
    }
  };

  const projectList = projects as Project[];

  // Normal / Game dashboard mode (Game = Game Builder portal, Pro-locked).
  const [gameMode, setGameMode] = useState<"normal" | "game">("normal");
  const { isPro, loading: subLoading, subscription } = useSubscription();
  const planLabel = subscription?.plan
    ? subscription.plan.charAt(0).toUpperCase() + subscription.plan.slice(1)
    : isPro
      ? "Pro"
      : "Free";

  const scrollCarousel = (dir: 1 | -1) => {
    carouselRef.current?.scrollBy({ left: dir * 560, behavior: reduceMotion || quiet ? "auto" : "smooth" });
  };

  // Game mode = full-site takeover: the whole page becomes the Game Builder
  // portal (dark #111111 world with its own header; "Dashboard" link returns
  // to normal mode). Free users get the full-page lock screen instead.
  if (gameMode === "game") {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <CommandPalette />
        <GameBuilderPage />
      </div>
    );
  }

  return (
    <DashboardShell
      avatar={<ProfileMenu projects={projectList} dropUp />}
      renderSidebar={({ onCollapse }) => (
        <DashboardSidebar
          projects={projectList}
          planLabel={planLabel}
          onSearch={openCommandPalette}
          onNewChat={() => newTab("chat")}
          onNewProject={() => newTab("code")}
          onCollapse={onCollapse}
          variant={mode === "chat" ? "chats" : "projects"}
          chats={threads}
          activeChatId={activeTab.threadId ?? null}
          onOpenChat={openThread}
        />
      )}
      mode={mode}
      onModeChange={changeMode}
      tabs={tabs}
      activeTabId={activeTabId}
      onSelectTab={selectTab}
      onCloseTab={closeTab}
      onNewTab={() => newTab(mode)}
      projects={projectList}
      planLabel={planLabel}
      onGameMode={() => setGameMode("game")}
      gameLocked={!subLoading && !isPro}
      onFocusPrompt={() => {
        if (mode === "chat") chatFocusRef.current?.();
        else promptRef.current?.focus();
      }}
      chatMode={mode === "chat"}
    >
      <CommandPalette />
      {mode === "chat" ? (
        <DashboardChat
          key={activeTab.id}
          agentId={agentId}
          threadId={activeTab.threadId ?? null}
          onThreadCreated={handleThreadCreated}
          onCloseTab={() => closeTab(activeTab.id)}
          onFocusPrompt={(fn) => {
            chatFocusRef.current = fn;
          }}
        />
      ) : (
        <>
      {/* Full-page shader layer behind the main column only (absolute, so
          it never paints over the icon rail or sidebar). */}
      <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
        {!quiet && <ShaderBackground className="h-full w-full opacity-95" />}
      </div>
      <main className="relative z-10 mx-auto max-w-6xl px-6">
        {/* ── Hero: prompt-first ── */}
        <motion.section
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="bw-launch mx-auto flex min-h-[calc(100vh-3rem)] max-w-3xl flex-col items-center justify-center sm:px-6 py-12 text-center"
        >
          <DashboardOrbit />
          <h1 className="bw-hero-heading text-center text-4xl font-semibold tracking-tight text-foreground sm:text-5xl md:text-6xl">
            {mode === "code" ? "What can I help build?" : "How can I help?"}
          </h1>
          <p className="bw-hero-sub mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-foreground">
            {mode === "code"
              ? "Describe your idea and Black Whole turns it into a real, working web app — design, code, and deployment handled."
              : "Ask anything — plan an idea, fix a bug, or change a project you already started."}
          </p>

          <div className="bw-composer relative mt-8 w-full">
            {slash.menuOpen && (
              <SlashMenu
                commands={slash.commands}
                selected={slash.selected}
                onSelect={(cmd) => slash.applyCommand(cmd, prompt, setPrompt)}
                onHover={(i) => slash.setSelected(i)}
              />
            )}
            <MissionDialog
              open={slash.missionDialogOpen}
              config={slash.chips.mission ?? { type: "custom", effort: "High" }}
              onChange={(c) => slash.setChips((prev) => ({ ...prev, mission: c }))}
              onClose={() => slash.setMissionDialogOpen(false)}
            />
            <RectanglePromptBar
              value={prompt}
              onChange={(v) => setPrompt(slash.onPromptChange(v))}
              onSubmit={startBuild}
              sending={starting}
              maxLength={4000}
              externalTextareaRef={promptRef}
              placeholder={
                mode === "code" ? "Describe the app you want to build…" : "Ask anything…"
              }
              {...(mode === "code"
                ? { buildType, onBuildTypeChange: pickBuildType, osKind, onOsKindChange: pickOsKind }
                : {})}
              onKeyDown={(e) => slash.onPromptKeyDown(e, prompt, setPrompt)}
              headerContent={
                slash.chips.plan ||
                slash.chips.compact ||
                slash.chips.mission !== null ||
                slash.chips.paused ||
                slash.chips.closeAfter ? (
                  <div className="flex flex-wrap items-center gap-1.5 pb-2">
                    {slash.chips.plan && (
                      <CodeChip label="/plan" onRemove={() => slash.removeChip("plan")} />
                    )}
                    {slash.chips.compact && (
                      <CodeChip label="/compact" onRemove={() => slash.removeChip("compact")} />
                    )}
                    {slash.chips.mission && (
                      <CodeChip
                        label={`/mission · ${slash.chips.mission.type} · ${slash.chips.mission.effort}`}
                        onRemove={() => slash.removeChip("mission")}
                        onClick={() => slash.setMissionDialogOpen(true)}
                      />
                    )}
                    {slash.chips.paused && (
                      <CodeChip
                        label="/pause — queue paused"
                        onRemove={() => slash.removeChip("paused")}
                      />
                    )}
                    {slash.chips.closeAfter && (
                      <CodeChip
                        label="/close — closes after the build starts"
                        onRemove={() => slash.removeChip("closeAfter")}
                      />
                    )}
                  </div>
                ) : undefined
              }
              className="mx-auto max-w-[1000px]"
            />
            {slash.chips.paused && (
              <button
                type="button"
                onClick={slash.resumeQueue}
                className="mx-auto mt-2 block rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent"
              >
                Queue paused — Resume
              </button>
            )}
          </div>

          {/* Suggestion chips — rotating sets of 3, shuffle deals a new set */}
          <div className="mt-5 flex flex-col items-center gap-3">
            <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
              <span>Not sure where to start? Try these</span>
              <button
                type="button"
                aria-label="Shuffle suggestions"
                title="Shuffle suggestions"
                onClick={shuffleSuggestions}
                className="flex h-6 w-6 items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Shuffle className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="bw-deal flex flex-wrap items-center justify-center gap-2">
              {shownSuggestions.map((s) => (
                <motion.button
                  key={s.label}
                  whileHover={reduceMotion ? undefined : { scale: 1.04, y: -1 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                  transition={{ type: "spring", stiffness: 400, damping: 22 }}
                  onClick={() => {
                    setPrompt(s.prompt);
                    promptRef.current?.focus();
                  }}
                  className="flex items-center gap-1.5 border border-border bg-muted/50 px-3.5 py-1.5 text-[13px] text-foreground backdrop-blur-md transition-colors hover:border-foreground/40 hover:bg-accent hover:text-foreground"
                >
                  <s.icon className="h-3.5 w-3.5 text-foreground" />
                  {s.label}
                </motion.button>
              ))}
            </div>
            <div className="bw-dashboard-options">
              <button
                type="button"
                aria-pressed={slash.chips.plan}
                title="Ask for a plan before changing files"
                onClick={() => slash.setChips((chips) => ({ ...chips, plan: !chips.plan }))}
              >
                <ListChecks size={14} /> Plan first
              </button>
              <button type="button" onClick={() => openCommandPalette()}>
                <Search size={14} /> Quick actions
              </button>
              <EffectsSwitch label />
            </div>
          </div>
        </motion.section>

        {/* ── Templates carousel (Code mode only) ── */}
        {mode === "code" && (
          <motion.section
            initial={false}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="relative -mx-6 mt-0 border-t border-border bg-background px-6 py-16 sm:py-20"
          >
            {/* Top glow divider */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-foreground/40 to-transparent" />
            <div className="mb-8 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <LayoutTemplate className="h-5 w-5 text-foreground" />
                <h2 className="text-xl font-semibold tracking-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.6)]">
                  Start with a template
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => scrollCarousel(-1)}
                    aria-label="Scroll templates left"
                    className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollCarousel(1)}
                    aria-label="Scroll templates right"
                    className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
                <Link
                  to="/templates"
                  className="group flex items-center gap-1 text-sm text-foreground transition-colors hover:text-foreground"
                >
                  Browse all {WEBSITE_COUNT}
                  <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>

            <div
              ref={carouselRef}
              className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:thin]"
            >
              {TEMPLATE_CAROUSEL.map((t) => (
                <TemplateCard key={t.id} template={t} onUse={useTemplate} />
              ))}
            </div>
          </motion.section>
        )}

        {/* ── Brand section ── */}
        <motion.section
          initial={false}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="relative -mx-6 flex flex-col items-center justify-center border-t border-border bg-background px-6 py-20 sm:py-28 text-center"
        >
          <motion.h2
            initial={false}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="bg-gradient-to-b from-foreground via-foreground/80 to-muted-foreground bg-clip-text text-6xl font-bold tracking-tight text-transparent drop-shadow-[0_4px_30px_rgba(0,0,0,0.5)] sm:text-8xl"
          >
            Black Whole
          </motion.h2>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-foreground drop-shadow-[0_1px_12px_rgba(0,0,0,0.8)]">
            The AI that builds your ideas into real websites.
          </p>

          <div className="mx-auto mt-10 grid max-w-3xl gap-4 text-left sm:grid-cols-3">
            {[
              {
                icon: Zap,
                title: "Prompt to website",
                desc: "Describe it in words. Get a live site in minutes.",
              },
              {
                icon: Rocket,
                title: "Publish instantly",
                desc: "One click and your site is live for the world.",
              },
              {
                icon: LayoutTemplate,
                title: "100% free to start",
                desc: "No card required. Build your first apps free.",
              },
            ].map((f, i) => (
              <motion.div
                key={f.title}
                initial={false}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: i * 0.12, ease: "easeOut" }}
                className="rounded-2xl border border-border bg-muted/60 p-5 backdrop-blur-md"
              >
                <f.icon className="h-6 w-6 text-foreground" />
                <h3 className="mt-3 font-semibold text-foreground">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
              </motion.div>
            ))}
          </div>

          <motion.button
            whileHover={reduceMotion ? undefined : { scale: 1.04 }}
            whileTap={reduceMotion ? undefined : { scale: 0.96 }}
            transition={{ type: "spring", stiffness: 400, damping: 22 }}
            onClick={() => {
              window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
              promptRef.current?.focus();
            }}
            className="mt-10 inline-flex items-center gap-2 bg-primary px-8 py-3.5 text-sm font-semibold text-primary-foreground shadow-[0_8px_40px_-8px_rgba(255,255,255,0.4)] transition-shadow hover:shadow-[0_8px_50px_-4px_rgba(255,255,255,0.5)]"
          >
            Start building free
            <ArrowRight className="h-4 w-4" />
          </motion.button>
        </motion.section>
      </main>
        </>
      )}
    </DashboardShell>
  );
}
