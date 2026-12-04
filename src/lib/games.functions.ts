/**
 * Game Builder server functions: list the games gallery, and turn a prompt
 * into a real game project (reusing the site build pipeline — the agent
 * gets a game-engineered brief) plus a gallery entry.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getRequest, getRequestHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";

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
  thumbnail_url?: string | null;
};

export type MyGameRow = {
  id: string;
  title: string;
  genre: string;
  emoji: string;
  gradient: string;
  plays: number;
  status: string;
  published: boolean;
  project_id: string | null;
  created_at: string;
  thumbnail_url?: string | null;
};

export type GamesSnapshot = {
  games: GameRow[];
  myGames: MyGameRow[];
  stats: { gamesBuilt: number; creators: number; minutesPlayed: number; promptsSent: number };
};

const FALLBACK: GamesSnapshot = {
  games: [],
  myGames: [],
  stats: { gamesBuilt: 0, creators: 0, minutesPlayed: 0, promptsSent: 0 },
};

export const listGames = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    try {
      const { data } = await supabaseAdmin
        .from("games")
        .select("id, creator, title, genre, emoji, gradient, plays, featured, created_at, thumbnail_url")
        .eq("published", true)
        .order("created_at", { ascending: false })
        .limit(100);
      const games = (data ?? []) as GameRow[];
      const creators = new Set(games.map((g) => g.creator)).size;

      // The signed-in user's own games (plans, builds, published).
      const { userId } = context;
      let myGames: MyGameRow[] = [];
      if (userId) {
        const { data: mine } = await supabaseAdmin
          .from("games")
          .select("id, title, genre, emoji, gradient, plays, status, published, project_id, created_at, thumbnail_url")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(24);
        myGames = (mine ?? []) as MyGameRow[];
      }

      return {
        games,
        myGames,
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
  /** When the game was planned in the wizard first, link the build to it. */
  gameId: z.string().uuid().optional(),
  /** The finalized plan (from finalizePlan) — folded into the brief. */
  plan: z
    .object({
      title: z.string().max(80).optional(),
      concept: z.string().max(1200).optional(),
      mechanics: z.array(z.string().max(300)).max(12).optional(),
      artDirection: z.string().max(600).optional(),
      features: z.array(z.string().max(300)).max(12).optional(),
    })
    .optional(),
});

/** The game brief the agent receives: a complete, playable browser game. */
export function gameBrief(prompt: string, genre?: string): string {
  return [
    `Build a complete, playable browser game: ${prompt.trim()}.`,
    genre ? `Genre: ${genre}.` : "",
    `Requirements: single self-contained HTML file (inline CSS/JS, canvas or DOM based), runs instantly in the browser with no build step.`,
    `Include: a start screen with the game title, smooth 60fps gameplay, working controls (keyboard + touch where sensible), score or progress tracking, a win/lose state with restart, simple but polished visuals with particle or transition effects, procedural Web Audio sound effects with a mute toggle, and game-feel (screen shake, easing) where it fits.`,
    `Make it genuinely fun to play for at least a few minutes. Balance difficulty, add at least 3 distinct levels or escalating stages, and polish the game-over experience.`,
  ]
    .filter(Boolean)
    .join("\n");
}


/* ── Game cover art (NVIDIA NIM image gen, best-effort) ─────────────────── */

