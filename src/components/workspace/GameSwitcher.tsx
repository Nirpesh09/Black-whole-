import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Gamepad2, Plus } from "lucide-react";
import { listGames, type MyGameRow } from "@/lib/games.functions";
import { useServerFn } from "@tanstack/react-start";

/**
 * Game-only project switcher for the Game Builder studio.
 *
 * The normal ProjectSwitcher lists website projects — inside the game studio
 * that reads as "games and sites are the same thing" and lets a game session
 * wander into unrelated site workspaces. This switcher lists ONLY the user's
 * games, so a game build always stays inside the Game World.
 */
export function GameSwitcher({ projectId }: { projectId: string }) {
  const listFn = useServerFn(listGames);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const gamesQ = useQuery({
    queryKey: ["games"],
    queryFn: () => listFn(),
    staleTime: 15_000,
  });

  const myGames = ((gamesQ.data?.myGames ?? []) as MyGameRow[]).filter((g) => g.project_id);
  const current = myGames.find((g) => g.project_id === projectId);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const statusColor = (g: MyGameRow) =>
    g.published
      ? "bg-emerald-400"
      : g.status === "building"
        ? "bg-violet-400 animate-pulse"
        : g.status === "planning" || g.status === "plan_ready"
          ? "bg-amber-400"
          : "bg-zinc-500";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex max-w-[46vw] items-center gap-2 rounded-lg border border-violet-500/30 bg-violet-950/40 px-2.5 py-1.5 text-left transition hover:border-violet-400/50 sm:max-w-xs"
      >
        <Gamepad2 className="h-3.5 w-3.5 shrink-0 text-violet-300" />
        <span className="truncate text-xs font-semibold text-zinc-100">
          {current?.title || "Game studio"}
        </span>
        <ChevronDown
          className={`h-3 w-3 shrink-0 text-zinc-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 z-[90] mt-2 w-64 overflow-hidden rounded-xl border border-white/10 bg-[#161616] shadow-2xl shadow-black/60"
          >
            <p className="border-b border-white/[0.06] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Your games
            </p>
            <div className="max-h-64 overflow-y-auto">
              {myGames.map((g) => (
                <Link
                  key={g.id}
                  to="/agent/games/build/$projectId"
                  params={{ projectId: g.project_id as string }}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 transition hover:bg-white/[0.06] ${
                    g.project_id === projectId ? "bg-violet-500/10" : ""
                  }`}
                >
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusColor(g)}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-zinc-100">
                      {g.title}
                    </span>
                    <span className="block truncate text-[10px] text-zinc-500">{g.genre}</span>
                  </span>
                  {g.published && (
                    <span className="shrink-0 rounded-full bg-emerald-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                      Live
                    </span>
                  )}
                </Link>
              ))}
              {myGames.length === 0 && (
                <p className="px-3 py-3 text-xs text-zinc-500">No games yet.</p>
              )}
            </div>
            <Link
              to="/agent/games"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 border-t border-white/[0.06] px-3 py-2.5 text-xs font-medium text-violet-300 transition hover:bg-white/[0.06]"
            >
              <Plus className="h-3.5 w-3.5" /> New game
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
