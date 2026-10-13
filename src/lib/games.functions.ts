/**
 * Game Builder server functions: list the games gallery, and turn a prompt
 * into a real game project (reusing the site build pipeline — the agent
 * gets a game-engineered brief) plus a gallery entry.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type GameRow = {
  id: string;
  creator: string;
  title: string;
  genre: string;
  emoji: string;
  gradient: string;
  plays: number;
  featured: boolean;
  created_at: string;
};

export type GamesSnapshot = {
  games: GameRow[];
  stats: { gamesBuilt: number; creators: number; minutesPlayed: number; promptsSent: number };
};

const FALLBACK: GamesSnapshot = {
  games: [],
  stats: { gamesBuilt: 0, creators: 0, minutesPlayed: 0, promptsSent: 0 },
};

export const listGames = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    try {
      const { data } = await supabaseAdmin
        .from("games")
        .select("id, creator, title, genre, emoji, gradient, plays, featured, created_at")
        .order("created_at", { ascending: false })
        .limit(100);
      const games = (data ?? []) as GameRow[];
      const creators = new Set(games.map((g) => g.creator)).size;
      return {
        games,
        stats: {
          gamesBuilt: games.length,
          creators,
          minutesPlayed: games.reduce((n, g) => n + (g.plays || 0), 0),
          promptsSent: games.length,
        },
      } satisfies GamesSnapshot;
    } catch {
      return FALLBACK;
    }
  });

const createSchema = z.object({
  prompt: z.string().min(3).max(3000),
  genre: z.string().max(40).optional(),
  title: z.string().max(80).optional(),
});

/** The game brief the agent receives: a complete, playable browser game. */
export function gameBrief(prompt: string, genre?: string): string {
  return [
    `Build a complete, playable browser game: ${prompt.trim()}.`,
    genre ? `Genre: ${genre}.` : "",
    `Requirements: single self-contained HTML file (inline CSS/JS, canvas or DOM based), runs instantly in the browser with no build step.`,
    `Include: a start screen with the game title, smooth 60fps gameplay, working controls (keyboard + touch where sensible), score or progress tracking, a win/lose state with restart, simple but polished visuals with particle or transition effects, and sound-free but game-feel (screen shake, easing) where it fits.`,
    `Make it genuinely fun to play for at least a few minutes. Balance difficulty, add at least 3 distinct levels or escalating stages, and polish the game-over experience.`,
  ]
    .filter(Boolean)
    .join("\n");
}

export const createGameProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => createSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const brief = gameBrief(data.prompt, data.genre);
    const title = (data.title?.trim() || data.prompt.trim()).slice(0, 80);

    const { data: project, error } = await supabase
      .from("projects")
      .insert({ user_id: userId, prompt: brief, name: title, status: "draft" })
      .select()
      .single();
    if (error) throw new Error(error.message);

    await supabase
      .from("messages")
      .insert({ project_id: project.id, user_id: userId, role: "user", content: brief });

    // Gallery entry so the game appears in the Game Builder.
    try {
      await supabase.from("games").insert({
        user_id: userId,
        project_id: project.id,
        creator: "you",
        title: title.slice(0, 60) || "Untitled game",
        genre: data.genre?.trim() || "Arcade",
        emoji: "🎮",
        gradient: "from-violet-500 to-fuchsia-500",
        prompt: data.prompt,
      });
    } catch {
      /* gallery is best-effort — the project itself is what matters */
    }

    return project;
  });