/**
 * Generates AI cover art for a game and stores it in the public avatars
 * bucket under game-thumbs/<gameId>.jpg, updating games.thumbnail_url.
 * Best-effort: any failure just leaves the gradient art in place.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function generateGameThumbnail(supabaseAdmin: any, gameId: string, title: string, concept: string): Promise<void> {
  try {
    const { callNvidiaImage } = await import("@/lib/ai-gateway.server");
    const buf = await callNvidiaImage({
      prompt: [
        "Stylized video game cover art, dramatic rim lighting, vivid cinematic colors, painterly, no text, no logos, no watermark.",
        `Game title (for mood only, do not render text): "${title}".`,
        concept ? `Concept: ${concept}.` : "Genre scene with a striking central subject.",
        "Clean 16:9 composition that reads clearly at thumbnail size.",
      ].join(" "),
    });
    if (!buf?.length) return;
    // Provider bytes are untrusted input too: verify they are really a
    // raster image (and cap the size) before storing them, so a
    // misbehaving provider response can never land an HTML/SVG/script
    // file in the public bucket under an image content type. The stored
    // extension and content type come from the sniffed type.
    const { validateImageBytes } = await import("@/lib/upload-validation.server");
    const checked = validateImageBytes(new Uint8Array(buf), { maxBytes: 10 * 1024 * 1024 });
    if (!checked.ok) return;
    const path = `game-thumbs/${gameId}.${checked.ext}`;
    const { error: upErr } = await supabaseAdmin.storage
      .from("avatars")
      .upload(path, buf, { contentType: checked.mime, upsert: true });
    if (upErr) throw upErr;
    const { data: urlData } = supabaseAdmin.storage.from("avatars").getPublicUrl(path);
    if (urlData?.publicUrl) {
      await supabaseAdmin.from("games").update({ thumbnail_url: urlData.publicUrl }).eq("id", gameId);
    }
  } catch (e) {
    console.error("[games] thumbnail skipped:", e);
  }
}

export const createGameProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => createSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Pro-gate: building games is a paid feature (planning is free).
    // Security (2026-12-03): the old gate treated ANY active subscription
    // as paid (`status === "active"` alone) and treated a `plan === "pro"`
    // row as paid without checking status, so past-due / canceled Pro
    // users could still build paid games. A paid plan now requires BOTH
    // a paid plan name AND a live status, read ONLY from `subscriptions`
    // — the same source as resolveUserPlan everywhere else.
    // Security (critical, 2026-12-03): the previous code fell back to
    // `profiles.plan` when the user had no subscription row at all. That
    // column was client-writable before the plan-freeze migration, and
    // the freeze has not been verified as applied live — so any user
    // without a subscription row could set plan='pro' from devtools and
    // build paid games. The fallback is removed: the admin console's
    // "Make Pro" (ownerSetUserPlan) already mirrors every grant into a
    // live `subscriptions` row, so no legitimate grant needs it.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    {
      const { data: sub } = await supabaseAdmin
        .from("subscriptions")
        .select("plan, status")
        .eq("user_id", userId)
        .maybeSingle();
      const planName = String(sub?.plan ?? "").toLowerCase();
      const status = String(sub?.status ?? "").toLowerCase();
      const live = status === "active" || status === "trialing";
      const paid =
        (planName === "pro" || planName === "premium" || planName === "ultra") && live;
      if (!paid) throw new Error("PRO_REQUIRED");
    }

    const planBrief = data.plan
      ? [
          data.plan.concept ? `Concept: ${data.plan.concept}` : "",
          data.plan.artDirection ? `Art direction: ${data.plan.artDirection}` : "",
          data.plan.mechanics?.length ? `Core mechanics: ${data.plan.mechanics.join("; ")}` : "",
          data.plan.features?.length ? `Must-have features: ${data.plan.features.join("; ")}` : "",
        ]
          .filter(Boolean)
          .join("\n")
      : "";
    const brief = planBrief ? `${gameBrief(data.prompt, data.genre)}\n${planBrief}` : gameBrief(data.prompt, data.genre);
    const title = (data.plan?.title?.trim() || data.title?.trim() || data.prompt.trim()).slice(0, 80);

    const { data: project, error } = await supabase
      .from("projects")
      .insert({ user_id: userId, prompt: brief, name: title, status: "draft" })
      .select()
      .single();
    if (error) throw new Error(error.message);

    await supabase
      .from("messages")
      .insert({ project_id: project.id, user_id: userId, role: "user", content: brief });

    if (data.gameId) {
      // Planned game: link the build to the existing gallery entry.
      const { data: row } = await supabaseAdmin
        .from("games")
        .select("id, user_id")
        .eq("id", data.gameId)
        .maybeSingle();
      if (row && row.user_id === userId) {
        await supabaseAdmin
          .from("games")
          .update({ project_id: project.id, status: "building", title: title.slice(0, 60) })
          .eq("id", data.gameId);
        // AI cover art — best-effort, never blocks the build.
        void generateGameThumbnail(supabaseAdmin, data.gameId, title, data.plan?.concept ?? data.prompt).catch(() => {});
      }
    } else {
      // Straight-to-build: create the gallery entry so it appears in the Game Builder.
      try {
        const { data: galleryRow } = await supabaseAdmin.from("games").insert({
          user_id: userId,
          project_id: project.id,
          creator: "you",
          title: title.slice(0, 60) || "Untitled game",
          genre: data.genre?.trim() || "Arcade",
          emoji: "🎮",
          gradient: "from-violet-500 to-fuchsia-500",
          prompt: data.prompt,
          status: "building",
        }).select("id").single();
        // AI cover art for the new gallery entry — best-effort.
        if (galleryRow?.id) {
          void generateGameThumbnail(supabaseAdmin, galleryRow.id, title, data.plan?.concept ?? data.prompt).catch(() => {});
        }
      } catch {
        /* gallery is best-effort — the project itself is what matters */
      }
    }

    return project;
  });

