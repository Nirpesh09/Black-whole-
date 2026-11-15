/**
 * Public play page — the tesana-style destination for a game.
 * Published games are playable by anyone; drafts are visible only to
 * their owner. The built project's HTML runs in a sandboxed iframe with
 * a play counter and a "build your own game" CTA.
 */

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { createServerFn, useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { Gamepad2, Play, Sparkles, Eye, Globe } from "lucide-react";
import { getGame, incrementGamePlays, type PlayableGame } from "@/lib/games.functions";
import { WarpWordmark } from "@/components/WarpLogo";

export const Route = createFileRoute("/play/$gameId")({
  head: () => ({
    meta: [
      // The game itself runs in a sandboxed iframe, so this page is a thin
      // shell with almost no indexable text. Keep it out of the index.
      { name: "robots", content: "noindex, follow" },
    ],
  }),
  component: PlayGamePage,
});

function PlayGamePage() {
  const { gameId } = Route.useParams();
  const navigate = useNavigate();
  const loadGame = useServerFn(getGame);
  const countPlay = useServerFn(incrementGamePlays);
  const [game, setGame] = useState<PlayableGame | null | "loading">("loading");
  const [started, setStarted] = useState(false);
  const countedRef = useRef(false);

  useEffect(() => {
    loadGame({ data: { gameId } })
      .then((r) => setGame(r.game))
      .catch(() => setGame(null));
  }, [gameId, loadGame]);

  const title = useMemo(() => {
    if (game === "loading") return "Loading…";
    return game?.title ?? "Game not found";
  }, [game]);

  // Count one play when the player actually starts (owner or public).
  useEffect(() => {
    if (started && !countedRef.current) {
      countedRef.current = true;
      countPlay({ data: { gameId } }).catch(() => {});
    }
  }, [started, countPlay, gameId]);

  if (game === "loading") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0c0c0c] text-zinc-500">
        <Sparkles className="h-5 w-5 animate-pulse" />
      </main>
    );
  }

  if (!game) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0c0c0] px-6 text-center text-white">
        <WarpWordmark />
        <h1 className="mt-4 text-2xl font-bold">Game not found</h1>
        <p className="max-w-sm text-sm text-zinc-400">
          This game doesn't exist, or it isn't published yet. Builds that are still in the
          workshop stay private until their creator publishes them.
        </p>
        <Link
          to="/" onClick={(e) => { if (typeof window !== 'undefined' && window.history.length > 1) { e.preventDefault(); window.history.back(); } }}
          className="mt-4 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-zinc-200"
        >
          Back to Black Whole
        </Link>
      </main>
    );
  }

  const statusLabel =
    game.status === "planning"
      ? "Planning"
      : game.status === "plan_ready"
        ? "Plan ready"
        : game.status === "building"
          ? "Building…"
          : game.published
            ? "Published"
            : "Draft";

  return (
    <main className="min-h-screen bg-[#0c0c0c] text-white">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <Link to="/">
          <WarpWordmark />
        </Link>
        <button
          onClick={() => navigate({ to: "/dashboard" })}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10"
        >
          <Gamepad2 className="h-3.5 w-3.5" /> Build your own game
        </button>
      </header>

      <div className="mx-auto max-w-5xl px-6 pb-16">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-3xl">{game.emoji}</span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold sm:text-3xl">{game.title}</h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-zinc-400">
              <span>@{game.creator}</span>
              <span>·</span>
              <span>{game.genre}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Eye className="h-3 w-3" /> {game.plays} {game.plays === 1 ? "play" : "plays"}
              </span>
              <span>·</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  game.published
                    ? "bg-emerald-400/10 text-emerald-300"
                    : "bg-amber-400/10 text-amber-300"
                }`}
              >
                {game.published && <Globe className="h-2.5 w-2.5" />} {statusLabel}
              </span>
            </p>
          </div>
        </div>

        {/* The game itself */}
        <div className="mt-6 overflow-hidden rounded-3xl border border-white/10 bg-[#141416]">
          {game.hasBuild ? (
            started ? (
              <iframe
                title={game.title}
                srcDoc={game.html ?? ""}
                // No allow-same-origin: the framed game is AI-generated HTML, so
                // it must stay a unique opaque origin and never read the parent
                // page, localStorage or session tokens. Pointer lock works
                // without same-origin.
                sandbox="allow-scripts allow-pointer-lock"
                className="h-[70vh] w-full"
              />
            ) : (
              <button
                onClick={() => setStarted(true)}
                className="relative flex h-[70vh] w-full items-center justify-center bg-black"
              >
                <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-black shadow-[0_0_60px_rgba(255,255,255,0.35)] transition hover:scale-105">
                  <Play className="h-8 w-8 translate-x-0.5" />
                </span>
              </button>
            )
          ) : (
            <div className="flex h-[50vh] flex-col items-center justify-center gap-3 px-6 text-center">
              {game.plan ? (
                <>
                  <p className="text-sm font-semibold text-zinc-300">{game.plan.concept}</p>
                  <ul className="max-w-md space-y-1 text-[12.5px] text-zinc-400">
                    {(game.plan.features ?? []).slice(0, 4).map((f) => (
                      <li key={f}>• {f}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="text-sm text-zinc-400">
                  This game is being forged by the Black Whole AI agent.
                </p>
              )}
              <p className="text-[11px] uppercase tracking-[0.18em] text-zinc-600">
                Coming to the arcade soon
              </p>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-[13px] text-zinc-500">
          Built with Black Whole's AI Game Builder —{" "}
          <Link to="/dashboard" className="font-semibold text-white hover:text-zinc-200">
            describe a game and watch it build itself
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
