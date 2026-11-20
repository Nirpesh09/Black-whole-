import { GAME_BRIEF_HANDOFF_KEY } from "@/lib/game-mode";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { motion, useReducedMotion, useInView, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  Lock,
  ArrowUpRight,
  ChevronDown,
  Gamepad2,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  TrendingUp,
  Trophy,
  PenLine,
} from "lucide-react";
import {
  createGameProject,
  listGames,
  publishGame,
  type GameRow,
  type MyGameRow,
} from "@/lib/games.functions";
import { useSubscription } from "@/hooks/useSubscription";
import { GamePlanWizard, type PlanResult } from "@/components/agent/GamePlanWizard";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/agent/games")({
  head: () => ({
    meta: [
      { title: "Game Builder — Black Whole" },
      {
        name: "description",
        content:
          "Build and play AI games with Black Whole. Describe your game, the AI builds it, publish and play instantly in your browser.",
      },
    ],
  }),
  component: GameBuilderPage,
});

const HERO_ART =
  "https://media.base44.com/images/public/6acbaa108bc5bade5c800e8c/3f6f328a1_generated_image.png";

const EXAMPLE_PROMPTS = [
  "Retro civilization",
  "Desert survival",
  "Medieval kingdom sim",
  "Neon drift racing",
  "Cozy island farm",
  "Vampire roguelike",
  "Space station horror",
  "Physics golf",
];

const BROWSE_CATEGORIES = [
  { label: "Arcade", emoji: "🕹️" },
  { label: "Adventure", emoji: "🧭" },
  { label: "RPG", emoji: "⚔️" },
  { label: "Platformer", emoji: "🏃" },
  { label: "Racing", emoji: "🏎️" },
  { label: "Action", emoji: "💥" },
  { label: "Shooter", emoji: "🎯" },
  { label: "Strategy", emoji: "♟️" },
];

const HOW_IT_WORKS = [
  {
    n: "01",
    title: "Start with a vision",
    text: "Describe the game you want to create, or try an example prompt to see the AI in action.",
  },
  {
    n: "02",
    title: "Iterate with AI",
    text: "Watch your vision transform into a full game in real time and iterate with feedback in chat.",
  },
  {
    n: "03",
    title: "Release your game",
    text: "Play it instantly in the browser, share the link with anyone, and show it off in the gallery.",
  },
];

const FAQS = [
  {
    q: "Who owns the game I build?",
    a: "You do. Everything the AI generates in your project is yours — play it, share it, remix it.",
  },
  {
    q: "Do I need to know how to code?",
    a: "No. Describe your game in plain words. The agent writes all the code and you watch it build live.",
  },
  {
    q: "Where do games run?",
    a: "In the browser. Every game is a self-contained page that runs instantly — no installs, no downloads.",
  },
  {
    q: "Can I keep improving my game?",
    a: "Yes. Your game is a normal Black Whole project — keep chatting with the agent to add levels, enemies, power-ups and polish.",
  },
];

const DEMO_GAMES: GameRow[] = [
  {
    id: "d1",
    thumbnail_url: "/game-art/vortex-runner.jpg",
    creator: "blackwhole",
    title: "Vortex Runner",
    genre: "Arcade",
    emoji: "🌀",
    gradient: "bg-zinc-800",
    plays: 0,
    featured: true,
    created_at: "",
  },
  {
    id: "d2",
    thumbnail_url: "/game-art/crystal-caverns.jpg",
    creator: "blackwhole",
    title: "Crystal Caverns",
    genre: "Adventure",
    emoji: "💎",
    gradient: "bg-zinc-800",
    plays: 0,
    featured: true,
    created_at: "",
  },
  {
    id: "d3",
    thumbnail_url: "/game-art/shadow-protocol.jpg",
    creator: "blackwhole",
    title: "Shadow Protocol",
    genre: "Shooter",
    emoji: "🎯",
    gradient: "bg-zinc-800",
    plays: 0,
    featured: true,
    created_at: "",
  },
  {
    id: "d4",
    thumbnail_url: "/game-art/neon-highway.jpg",
    creator: "blackwhole",
    title: "Neon Highway",
    genre: "Racing",
    emoji: "🏎️",
    gradient: "bg-zinc-800",
    plays: 0,
    featured: true,
    created_at: "",
  },
  {
    id: "d5",
    thumbnail_url: "/game-art/pixel-farm.jpg",
    creator: "blackwhole",
    title: "Pixel Farm",
    genre: "Cozy",
    emoji: "🌻",
    gradient: "bg-zinc-800",
    plays: 0,
    featured: true,
    created_at: "",
  },
  {
    id: "d6",
    creator: "blackwhole",
    title: "Deep Siege",
    genre: "Strategy",
    emoji: "♟️",
    gradient: "bg-zinc-800",
    plays: 0,
    featured: true,
    created_at: "",
  },
  {
    id: "d7",
    creator: "blackwhole",
    title: "Rogue Light",
    genre: "Roguelike",
    emoji: "🕯️",
    gradient: "bg-zinc-800",
    plays: 0,
    featured: true,
    created_at: "",
  },
  {
    id: "d8",
    creator: "blackwhole",
    title: "Star Salvage",
    genre: "Survival",
    emoji: "🚀",
    gradient: "bg-zinc-800",
    plays: 0,
    featured: true,
    created_at: "",
  },
  {
    id: "d9",
    creator: "blackwhole",
    title: "Orbit Kicker",
    genre: "Sports",
    emoji: "⚽",
    gradient: "bg-zinc-800",
    plays: 0,
    featured: false,
    created_at: "",
  },
  {
    id: "d10",
    creator: "blackwhole",
    title: "Dungeon of Echoes",
    genre: "RPG",
    emoji: "⚔️",
    gradient: "bg-zinc-800",
    plays: 0,
    featured: false,
    created_at: "",
  },
];