/* ────────────────────────────────────────────────────────────────────────
 * End-to-end game pipeline (tesana-style): plan -> review -> build ->
 * play -> publish. Planning is FREE for everyone (a read-and-think AI
 * turn, exactly like tesana's plan mode); building requires a paid plan.
 * ──────────────────────────────────────────────────────────────────────── */

export type PlanQuestion = { stage: string; question: string; chips: string[] };

export type GamePlan = {
  title: string;
  concept: string;
  mechanics: string[];
  artDirection: string;
  features: string[];
  answers: { stage: string; answer: string }[];
  prompt: string;
  genre: string;
};

/** Pulls a JSON object out of an LLM reply (fence or bare). */
function parseJsonLoose(raw: string): Record<string, unknown> | null {
  const cleaned = raw.replace(/```json|```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

const asStrArr = (v: unknown, max: number): string[] =>
  Array.isArray(v)
    ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, max)
    : [];

/** Race an AI call against a timeout so plan turns never hang the UX. */
async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  try {
    return await Promise.race([
      p,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
    ]);
  } catch {
    return null;
  }
}

const planStartSchema = z.object({
  prompt: z.string().min(3).max(3000),
  genre: z.string().max(40).optional(),
});

/**
 * Start a game plan: creates the game row (status 'planning') and asks
 * the AI to write the 5 follow-up questions with themed quick-reply
 * chips plus a proposed game title — one cheap read-and-think turn.
 * Falls back to null questions (client uses its template set).
 */
export const createGamePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => planStartSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Rate-limit expensive AI plan generation per user.
    const verdict = await (await import("@/lib/rate-limit-shared.server")).checkRateLimitShared(getRequest(), {
      limit: 10,
      windowMs: 60_000,
      scope: `game-plan:${userId}`,
    });
    if (!verdict.ok) {
      throw new Error("Too many game plans. Please wait a moment and try again.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { callGamePlanAI } = await import("@/lib/ai-gateway.server");

    const { data: row, error } = await supabaseAdmin
      .from("games")
      .insert({
        user_id: userId,
        creator: "you",
        title: data.prompt.trim().slice(0, 60) || "Untitled game",
        genre: data.genre?.trim() || "Arcade",
        emoji: "🎮",
        gradient: "from-violet-500 to-fuchsia-500",
        prompt: data.prompt,
        status: "planning",
      })
      .select("id")
      .single();
    if (error || !row) throw new Error(error?.message ?? "Could not start the game plan");

    let questions: PlanQuestion[] | null = null;
    let title: string | null = null;
    const ai = await withTimeout(
      callGamePlanAI({
        jsonMode: true,
        prompt: [
          `A user described a game idea for an AI game builder. Genre: ${data.genre || "unspecified"}.`,
          `Idea: "${data.prompt}"`,
          ``,
          `Write exactly 5 follow-up questions the AI game planner should ask to refine the game, in this order:`,
          `1. art style / look & feel, 2. world or setting, 3. what the player unlocks / progression, 4. overall vibe and pacing, 5. solo vs leaderboard/multiplayer.`,
          `Each question must be 1-2 friendly sentences, reference the user's idea, and come with 4 short quick-reply chips (max 4 words each).`,
          `Also propose a punchy game title (max 4 words).`,
          ``,
          `Reply with ONLY JSON: {"title": "...", "questions": [{"stage":"Look & Feel","question":"...","chips":["...","...","...","..."]}, ...]} with 5 questions.`,
        ].join("\n"),
      }),
      20000,
    );
    if (ai) {
      const parsed = parseJsonLoose(ai);
      const qs = parsed?.questions;
      if (Array.isArray(qs) && qs.length >= 3) {
        questions = qs
          .filter((q): q is Record<string, unknown> => typeof q === "object" && q !== null)
          .slice(0, 5)
          .map((q) => ({
            stage: typeof q.stage === "string" ? q.stage.slice(0, 40) : "Plan",
            question: typeof q.question === "string" ? q.question.slice(0, 400) : "",
            chips: asStrArr(q.chips, 5),
          }))
          .filter((q) => q.question && q.chips.length >= 2);
        // The client falls back to its template set only when questions is
        // null — an empty array would skip that fallback, so normalize it.
        if (questions.length === 0) questions = null;
        if (typeof parsed?.title === "string" && parsed.title.trim()) {
          title = parsed.title.trim().slice(0, 60);
        }
      }
    }

    if (title) {
      // Persist the AI-suggested title so the gallery shows it, not the raw prompt.
      // Best-effort: planning must succeed even if this cosmetic update fails.
      try {
        await supabaseAdmin.from("games").update({ title }).eq("id", row.id);
      } catch {
        /* title stays as the prompt-derived one */
      }
    }

    return { gameId: row.id, questions, title };
  });

