// The invisible router: the ONLY place a house run's serving mode is chosen.
//
// Users never pick or see a model. Every prompt is classified into a route
// class (ask / edit / build / deep / game) and served by the first healthy
// entry in that class's chain. Prices are per CLASS, never per backend — a
// user pays the same whichever provider serves them (fairness + no leak).
//
// Slice-2 scope: classification + chains + cooldowns, wired into build-chat
// and superagent-chat. Today's access rules are preserved exactly (every
// chain entry passes the same canUseModel gate resolveAllowedModel used);
// pools lead only the ask/edit chains for now — Slice 5 flips build to
// pool-first. The Vercel pool is excluded entirely: its gateway refuses all
// requests without a credit card on file (verified 2026-10-21).
import { canUseModel, DEFAULT_MODEL_ID, isOwnKeyModel } from "@/lib/ai-models";
import { getXkiroKey, getZaiKey } from "@/lib/ai-gateway.server";

export type RouteClass = "ask" | "edit" | "build" | "deep" | "game";

/** Credit price per routed run, by class (charged by the credits slice). */
export const ROUTE_PRICES: Record<RouteClass, number> = {
  ask: 1,
  edit: 1,
  build: 2,
  deep: 4,
  game: 2,
};

export type RouteContext = {
  /** The user's latest prompt text. */
  prompt: string;
  /** Client intent, NOT a model: "build" | "plan". */
  mode?: string;
  /** Reasoning-depth intent: "standard" | "deep" | "expert". */
  reasoning?: string;
  isGame?: boolean;
  /** The project already has files / a prior build. */
  hasFiles?: boolean;
  /** User turns already present in this thread. */
  priorTurns?: number;
  /** Transitional (picker still visible in slice 2): the mode the client sent. */
  requestedModel?: string | null;
  /** Only routing needs access; classification alone works without it. */
  access?: { isPro: boolean; isPremium?: boolean; isOwner?: boolean };
};

export type RouteResult = {
  routeClass: RouteClass;
  /** Existing mode id fed to getModelProvider — never leaves the server. */
  modelId: string;
  price: number;
  /** The full ordered chain considered (server logs only). */
  chain: string[];
};

// ---------------------------------------------------------------------------
// Classification — deterministic rules, no model call on the hot path.
// Ambiguity always resolves to "build" (the standing rule: the agent builds
// from the first prompt and never stalls on questions).
// ---------------------------------------------------------------------------

const BUILD_VERBS =
  /\b(build|create|make|generate|design|develop|add|write|implement|clone|rebuild|redo|start)\b/i;
const EDIT_VERBS =
  /\b(change|fix|update|edit|remove|delete|rename|move|adjust|tweak|modify|replace|restyle|resize|recolor|improve|polish)\b/i;
const COMPLEXITY_WORDS =
  /\b(dashboard|ecommerce|e-commerce|auth|login|signup|payment|checkout|api|database|animation|multi-page|cms|booking|chart|graph|3d|realtime|clone|admin|integration)\b/gi;

/** Mirrors estimatePromptCost (agent.functions.ts) without importing it. */
function complexityScore(prompt: string): number {
  const text = prompt.trim();
  const base = Math.max(1, Math.ceil(text.length / 140));
  const hits = (text.match(COMPLEXITY_WORDS) || []).length;
  return Math.max(1, Math.min(8, base + Math.min(4, hits)));
}

export function classifyRoute(ctx: RouteContext): RouteClass {
  if (ctx.isGame) return "game";
  const prompt = (ctx.prompt ?? "").trim();
  const reasoning = ctx.reasoning ?? "standard";

  if (reasoning === "expert") return "deep";
  // A Premium Ultra pick (picker still visible in slice 2) is a deep run.
  if (ctx.requestedModel && ctx.requestedModel.startsWith("ultra")) return "deep";

  if (ctx.mode === "plan") return "ask";

  const questionLike =
    prompt.endsWith("?") && !BUILD_VERBS.test(prompt) && prompt.length < 300;
  if (questionLike && !ctx.hasFiles) return "ask";
  if (questionLike && (ctx.priorTurns ?? 0) === 0) return "ask";

  const editLike =
    EDIT_VERBS.test(prompt) &&
    prompt.length < 600 &&
    (ctx.hasFiles === true || (ctx.priorTurns ?? 0) > 0);
  if (editLike && reasoning !== "deep") return "edit";

  if (reasoning === "deep" || complexityScore(prompt) >= 6 || prompt.length > 1200) {
    return "deep";
  }
  return "build";
}