const marqueeCss = `
@keyframes bw-marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
.bw-marquee { animation: bw-marquee 28s linear infinite; }
@media (prefers-reduced-motion: reduce) { .bw-marquee { animation: none; } }
`;

/* ── Count-up stat ─────────────────────────────────────────────────────── */
function Stat({ label, value }: { label: string; value: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const start = performance.now();
    const dur = 1400;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value]);
  return (
    <div ref={ref} className="text-center">
      <p className="text-2xl font-bold tabular-nums text-white sm:text-3xl">{n.toLocaleString()}</p>
      <p className="mt-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">{label}</p>
    </div>
  );
}

/* ── Game card ─────────────────────────────────────────────────────────── */
function GameCard({ g, online }: { g: GameRow; online?: boolean }) {
  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 22 }}
      className="group overflow-hidden rounded-xl border border-white/[0.07] bg-[#181818] transition hover:border-white/20"
    >
      <Link to="/play/$gameId" params={{ gameId: g.id }} className="block">
        <div
          className={`relative flex aspect-[16/10] items-center justify-center bg-gradient-to-br ${g.gradient}`}
        >
          {g.thumbnail_url ? (
            <img
              src={g.thumbnail_url}
              alt={g.title}
              loading="lazy"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
              className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 group-hover:scale-[1.03]"
              onLoad={(e) => {
                e.currentTarget.style.opacity = "1";
              }}
            />
          ) : null}
          <span className="relative text-5xl drop-shadow-lg transition-transform duration-300 group-hover:scale-110">
            {g.emoji}
          </span>
          {online && (
            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-medium text-emerald-300 backdrop-blur">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> online
            </span>
          )}
          {g.plays > 0 ? (
            <span className="absolute bottom-2 right-2 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur">
              {g.plays.toLocaleString()} players
            </span>
          ) : (
            <span className="absolute bottom-2 right-2 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-medium text-emerald-300 backdrop-blur">
              New
            </span>
          )}
        </div>
        <div className="px-3 py-2.5">
          <p className="truncate text-[13px] font-semibold text-white">{g.title}</p>
          <p className="mt-0.5 truncate text-[11px] text-zinc-500">
            @{g.creator} · {g.genre}
          </p>
        </div>
      </Link>
    </motion.div>
  );
}