const finalizePlanSchema = z.object({
  gameId: z.string().uuid(),
  prompt: z.string().min(3).max(3000),
  genre: z.string().max(40).optional(),
  answers: z.array(z.object({ stage: z.string().max(40), answer: z.string().max(400) })).max(10),
});

/** Fallback plan composer when the AI turn fails — never blocks the flow. */
function composeFallbackPlan(
  prompt: string,
  genre: string | undefined,
  answers: { stage: string; answer: string }[],
): GamePlan {
  const pick = (stage: string) =>
    answers.find((a) => a.stage.toLowerCase().includes(stage))?.answer ?? "";
  const words = prompt
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !["the", "and", "with", "for", "where", "game", "build", "make", "player", "your", "while", "that", "this", "from"].includes(w.toLowerCase()))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  return {
    title: (words.join(" ") || "Your Game").slice(0, 40),
    concept: `${prompt.trim()} — refined with your choices during planning.`,
    mechanics: [
      "Core loop from your idea, tuned for short fun runs",
      pick("progression") ? `Progression: ${pick("progression")}` : "Escalating difficulty across stages",
      pick("world") ? `Setting: ${pick("world")}` : "A distinct, atmospheric setting",
    ].filter(Boolean),
    artDirection: pick("look") || "Polished modern 2D with vivid colors and smooth animation",
    features: [
      "Start screen with the game title",
      "Score or progress tracking",
      "Win/lose states with restart",
      pick("gameplay") ? `Mode: ${pick("gameplay")}` : "Solo with a leaderboard",
    ].filter(Boolean),
    answers,
    prompt,
    genre: genre || "Arcade",
  };
}

/**
 * Finalize the plan: one cheap AI read-and-think turn composes the full
 * plan (title, concept, mechanics, art direction, features) from the
 * user's answers. Stored on the game row as status 'plan_ready'.
 */
