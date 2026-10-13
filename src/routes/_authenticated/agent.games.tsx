import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { motion, useReducedMotion, useInView } from "framer-motion";
import { ArrowUpRight, Gamepad2, Loader2, Play, Search, TrendingUp, Trophy } from "lucide-react";
import { createGameProject, listGames, type GameRow } from "@/lib/games.functions";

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

const GENRES = [
  "All",
  "Arcade",
  "Adventure",
  "Shooter",
  "Racing",
  "Cozy",
  "Strategy",
  "Roguelike",
  "Survival",
  "Sports",
  "RPG",
];

const DEMO_GAMES: GameRow[] = [
  { id: "d1", creator: "blackwhole", title: "Vortex Runner", genre: "Arcade", emoji: "🌀", gradient: "from-violet-500 to-fuchsia-500", plays: 0, featured: true, created_at: "" },
  { id: "d2", creator: "blackwhole", title: "Crystal Caverns", genre: "Adventure", emoji: "💎", gradient: "from-teal-500 to-cyan-500", plays: 0, featured: true, created_at: "" },
  { id: "d3", creator: "blackwhole", title: "Shadow Protocol", genre: "Shooter", emoji: "🎯", gradient: "from-rose-500 to-red-700", plays: 0, featured: true, created_at: "" },
  { id: "d4", creator: "blackwhole", title: "Neon Highway", genre: "Racing", emoji: "🏎️", gradient: "from-fuchsia-500 to-pink-600", plays: 0, featured: true, created_at: "" },
  { id: "d5", creator: "blackwhole", title: "Pixel Farm", genre: "Cozy", emoji: "🌻", gradient: "from-lime-500 to-green-600", plays: 0, featured: false, created_at: "" },
  { id: "d6", creator: "blackwhole", title: "Deep Siege", genre: "Strategy", emoji: "♟️", gradient: "from-sky-500 to-blue-700", plays: 0, featured: false, created_at: "" },
  { id: "d7", creator: "blackwhole", title: "Rogue Light", genre: "Roguelike", emoji: "🕯️", gradient: "from-amber-500 to-orange-600", plays: 0, featured: false, created_at: "" },
  { id: "d8", creator: "blackwhole", title: "Star Salvage", genre: "Survival", emoji: "🚀", gradient: "from-indigo-500 to-violet-700", plays: 0, featured: false, created_at: "" },
  { id: "d9", creator: "blackwhole", title: "Orbit Kicker", genre: "Sports", emoji: "⚽", gradient: "from-emerald-500 to-teal-600", plays: 0, featured: false, created_at: "" },
  { id: "d10", creator: "blackwhole", title: "Dungeon of Echoes", genre: "RPG", emoji: "⚔️", gradient: "from-purple-500 to-indigo-700", plays: 0, featured: false, created_at: "" },
];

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
      <p className="text-2xl font-bold tabular-nums text-white sm:text-3xl">
        {n.toLocaleString()}
      </p>
      <p className="mt-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
        {label}
      </p>
    </div>
  );
}