/* ── My game card: status, play link, publish toggle ────────────────────── */
function MyGameCard({ g, onChanged }: { g: MyGameRow; onChanged: () => void }) {
  const publishFn = useServerFn(publishGame);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const togglePublish = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await publishFn({ data: { gameId: g.id, published: !g.published } });
      onChanged();
    } catch (e) {
      setError(
        String((e as Error)?.message ?? e).includes("Build the game first")
          ? "Build the game first"
          : "Could not update — try again",
      );
    } finally {
      setBusy(false);
    }
  };

  const statusChip =
    g.status === "planning"
      ? { label: "Planning", cls: "bg-amber-400/10 text-amber-300 border-amber-400/20" }
      : g.status === "plan_ready"
        ? { label: "Plan ready", cls: "bg-sky-400/10 text-sky-300 border-sky-400/20" }
        : g.status === "building"
          ? { label: "Building…", cls: "bg-white/10 text-zinc-300 border-white/15" }
          : g.published
            ? {
                label: "Published",
                cls: "bg-emerald-400/10 text-emerald-300 border-emerald-400/20",
              }
            : { label: "Draft", cls: "bg-zinc-400/10 text-zinc-300 border-zinc-400/20" };

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 22 }}
      className="group overflow-hidden rounded-2xl border border-white/[0.07] bg-[#181818] transition hover:border-white/30 hover:shadow-xl hover:shadow-black/40"
    >
      {/* Cover art */}
      <Link
        to={g.project_id ? "/agent/games/build/$projectId" : "/play/$gameId"}
        params={g.project_id ? { projectId: g.project_id } : { gameId: g.id }}
        className="block"
      >
        <div
          className={`relative flex aspect-[16/9] items-center justify-center overflow-hidden bg-gradient-to-br ${g.gradient}`}
        >
          {g.thumbnail_url ? (
            <img
              src={g.thumbnail_url}
              alt={g.title}
              loading="lazy"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
              className="absolute inset-0 h-full w-full object-cover opacity-0 transition-all duration-500 group-hover:scale-[1.04]"
              onLoad={(e) => {
                e.currentTarget.style.opacity = "1";
              }}
            />
          ) : null}
          <span className="relative text-5xl drop-shadow-lg transition-transform duration-300 group-hover:scale-110">
            {g.emoji}
          </span>
          <span
            className={`absolute left-2.5 top-2.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold backdrop-blur ${statusChip.cls}`}
          >
            {statusChip.label}
          </span>
          {g.published && (
            <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-medium text-emerald-300 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Live
            </span>
          )}
        </div>
      </Link>

      {/* Meta + actions */}
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-white">{g.title}</p>
            <p className="mt-0.5 truncate text-[11.5px] text-zinc-500">
              {g.genre} · {g.plays.toLocaleString()} {g.plays === 1 ? "play" : "plays"}
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          {g.project_id || g.published ? (
            <>
              <Link
                to="/play/$gameId"
                params={{ gameId: g.id }}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-semibold text-black transition hover:bg-zinc-200"
              >
                <Play className="h-3 w-3" /> Play
              </Link>
              {g.project_id && (
                <Link
                  to="/agent/games/build/$projectId"
                  params={{ projectId: g.project_id }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-[12px] font-medium text-zinc-300 transition hover:border-white/30 hover:text-white"
                >
                  <PenLine className="h-3 w-3" /> Edit in studio
                </Link>
              )}
            </>
          ) : (
            <span className="text-[11.5px] text-zinc-600">
              Not built yet — open the studio to build it
            </span>
          )}
          <button
            onClick={togglePublish}
            disabled={busy || (!g.project_id && !g.published)}
            className="ml-auto rounded-full border border-white/15 px-3.5 py-1.5 text-[12px] font-medium text-zinc-300 transition hover:border-white/30 hover:text-white disabled:opacity-40"
          >
            {busy ? "…" : g.published ? "Unpublish" : "Publish"}
          </button>
        </div>
        {error && <p className="mt-2 text-[11px] text-rose-300">{error}</p>}
      </div>
    </motion.div>
  );
}