// ---------------------------------------------------------------------------
// Cooldowns — in-memory per provider mode. A provider that fails twice
// within 10 minutes is skipped for 10 minutes.
// ---------------------------------------------------------------------------

const FAIL_WINDOW_MS = 10 * 60 * 1000;
const COOLDOWN_MS = 10 * 60 * 1000;
const failures = new Map<string, number[]>();
const cooldownUntil = new Map<string, number>();

export function noteProviderFailure(modeId: string): void {
  const now = Date.now();
  const recent = (failures.get(modeId) ?? []).filter((t) => now - t < FAIL_WINDOW_MS);
  recent.push(now);
  failures.set(modeId, recent);
  if (recent.length >= 2) cooldownUntil.set(modeId, now + COOLDOWN_MS);
}

export function noteProviderSuccess(modeId: string): void {
  failures.delete(modeId);
  cooldownUntil.delete(modeId);
}

function isCoolingDown(modeId: string): boolean {
  const until = cooldownUntil.get(modeId);
  return until !== undefined && until > Date.now();
}

// ---------------------------------------------------------------------------
// Chains — ordered candidate mode ids per class. Pool entries appear only
// when their key is configured (an unconfigured pool is an explicit skip,
// never a silent fall-through) and the caller is cooling-down filtered.
// ---------------------------------------------------------------------------

function chainFor(routeClass: RouteClass): string[] {
  switch (routeClass) {
    case "ask":
      return [...poolInOrder(["xkiro", "glm"]), "power"];
    case "edit":
      return [...poolInOrder(["glm", "xkiro"]), "power"];
    case "build":
      return ["power"];
    case "deep":
      return ["max"];
    case "game":
      return [];
  }
}

/** The given pool preference order, restricted to pools whose key exists. */
function poolInOrder(preference: string[]): string[] {
  const available = new Set<string>();
  if (getXkiroKey()) available.add("xkiro");
  if (getZaiKey()) available.add("glm");
  return preference.filter((id) => available.has(id));
}

export function routeRequest(ctx: RouteContext): RouteResult {
  const routeClass = classifyRoute(ctx);
  const access = {
    isPro: ctx.access?.isPro ?? false,
    isOwner: ctx.access?.isOwner,
    isPremium: ctx.access?.isPremium,
  };

  // Transitional honor: a Premium Ultra pick keeps its exact mode so the
  // existing Ultra metering path in build-chat behaves as it does today.
  if (
    routeClass === "deep" &&
    ctx.requestedModel &&
    ctx.requestedModel.startsWith("ultra") &&
    canUseModel(ctx.requestedModel, access)
  ) {
    return {
      routeClass,
      modelId: ctx.requestedModel,
      price: ROUTE_PRICES[routeClass],
      chain: [ctx.requestedModel],
    };
  }

  const chain = chainFor(routeClass).filter(
    (id) => canUseModel(id, access) && !isCoolingDown(id),
  );
  return {
    routeClass,
    modelId: chain[0] ?? DEFAULT_MODEL_ID,
    price: ROUTE_PRICES[routeClass],
    chain,
  };
}

/**
 * Resolve the serving mode for a chat request. BYOK (`connection:...`)
 * requests pass through untouched — the caller's BYOK block rewrites them.
 */
export function resolveRoutedModelId(
  body: { model?: string | null; mode?: string; reasoning?: string },
  ctx: Omit<RouteContext, "requestedModel" | "access"> & {
    access: RouteContext["access"];
  },
): { modelId: string; routeClass: RouteClass } {
  if (isOwnKeyModel(body.model)) {
    return { modelId: body.model as string, routeClass: "build" };
  }
  const result = routeRequest({
    ...ctx,
    mode: body.mode,
    reasoning: body.reasoning,
    requestedModel: body.model ?? null,
  });
  return { modelId: result.modelId, routeClass: result.routeClass };
}

/** Extract the latest user message's text from a UIMessage-ish array. */
export function lastUserText(messages: unknown): string {
  if (!Array.isArray(messages)) return "";
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i] as {
      role?: string;
      content?: unknown;
      parts?: Array<{ type?: string; text?: string }>;
    };
    if (!m || m.role !== "user") continue;
    if (typeof m.content === "string") return m.content;
    if (Array.isArray(m.parts)) {
      const text = m.parts
        .filter((p) => p?.type === "text" && typeof p.text === "string")
        .map((p) => p.text as string)
        .join("\n");
      if (text) return text;
    }
  }
  return "";
}

/** Count user turns in a UIMessage-ish array. */
export function countUserTurns(messages: unknown): number {
  if (!Array.isArray(messages)) return 0;
  return messages.filter(
    (m) => (m as { role?: string } | null)?.role === "user",
  ).length;
}