export const finalizeGamePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => finalizePlanSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Rate-limit expensive AI finalization per user.
    const verdict = await (await import("@/lib/rate-limit-shared.server")).checkRateLimitShared(getRequest(), {
      limit: 10,
      windowMs: 60_000,
      scope: `game-finalize:${userId}`,
    });
    if (!verdict.ok) {
      throw new Error("Too many requests. Please wait a moment and try again.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { callGamePlanAI } = await import("@/lib/ai-gateway.server");

    const { data: row } = await supabaseAdmin
      .from("games")
      .select("id, user_id")
      .eq("id", data.gameId)
      .maybeSingle();
    if (!row || row.user_id !== userId) throw new Error("Game not found");

    let plan: GamePlan = composeFallbackPlan(data.prompt, data.genre, data.answers);
    const ai = await withTimeout(
      callGamePlanAI({
        jsonMode: true,
        prompt: [
          `You are the game planner for an AI game builder. Compose the final game plan.`,
          `User's idea: "${data.prompt}"`,
          `Genre: ${data.genre || "unspecified"}`,
          `Planning answers:`,
          ...data.answers.map((a) => `- ${a.stage}: ${a.answer}`),
          ``,
          `Reply with ONLY JSON:`,
          `{"title":"punchy title max 4 words","concept":"2-3 sentence elevator pitch","mechanics":["5-7 concrete gameplay mechanics"],"artDirection":"2 sentences of art/audio direction","features":["4-6 must-have features incl. start screen, scoring, win/lose, controls"]}`,
        ].join("\n"),
      }),
      25000,
    );
    if (ai) {
      const parsed = parseJsonLoose(ai);
      if (parsed && typeof parsed.title === "string" && parsed.title.trim()) {
        plan = {
          title: parsed.title.trim().slice(0, 60),
          concept: typeof parsed.concept === "string" ? parsed.concept.slice(0, 1200) : plan.concept,
          mechanics: asStrArr(parsed.mechanics, 8).length ? asStrArr(parsed.mechanics, 8) : plan.mechanics,
          artDirection:
            typeof parsed.artDirection === "string" ? parsed.artDirection.slice(0, 600) : plan.artDirection,
          features: asStrArr(parsed.features, 8).length ? asStrArr(parsed.features, 8) : plan.features,
          answers: data.answers,
          prompt: data.prompt,
          genre: data.genre || "Arcade",
        };
      }
    }

    const { error: planErr } = await supabaseAdmin
      .from("games")
      .update({ plan, title: plan.title.slice(0, 60), status: "plan_ready" })
      .eq("id", data.gameId);
    if (planErr) throw new Error(planErr.message);

    return { gameId: data.gameId, plan };
  });

const publishSchema = z.object({
  gameId: z.string().uuid(),
  published: z.boolean().default(true),
});

/** Publish / unpublish a game you own — lists it in the public gallery. */
export const publishGame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => publishSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin
      .from("games")
      .select("id, user_id, project_id, status")
      .eq("id", data.gameId)
      .maybeSingle();
    if (!row || row.user_id !== userId) throw new Error("Game not found");
    if (data.published && !row.project_id) {
      throw new Error("Build the game first — you can only publish built games");
    }
    await supabaseAdmin
      .from("games")
      .update({
        published: data.published,
        // Unpublishing a never-built game must not rewrite its status to
        // "built" — keep whatever stage it was actually at.
        status: data.published ? "published" : row.project_id ? "built" : row.status ?? "built",
      })
      .eq("id", data.gameId);
    return { ok: true };
  });

const getGameByProjectSchema = z.object({ projectId: z.string().uuid() });

/**
 * Fetch a game row linked to a project (used by the workspace to detect
 * game mode and render game-specific chrome and preview).
 */
export const getGameByProjectId = createServerFn({ method: "GET" })
  .validator((input: unknown) => getGameByProjectSchema.parse(input))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin
      .from("games")
      // Explicit column list: never expose the raw prompt. user_id is fetched
      // only for the ownership check below, never returned to the client.
      .select("id, title, creator, genre, emoji, gradient, plays, featured, status, published, project_id, plan, thumbnail_url, created_at, user_id")
      .eq("project_id", data.projectId)
      .maybeSingle();
    if (!row) return null;
    const isOwner = row.user_id === context.userId;
    const isPublished = !!row.published;
    if (!isOwner && !isPublished) return null;
    // Plans include the original prompt and remain private to the creator.
    const plan = isOwner ? (row.plan as GamePlan | null) : null;
    return {
      id: row.id,
      title: row.title,
      creator: row.creator,
      genre: row.genre,
      emoji: row.emoji,
      gradient: row.gradient,
      plays: row.plays ?? 0,
      featured: !!row.featured,
      status: row.status ?? "draft",
      published: isPublished,
      project_id: row.project_id,
      plan,
      thumbnail_url: row.thumbnail_url ?? null,
      created_at: row.created_at,
    };
  });

const getGameSchema = z.object({ gameId: z.string().uuid() });