/* ── Page ──────────────────────────────────────────────────────────────── */
export function GameBuilderPage() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const listFn = useServerFn(listGames);
  const makeGame = useServerFn(createGameProject);

  const [games, setGames] = useState<GameRow[]>([]);
  const [stats, setStats] = useState({
    gamesBuilt: 0,
    creators: 0,
    minutesPlayed: 0,
    promptsSent: 0,
  });
  const [genre, setGenre] = useState("All");
  const [prompt, setPrompt] = useState("");
  useEffect(() => {
    try {
      const brief = sessionStorage.getItem(GAME_BRIEF_HANDOFF_KEY);
      if (brief) {
        sessionStorage.removeItem(GAME_BRIEF_HANDOFF_KEY);
        setPrompt(brief);
      }
    } catch {
      // The composer still accepts a brief when browser storage is unavailable.
    }
  }, []);
  const [genreChoice, setGenreChoice] = useState("Arcade");
  const [starting, setStarting] = useState(false);
  const [exampleIdx, setExampleIdx] = useState(0);
  const [trendTab, setTrendTab] = useState("New & Trending");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [wizard, setWizard] = useState<{ prompt: string; genre: string } | null>(null);
  const [myGames, setMyGames] = useState<MyGameRow[]>([]);
  const { user } = useAuth();
  const firstName = (
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email ||
    "there"
  ).split(/[\s@.]/)[0];

  useEffect(() => {
    listFn()
      .then((s) => {
        if (s.games?.length) {
          setGames(s.games);
          setStats(s.stats);
        } else {
          setGames(DEMO_GAMES);
          setStats({
            gamesBuilt: DEMO_GAMES.length,
            creators: 1,
            minutesPlayed: 0,
            promptsSent: DEMO_GAMES.length,
          });
        }
        setMyGames(s.myGames ?? []);
      })
      .catch(() => setGames(DEMO_GAMES));
  }, [listFn]);

  const refreshGames = () => {
    listFn()
      .then((s) => setMyGames(s.myGames ?? []))
      .catch(() => {});
  };

  const filtered = useMemo(
    () => (genre === "All" ? games : games.filter((g) => g.genre === genre)),
    [games, genre],
  );
  const featured = filtered.slice(0, 8);
  const staffPicks = filtered.slice(0, 6);
  const trending = [...filtered].reverse().slice(0, 14);

  const example = EXAMPLE_PROMPTS[exampleIdx % EXAMPLE_PROMPTS.length];
  const exampleThree = [0, 1, 2].map(
    (i) => EXAMPLE_PROMPTS[(exampleIdx + i) % EXAMPLE_PROMPTS.length],
  );

  /** Launch a game: opens the plan wizard first (skip → straight to build). */
  const startGame = (text?: string) => {
    const brief = (text ?? prompt).trim();
    if (!brief || starting) return;
    setWizard({ prompt: brief, genre: genreChoice });
  };

  /** Wizard finished (or skipped): fold the plan into the build brief and build. */
  const finishPlan = async (r: PlanResult) => {
    if (starting) return;
    const a = r.answers;
    setStarting(true);
    try {
      const enriched = [
        `Build a game: ${a.prompt}`,
        `Genre: ${a.genre}.`,
        a.art && a.art !== "You decide" ? `Art style: ${a.art}.` : "",
        a.world && a.world !== "You decide" ? `World/setting: ${a.world}.` : "",
        a.progression && a.progression !== "You decide" ? `Progression: ${a.progression}.` : "",
        a.feel && a.feel !== "You decide" ? `Overall feel: ${a.feel}.` : "",
        a.mode && a.mode !== "You decide" ? `Mode: ${a.mode}.` : "",
        "Requirements: single self-contained HTML file (inline CSS/JS, canvas or DOM based), runs instantly in the browser with no build step. Include a start screen with the game title, smooth 60fps gameplay, working controls (keyboard + touch), score or progress tracking, a win/lose state with restart, at least 3 distinct levels or escalating stages, and polished game-feel (screen shake, easing, particles). Make it genuinely fun for a few minutes.",
      ]
        .filter(Boolean)
        .join("\n");
      // Hand the agent the complete, detailed game plan — every wizard answer
      // plus the AI plan itself, so the build starts from the full picture
      // (frame by frame) without over-specifying the implementation.
      const planBrief = r.plan
        ? [
            r.plan.concept ? `\nGame concept: ${r.plan.concept}` : "",
            r.plan.mechanics?.length
              ? `\nCore mechanics: ${r.plan.mechanics
                  .map((m) => m.trim())
                  .filter(Boolean)
                  .join("; ")}.`
              : "",
            r.plan.artDirection ? `\nArt direction: ${r.plan.artDirection}` : "",
            r.plan.features?.length
              ? `\nKey features to include: ${r.plan.features
                  .map((f) => f.trim())
                  .filter(Boolean)
                  .join("; ")}.`
              : "",
          ]
            .filter(Boolean)
            .join("")
        : "";
      const project = (await makeGame({
        data: {
          prompt: enriched + planBrief,
          genre: a.genre,
          title: r.plan?.title,
          gameId: r.gameId,
          plan: r.plan
            ? {
                title: r.plan.title,
                concept: r.plan.concept,
                mechanics: r.plan.mechanics,
                artDirection: r.plan.artDirection,
                features: r.plan.features,
              }
            : undefined,
        },
      })) as { id: string };
      setWizard(null);
      navigate({
        to: "/agent/games/build/$projectId",
        params: { projectId: project.id },
        search: { fresh: true },
      });
    } catch (e) {
      setStarting(false);
      if (String((e as Error)?.message ?? e).includes("PRO_REQUIRED")) {
        navigate({ to: "/pricing" });
      } else {
        toast.error(
          e instanceof Error ? e.message : "Could not create the game. Please try again.",
        );
      }
    }
  };

  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const enterProps: any = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 24 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, margin: "-60px" },
        transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
      };

  // Pro gate: the Game Builder is a Pro/Premium feature. Normal (free)
  // users get a lock screen with an upgrade CTA instead of the portal.
  const { isPro, loading: subLoading } = useSubscription();
  if (subLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[#111111]">
        <Loader2 className="h-5 w-5 animate-spin text-zinc-500" />
      </div>
    );
  }
  if (!isPro) return <GameLockedScreen />;

  return (
    <div className="min-h-screen bg-[#111111] text-white">
      <style>{marqueeCss}</style>

      {/* ── Header ── */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#111111]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-6">
          <Link to="/dashboard" className="flex shrink-0 items-center gap-2">
            <Gamepad2 className="h-5 w-5 text-zinc-300" />
            <span className="text-sm font-bold uppercase tracking-wider">Game Builder</span>
          </Link>
          <nav className="mx-auto flex items-center gap-1 rounded-full border border-white/[0.07] bg-[#1a1a1a] px-1.5 py-1">
            <button
              onClick={() => scrollTo("play")}
              className="rounded-full px-4 py-1.5 text-[13px] font-medium transition hover:text-white"
              style={{ background: "#fff", color: "#000" }}
            >
              Play
            </button>
            <button
              onClick={() => scrollTo("create")}
              className="rounded-full px-4 py-1.5 text-[13px] font-medium text-zinc-400 transition hover:text-white"
            >
              Create
            </button>
          </nav>
          <Link
            to="/dashboard"
            className="shrink-0 text-[13px] text-zinc-400 transition hover:text-white"
          >
            Dashboard
          </Link>
        </div>
      </header>

      {wizard && (
        <GamePlanWizard
          prompt={wizard.prompt}
          genre={wizard.genre}
          userName={firstName}
          onCancel={() => setWizard(null)}
          onFinish={finishPlan}
        />
      )}

      <main className="mx-auto max-w-6xl px-6">
        {/* ── Create hero: full-bleed art + white prompt box ── */}
        <motion.section
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6 }}
          className="relative mt-6 overflow-hidden rounded-3xl border border-white/[0.08]"
        >
          <img
            src={HERO_ART}
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full scale-105 object-cover blur-[2px]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#111111]/55 via-[#111111]/70 to-[#111111]" />
          <div className="relative flex flex-col items-center px-6 py-20 text-center">
            <h1 className="max-w-xl text-3xl font-bold leading-tight sm:text-4xl">
              Create incredible games with AI
            </h1>
            <p className="mt-2 text-sm text-zinc-300">Turn ideas into games with AI</p>

            {/* White prompt box */}
            <div className="mt-8 w-full max-w-2xl rounded-2xl bg-white p-3 text-left shadow-2xl">
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    void startGame();
                  }
                }}
                rows={2}
                placeholder="Ask Black Whole to make a racing game with neon cars drifting…"
                className="w-full resize-none rounded-xl px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 outline-none"
              />
              <div className="mt-1.5 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-500">
                  <Plus className="h-4 w-4" />
                </span>
                <span className="text-[11px] text-zinc-400">
                  {genreChoice} · runs in the browser
                </span>
                <button
                  onClick={() => startGame()}
                  disabled={starting || !prompt.trim()}
                  className="ml-auto flex h-8 w-8 items-center justify-center rounded-full bg-black text-white transition hover:bg-zinc-800 disabled:opacity-40"
                  aria-label="Create game"
                >
                  {starting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Example prompts */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => setExampleIdx((i) => i + 1)}
                className="inline-flex items-center gap-1 text-[12px] text-zinc-400 transition hover:text-white"
              >
                Try an example prompt <RefreshCw className="h-3 w-3" />
              </button>
              {exampleThree.map((ex) => (
                <button
                  key={ex}
                  onClick={() => {
                    setPrompt(`Build me a ${ex.toLowerCase()} game`);
                    scrollTo("create");
                  }}
                  className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[12px] font-medium text-zinc-200 transition hover:border-white/40 hover:bg-white/10"
                >
                  {ex}
                </button>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
              {["Arcade", "Shooter", "Racing", "RPG", "Strategy", "Sports"].map((gn) => (
                <button
                  key={gn}
                  onClick={() => setGenreChoice(gn)}
                  className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition ${
                    genreChoice === gn
                      ? "bg-white text-black"
                      : "border border-white/10 bg-white/[0.04] text-zinc-400 hover:text-white"
                  }`}
                >
                  {gn}
                </button>
              ))}
            </div>
          </div>
        </motion.section>

        {/* ── Stats marquee ticker ── */}
        <section className="mt-8 overflow-hidden rounded-full border border-white/[0.07] bg-[#161616] py-2.5">
          <p className="mb-1.5 pl-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-600">
            Built on Black Whole today
          </p>
          <div className="flex w-max bw-marquee gap-8 pl-4">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex shrink-0 gap-8">
                {[
                  ["Games shipped", stats.gamesBuilt || games.length],
                  ["Assets generated", (stats.gamesBuilt || games.length) * 12],
                  ["New builders", stats.creators || 1],
                  ["Code generated", (stats.promptsSent || games.length) * 64],
                  ["Minutes played", stats.minutesPlayed],
                  ["Worlds created", stats.gamesBuilt || games.length],
                  ["Prompts sent", stats.promptsSent || games.length],
                ].map(([label, value]) => (
                  <span key={`${dup}-${label}`} className="flex items-center gap-2 text-[12px]">
                    <span className="text-zinc-500">{label}:</span>
                    <span className="font-semibold tabular-nums text-white">
                      {Number(value).toLocaleString()}
                    </span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </section>

        {/* ── Play: featured this week ── */}
        <section id="play" className="mt-12 scroll-mt-20">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold sm:text-xl">Featured games this week</h2>
            <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] text-zinc-500">
              <Search className="h-3 w-3" /> Search games
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {featured.map((g) => (
              <GameCard key={g.id} g={g} />
            ))}
          </div>
        </section>

        {/* ── Browse by category ── */}
        <section className="mt-10">
          <h3 className="text-sm font-semibold text-zinc-300">Browse by category</h3>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {BROWSE_CATEGORIES.map((c) => (
              <button
                key={c.label}
                onClick={() => setGenre(genre === c.label ? "All" : c.label)}
                className={`flex items-center gap-3 rounded-2xl border p-4 transition ${
                  genre === c.label
                    ? "border-white/30 bg-white/10"
                    : "border-white/[0.08] bg-[#181818] hover:border-white/25"
                }`}
              >
                <span className="text-2xl">{c.emoji}</span>
                <span className="text-[13px] font-semibold uppercase tracking-wide text-zinc-200">
                  {c.label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* ── Staff picks + top list ── */}
        <section className="mt-12 grid gap-6 lg:grid-cols-2">
          <div>
            <div className="flex items-center gap-2">
              <Play className="h-4 w-4 text-zinc-500" />
              <h3 className="text-sm font-semibold text-zinc-300">Staff picks</h3>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {staffPicks.map((g) => (
                <GameCard key={`p-${g.id}`} g={g} />
              ))}
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-zinc-300">Top games</h3>
            </div>
            <ol className="mt-4 divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.07] bg-[#161616]">
              {[...filtered].slice(0, 8).map((g, i) => (
                <li key={`top-${g.id}`} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-5 shrink-0 text-[12px] font-semibold tabular-nums text-zinc-500">
                    {i + 1}
                  </span>
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-lg ${g.gradient}`}
                  >
                    {g.emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-white">
                      {g.title}
                    </span>
                    <span className="block truncate text-[11px] text-zinc-500">
                      @{g.creator} · {g.genre}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-zinc-500">
                    {g.plays > 0 ? `${g.plays.toLocaleString()} players` : "New"}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── New & trending with tabs ── */}
        <section className="mt-12">
          <div className="flex flex-wrap items-center gap-2">
            {["New & Trending", "Top Games", "Top Rated", "New Releases"].map((t) => (
              <button
                key={t}
                onClick={() => setTrendTab(t)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition ${
                  trendTab === t
                    ? "bg-white text-black"
                    : "border border-white/10 bg-white/[0.04] text-zinc-400 hover:text-white"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {trending.map((g) => (
              <div
                key={`tr-${g.id}`}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/[0.07] bg-[#181818] p-3 transition hover:border-white/20"
              >
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-2xl ${g.gradient}`}
                >
                  {g.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-white">
                    {g.title}
                  </span>
                  <span className="mt-0.5 flex flex-wrap gap-1">
                    <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
                      Trending
                    </span>
                    <span className="truncate text-[10.5px] text-zinc-500">
                      @{g.creator} · {g.genre}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 text-[10.5px] text-zinc-500">Free</span>
              </div>
            ))}
          </div>
        </section>

        {/* ── CTA banner ── */}
        <motion.section {...enterProps} className="mt-12">
          <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-5 sm:flex-row">
            <p className="text-center text-[14px] font-medium text-zinc-100 sm:text-left">
              Sign up to create your own games — build by chatting with AI and publish straight to
              the gallery.
            </p>
            <button
              onClick={() => scrollTo("create")}
              className="shrink-0 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-zinc-200"
            >
              Create a game
            </button>
          </div>
        </motion.section>

        {/* ── Journey: prompt → assets → game ── */}
        <motion.section {...enterProps} className="mt-14">
          <div className="text-center">
            <h2 className="text-xl font-bold sm:text-2xl">
              From your first idea to published game.
            </h2>
            <p className="mt-1 text-sm text-zinc-500">Black Whole takes you the whole way.</p>
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-4">
            {[
              {
                tag: "Your prompt",
                label: "Starting idea",
                text: "Build me a top-down survival game where a lost tribe finds its way through a night that never ends",
              },
              {
                tag: "Your assets",
                label: "Characters & items",
                text: "The agent designs sprites, worlds and mechanics to match your brief",
              },
              {
                tag: "Your vision",
                label: "Watch it build",
                text: "Live activity cards show every step as the game comes together",
              },
              {
                tag: "Your game",
                label: "Play & publish",
                text: "Runs instantly in the browser and lands in the gallery",
              },
            ].map((s) => (
              <div key={s.tag} className="rounded-2xl border border-white/[0.07] bg-[#161616] p-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-300">
                  {s.tag}
                </p>
                <p className="mt-2 text-[14px] font-semibold text-white">{s.label}</p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-zinc-400">{s.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-col items-center gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              Available platforms
            </p>
            <div className="flex gap-2">
              {["Browser", "Web", "Black Whole"].map((p) => (
                <span
                  key={p}
                  className="rounded-full border border-white/15 bg-white/[0.05] px-4 py-1.5 text-[12px] font-medium text-zinc-200"
                >
                  {p}
                </span>
              ))}
            </div>
            <button
              onClick={() => scrollTo("create")}
              className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-zinc-200"
            >
              Start building <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </motion.section>

        {/* ── How it works ── */}
        <motion.section {...enterProps} className="mt-14">
          <h2 className="text-center text-xl font-bold sm:text-2xl">How Black Whole works</h2>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {HOW_IT_WORKS.map((s) => (
              <div key={s.n} className="rounded-2xl border border-white/[0.07] bg-[#161616] p-6">
                <p className="text-[11px] font-bold tabular-nums text-zinc-600">{s.n}</p>
                <p className="mt-2 text-[15px] font-semibold text-white">{s.title}</p>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-zinc-400">{s.text}</p>
              </div>
            ))}
          </div>
        </motion.section>

        {/* ── Create section (full form) ── */}
        <section id="create" className="mt-14 scroll-mt-20">
          <div className="rounded-3xl border border-white/[0.07] bg-gradient-to-b from-[#1a1a22] to-[#141418] p-6 sm:p-10">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-xl font-bold sm:text-2xl">
                Describe your game. The AI builds it.
              </h2>
              <p className="mt-2 text-sm text-zinc-400">
                A complete, playable browser game — start screen, levels, score, win/lose and
                restart — built by the agent and playable instantly.
              </p>
            </div>
            <div className="mx-auto mt-6 max-w-2xl">
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                placeholder="A neon platformer where a robot collects power cores while dodging drones…"
                className="w-full resize-none rounded-2xl border border-white/10 bg-[#111111] px-4 py-3.5 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-white/40"
              />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <p className="w-full text-[12px] text-zinc-500">
                  Try:{" "}
                  <button
                    onClick={() => setPrompt(`Build me a ${example.toLowerCase()} game`)}
                    className="font-medium text-zinc-300 underline"
                  >
                    {example}
                  </button>
                </p>
                <button
                  onClick={() => startGame()}
                  disabled={starting || !prompt.trim()}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-zinc-200 disabled:opacity-50"
                >
                  {starting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Building…
                    </>
                  ) : (
                    <>
                      <Gamepad2 className="h-4 w-4" /> Build game
                    </>
                  )}
                </button>
              </div>
              <p className="mt-3 text-[11.5px] text-zinc-600">
                Your game opens in the Game Builder studio — watch it build live, then play it in
                the preview. It appears in the gallery automatically.
              </p>
            </div>
          </div>
        </section>

        {/* ── FAQ ── */}
        <motion.section {...enterProps} className="mx-auto mt-14 max-w-2xl">
          <h2 className="text-center text-xl font-bold sm:text-2xl">Frequently asked questions</h2>
          <div className="mt-6 space-y-2">
            {FAQS.map((f, i) => (
              <div
                key={f.q}
                className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#161616]"
              >
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="flex w-full items-center gap-3 px-5 py-4 text-left"
                >
                  <span className="flex-1 text-[14px] font-medium text-white">{f.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-300 ${
                      openFaq === i ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {openFaq === i && (
                    <motion.div
                      initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <p className="px-5 pb-4 text-[13px] leading-relaxed text-zinc-400">{f.a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </motion.section>

        {/* ── Your games: professional gallery at the bottom of the Game World ── */}
        <motion.section {...enterProps} id="your-games" className="mt-14 scroll-mt-20">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold sm:text-xl">Your games</h2>
              <p className="mt-1 text-[12.5px] text-zinc-500">
                Every game you plan, build or publish lives here — never mixed into your website
                projects.
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] text-zinc-400">
              {myGames.length} {myGames.length === 1 ? "game" : "games"}
            </span>
          </div>
          {myGames.length > 0 ? (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {myGames.map((m) => (
                <MyGameCard key={m.id} g={m} onChanged={refreshGames} />
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-12 text-center">
              <Gamepad2 className="mx-auto h-8 w-8 text-zinc-600" />
              <p className="mt-3 text-[14px] font-semibold text-zinc-200">No games yet</p>
              <p className="mx-auto mt-1 max-w-sm text-[12.5px] leading-relaxed text-zinc-500">
                Describe a game at the top of this page — the agent plans it with you, then builds
                it live in the Game Builder studio. It appears right here with its cover art.
              </p>
              <button
                onClick={() => scrollTo("create")}
                className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-zinc-200"
              >
                <Plus className="h-4 w-4" /> Create your first game
              </button>
            </div>
          )}
        </motion.section>

        {/* ── Big footer stats ── */}
        <motion.section
          {...enterProps}
          className="mt-14 rounded-3xl border border-white/[0.07] bg-[#161616] px-6 py-10 text-center"
        >
          <p className="text-lg font-bold">
            Black Whole is where the world builds and plays AI games.
          </p>
          <div className="mx-auto mt-6 grid max-w-2xl grid-cols-2 gap-6 sm:grid-cols-4">
            <Stat label="Games built" value={Math.max(stats.gamesBuilt, games.length)} />
            <Stat label="Creators" value={Math.max(stats.creators, 1)} />
            <Stat label="Minutes played" value={stats.minutesPlayed} />
            <Stat label="Countries" value={1} />
          </div>
          <div className="mx-auto mt-8 grid max-w-2xl gap-4 text-left sm:grid-cols-2">
            <p className="text-[12.5px] leading-relaxed text-zinc-400">
              For players, Black Whole is home to games you can play instantly in your browser —
              with new ones arriving every day.
            </p>
            <p className="text-[12.5px] leading-relaxed text-zinc-400">
              For creators, Black Whole is the place to make your own game. Describe it, watch the
              AI build it live, then publish it to the gallery.
            </p>
          </div>
        </motion.section>

        {/* ── Footer ── */}
        <footer className="mt-14 border-t border-white/[0.06] py-10 text-center">
          <p className="text-sm font-semibold text-zinc-300">
            Black Whole is where the world builds and plays AI games.
          </p>
          <p className="mt-2 text-[12px] text-zinc-600">
            Built with Black Whole Agent · Games run instantly in your browser
          </p>
        </footer>
      </main>
    </div>
  );
}

/* ── Pro lock screen for free users ─────────────────────────────────────── */
function GameLockedScreen() {
  return (
    <div className="relative flex min-h-[70vh] items-center justify-center overflow-hidden bg-[#111111] px-6">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <img
          src={HERO_ART}
          alt=""
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-md"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#111111]/60 to-[#111111]" />
      </div>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative z-10 mx-auto max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center backdrop-blur-xl"
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-amber-300/30 bg-amber-400/10">
          <Lock className="h-7 w-7 text-amber-300" />
        </div>
        <h2 className="mt-5 text-xl font-bold">Game Builder is a Pro feature</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-zinc-400">
          Build and publish AI games with the Game Builder. Upgrade to{" "}
          <span className="font-semibold text-white">Pro ($9/mo)</span> or{" "}
          <span className="font-semibold text-white">Premium ($14/mo)</span> to unlock it — the plan
          wizard, live building and the game gallery.
        </p>
        <Link
          to="/pricing"
          className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-zinc-200"
        >
          <ArrowRight className="h-4 w-4" /> Upgrade to unlock
        </Link>
        <div className="mt-3">
          <Link
            to="/dashboard"
            className="text-[12px] text-zinc-500 underline underline-offset-4 hover:text-zinc-300"
          >
            Back to dashboard
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