/* ── Game card ─────────────────────────────────────────────────────────── */
function GameCard({ g }: { g: GameRow }) {
  return (
    <div className="group cursor-pointer overflow-hidden rounded-xl border border-white/[0.07] bg-[#181818] transition hover:border-white/20">
      <div
        className={`relative flex aspect-[16/10] items-center justify-center bg-gradient-to-br ${g.gradient}`}
      >
        <span className="text-5xl drop-shadow-lg transition-transform duration-300 group-hover:scale-110">
          {g.emoji}
        </span>
        {g.plays > 0 && (
          <span className="absolute bottom-2 right-2 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur">
            {g.plays.toLocaleString()} players
          </span>
        )}
        {g.plays === 0 && (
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
    </div>
  );
}

/* ── Page ──────────────────────────────────────────────────────────────── */
function GameBuilderPage() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const listFn = useServerFn(listGames);
  const makeGame = useServerFn(createGameProject);

  const [games, setGames] = useState<GameRow[]>([]);
  const [stats, setStats] = useState({ gamesBuilt: 0, creators: 0, minutesPlayed: 0, promptsSent: 0 });
  const [genre, setGenre] = useState("All");
  const [prompt, setPrompt] = useState("");
  const [genreChoice, setGenreChoice] = useState("Arcade");
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    listFn()
      .then((s) => {
        if (s.games?.length) {
          setGames(s.games);
          setStats(s.stats);
        } else {
          setGames(DEMO_GAMES);
          setStats({ gamesBuilt: DEMO_GAMES.length, creators: 1, minutesPlayed: 0, promptsSent: DEMO_GAMES.length });
        }
      })
      .catch(() => setGames(DEMO_GAMES));
  }, [listFn]);

  const filtered = useMemo(
    () => (genre === "All" ? games : games.filter((g) => g.genre === genre)),
    [games, genre],
  );
  const featured = filtered.slice(0, 8);
  const trending = [...filtered].slice(0, 6);
  const top = [...filtered].slice(0, 10);

  const startGame = async () => {
    const brief = prompt.trim();
    if (!brief || starting) return;
    setStarting(true);
    try {
      const project = (await makeGame({
        data: { prompt: brief, genre: genreChoice },
      })) as { id: string };
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: true },
      });
    } catch {
      setStarting(false);
    }
  };

  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="min-h-screen bg-[#111111] text-white">
      {/* ── Header ── */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#111111]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-6">
          <Link to="/dashboard" className="flex shrink-0 items-center gap-2">
            <Gamepad2 className="h-5 w-5 text-violet-400" />
            <span className="text-sm font-bold uppercase tracking-wider">Game Builder</span>
          </Link>
          <nav className="mx-auto flex items-center gap-1 rounded-full border border-white/[0.07] bg-[#1a1a1a] px-1.5 py-1">
            <button
              onClick={() => scrollTo("play")}
              className={`rounded-full px-4 py-1.5 text-[13px] font-medium transition ${
                true ? "bg-white text-black" : "text-zinc-400 hover:text-white"
              }`}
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

      <main className="mx-auto max-w-6xl px-6">
        {/* ── Hero banner card ── */}
        <motion.section
          initial={reduceMotion ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="relative mt-6 overflow-hidden rounded-3xl border border-white/[0.08]"
        >
          <img
            src={HERO_ART}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            aria-hidden
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#111111] via-[#111111]/60 to-[#111111]/20" />
          <div className="relative flex flex-col items-center px-6 py-16 text-center sm:py-20">
            <p className="text-sm font-bold uppercase tracking-[0.25em] text-white/90">
              Black Whole AI
            </p>
            <h1 className="mt-3 max-w-2xl text-2xl font-bold leading-tight sm:text-4xl">
              The world's most powerful AI to build and publish AI games
            </h1>
            <button
              onClick={() => scrollTo("create")}
              className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-zinc-200"
            >
              Build with Black Whole AI <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </motion.section>

        {/* ── Headline ── */}
        <section id="play" className="mt-12 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">Play free games & create with AI</h2>
          <p className="mt-2 text-sm text-zinc-500">
            Free browser games · Unlimited AI games · Create games with AI
          </p>
        </section>

        {/* ── Featured grid ── */}
        <section className="mt-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Play className="h-4 w-4 text-zinc-500" />
              <h3 className="text-sm font-semibold text-zinc-300">Featured games</h3>
            </div>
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

        {/* ── Stats strip ── */}
        <section className="mt-12 grid grid-cols-2 gap-6 rounded-2xl border border-white/[0.07] bg-[#161616] px-6 py-7 sm:grid-cols-4">
          <Stat label="Games built" value={Math.max(stats.gamesBuilt, games.length)} />
          <Stat label="Creators" value={Math.max(stats.creators, 1)} />
          <Stat label="Minutes played" value={stats.minutesPlayed} />
          <Stat label="Prompts sent" value={Math.max(stats.promptsSent, games.length)} />
        </section>

        {/* ── Trending ── */}
        <section className="mt-12">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-zinc-500" />
            <h3 className="text-sm font-semibold text-zinc-300">Trending this week</h3>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {trending.map((g) => (
              <GameCard key={`t-${g.id}`} g={g} />
            ))}
          </div>
        </section>

        {/* ── Top games list ── */}
        <section className="mt-12 grid gap-6 lg:grid-cols-2">
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-zinc-300">Explore top games</h3>
            </div>
            <ol className="mt-4 divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.07] bg-[#161616]">
              {top.map((g, i) => (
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
                </li>
              ))}
            </ol>
          </div>

          {/* ── Genres ── */}
          <div>
            <h3 className="text-sm font-semibold text-zinc-300">Amazing games in all genres.</h3>
            <p className="mt-1 text-[13px] text-zinc-500">
              FPS, Adventure, Strategy, Roguelike & more.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {GENRES.map((gn) => (
                <button
                  key={gn}
                  onClick={() => setGenre(gn)}
                  className={`rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition ${
                    genre === gn
                      ? "border-white bg-white text-black"
                      : "border-white/10 bg-white/[0.04] text-zinc-400 hover:border-white/25 hover:text-white"
                  }`}
                >
                  {gn}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[12px] text-zinc-600">
              {filtered.length} game{filtered.length === 1 ? "" : "s"} in {genre === "All" ? "the gallery" : genre}
            </p>
          </div>
        </section>

        {/* ── Create ── */}
        <section id="create" className="mt-14 scroll-mt-20">
          <div className="rounded-3xl border border-white/[0.07] bg-gradient-to-b from-[#1a1a22] to-[#141418] p-6 sm:p-10">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-xl font-bold sm:text-2xl">Describe your game. The AI builds it.</h2>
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
                className="w-full resize-none rounded-2xl border border-white/10 bg-[#111111] px-4 py-3.5 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-violet-400/60"
              />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {["Arcade", "Shooter", "Racing", "RPG", "Strategy", "Sports"].map((gn) => (
                  <button
                    key={gn}
                    onClick={() => setGenreChoice(gn)}
                    className={`rounded-full border px-3 py-1.5 text-[12px] font-medium transition ${
                      genreChoice === gn
                        ? "border-violet-400 bg-violet-500/20 text-violet-200"
                        : "border-white/10 bg-white/[0.04] text-zinc-400 hover:text-white"
                    }`}
                  >
                    {gn}
                  </button>
                ))}
                <button
                  onClick={() => void startGame()}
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
                Your game opens in the workspace builder — watch it build live, then play it in the
                preview. It appears in the gallery automatically.
              </p>
            </div>
          </div>
        </section>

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