export type PlayableGame = {
  id: string;
  title: string;
  creator: string;
  genre: string;
  emoji: string;
  gradient: string;
  plays: number;
  status: string;
  published: boolean;
  plan: { title?: string; concept?: string; features?: string[] } | null;
  html: string | null;
  hasBuild: boolean;
  thumbnail_url?: string | null;
};

/**
 * Fetch a game for the public play page. Published games are playable by
 * anyone (anonymous included); drafts/plans are visible only to their
 * owner. The playable HTML is the built project's preview_html.
 */
export const getGame = createServerFn({ method: "GET" })
  .validator((input: unknown) => getGameSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin
      .from("games")
      .select("*")
      .eq("id", data.gameId)
      .maybeSingle();
    if (!row) return { game: null } as { game: PlayableGame | null };

    let viewerId: string | null = null;
    try {
      const token = getRequestHeader("authorization")?.replace(/^Bearer\s+/i, "");
      if (!token) throw new Error("No viewer session");
      const auth = await supabaseAdmin.auth.getUser(token);
      viewerId = auth.data.user?.id ?? null;
    } catch {
      viewerId = null;
    }

    const isOwner = !!viewerId && row.user_id === viewerId;
    if (!row.published && !isOwner) {
      return { game: null } as { game: PlayableGame | null };
    }

    let html: string | null = null;
    if (row.project_id) {
      const { data: project } = await supabaseAdmin
        .from("projects")
        .select("preview_html")
        .eq("id", row.project_id)
        .maybeSingle();
      html = project?.preview_html ?? null;
    }

    return {
      game: {
        id: row.id,
        title: row.title,
        creator: row.creator,
        genre: row.genre,
        emoji: row.emoji,
        gradient: row.gradient,
        plays: row.plays ?? 0,
        status: row.status ?? "draft",
        published: !!row.published,
        plan: row.plan && typeof row.plan === "object" && !Array.isArray(row.plan) ? {
          title: typeof row.plan.title === "string" ? row.plan.title : undefined,
          concept: typeof row.plan.concept === "string" ? row.plan.concept : undefined,
          features: Array.isArray(row.plan.features) ? row.plan.features.filter((f): f is string => typeof f === "string") : undefined,
        } : null,
        html,
        hasBuild: !!html,
        thumbnail_url: row.thumbnail_url ?? null,
      } satisfies PlayableGame,
    };
  });

const playSchema = z.object({ gameId: z.string().uuid() });

/** Count a play (public, anonymous-friendly). */
export const incrementGamePlays = createServerFn({ method: "POST" })
  .validator((input: unknown) => playSchema.parse(input))
  .handler(async ({ data }) => {
    // Audit 2.1/4.5: the fn stays public (anonymous play counts) but is
    // now per-IP throttled — 60/min is far above real play rates and bounds
    // the inflation vector the open RPC grant used to allow.
    sweepRateLimitBuckets();
    const req = getRequest();
    const verdict = await checkRateLimitShared(req, {
      limit: 60,
      windowMs: 60_000,
      scope: "game-play",
    });
    if (!verdict.ok) return rateLimited(verdict.retryAfterMs);
    // One visitor counts at most a few plays per game per hour, so a single
    // client cannot inflate a game's public play count.
    const perGame = await checkRateLimitShared(req, {
      limit: 3,
      windowMs: 60 * 60_000,
      scope: `game-play:${data.gameId}`,
    });
    if (!perGame.ok) return { ok: true };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    try {
      await supabaseAdmin.rpc("increment_game_plays", { game_id: data.gameId });
    } catch (rpcErr) {
      // The increment_game_plays RPC is required for correct counts: this
      // read-modify-write fallback can lose increments under concurrent
      // plays. Keep it only for setups where the migration hasn't run.
      console.warn("[games] increment_game_plays RPC unavailable, using non-atomic fallback:", rpcErr);
      const { data: row } = await supabaseAdmin
        .from("games")
        .select("plays")
        .eq("id", data.gameId)
        .maybeSingle();
      await supabaseAdmin
        .from("games")
        .update({ plays: (row?.plays ?? 0) + 1 })
        .eq("id", data.gameId);
    }
    return { ok: true };
  });
