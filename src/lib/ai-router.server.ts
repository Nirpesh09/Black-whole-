// The invisible router: the ONLY place a house run's serving mode is chosen.
//
// Users never pick or see a model. Every prompt is classified into a route
// class (ask / edit / build / deep / game) and served by the first healthy
// entry in that class's chain. Prices are per CLASS, never per backend — a
// user pays the same whichever provider serves them (fairness + no leak).
//
// Classification + chains + cooldowns, wired into build-chat and
// superagent-chat. Since slice 5 the build chain is pool-first: shared
// pools (credit-gated, open to every plan) serve first and the plan-gated
// gateway classes remain as the last resort. The Vercel pool is excluded
// entirely: its gateway refuses all requests without a credit card on
// file (verified 2026-10-21).
import { canUseModel, DEFAULT_MODEL_ID, isOwnKeyModel } from "@/lib/ai-models";
import { isFableModelId } from "@/lib/fable-models";
import {
  getAgentRouterKey,
  getApmixKey,
  getBazaarLinkKey,
  getCloudflareKey,
  getSambaNovaKey,
  getScalewayKey,
  getDahlKey,
  getGroqKey,
  getLlm7Key,
  getOpenRouterKey,
  getPollinationsKey,
  getVercelGatewayKey,
  getXkiroKey,
  getZaiKey,
  getCerebrasKey,
  getGithubModelsKey,
  getMistralKey,
  getInceptionLabsKey,
  getIteraComputeKey,
  getOpenTyphoonKey,
  getOllamaKey,
  getSarvamKey,
  getAionKey,
  getSiliconFlowKey,
  getSeaLionKey,
  getMegaNovaKey,
  getAgnesKey,
  getTokenReplyKey,
  getOpperKey,
  getCoarenaKey,
} from "@/lib/ai-gateway.server";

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
  /**
   * Ultra-only Fable pick, decided by the route handler (Ultra access +
   * $2 monthly limit + key configured). Only an explicit true honours a
   * Fable pick — every other caller defaults to Auto.
   */
  fableAllowed?: boolean;
  /** Only routing needs access; classification alone works without it. */
  access?: {
    isPro: boolean;
    isPremium?: boolean;
    isOwner?: boolean;
    /** Ultra eligibility for the Fable pick (plan "ultra", or staff). */
    isUltra?: boolean;
  };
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
  // An honoured Ultra Fable pick is a deep run too — but only when the
  // handler already approved it; an unapproved Fable value classifies like
  // any other prompt, so a non-Ultra user can never force deep pricing.
  if (
    ctx.requestedModel &&
    isFableModelId(ctx.requestedModel) &&
    ctx.fableAllowed === true
  )
    return "deep";

  if (ctx.mode === "plan") return "ask";

  // A genuine question is an ask, inside a project or not. It used to need an
  // empty project or a first turn, so "what does this file do?" inside an
  // existing build was charged and served as a full build run. Questions that
  // carry a build/edit verb ("can you add a pricing table?") still fall
  // through, because those are work requests wearing a question mark.
  // A short question remains a question when followed only by an output
  // formatting instruction, e.g. "What did I say? Reply with only the word."
  // Treating that as a build forces tools and retries already-correct prose.
  const questionEnd = prompt.lastIndexOf("?");
  const answerFormat = questionEnd >= 0 ? prompt.slice(questionEnd + 1).trim() : "";
  const formatOnlyTail = /^(?:please\s+)?(?:reply|respond|answer)\s+(?:(?:with\s+)?only\b|(?:in\s+)?(?:one|a single)\s+(?:word|sentence|line)\b|briefly\b|concisely\b|in\s+(?:plain\s+)?text\b)[^!?;]{0,100}[.!]?$/i.test(answerFormat);
  const questionLike =
    questionEnd >= 0 && (questionEnd === prompt.length - 1 || formatOnlyTail) &&
    !BUILD_VERBS.test(prompt) &&
    !EDIT_VERBS.test(prompt) &&
    prompt.length < 400;
  if (questionLike) return "ask";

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

// ---------------------------------------------------------------------------
// Live health — what each backend actually did the last time it was used.
//
// There is no fixed "this provider is first" order any more. Every call reports
// back here (success + latency, or the error text), the health probe seeds the
// same table, and routeRequest orders the chain from it. A provider that hangs
// or answers "unknown model" drops behind the ones that answered; one that
// recovers climbs back on its next success. Nobody using the product sees any
// of this — the switch happens in the background.
//
// Scope: per isolate (a worker remembers what it learned) and persisted to
// durable_settings so a cold worker starts from the last known picture instead
// of re-learning the dead provider the hard way.
// ---------------------------------------------------------------------------

type ProviderState = {
  ok: boolean;
  ms: number;
  at: number;
  error?: string;
  /** Successes / failures observed since the last success. */
  okStreak: number;
  failStreak: number;
  /**
   * True when this provider was observed actually calling a tool, false
   * when it answered prose without one, undefined when untested. Fed by
   * the /api/ai-health probe; the best-provider selector uses it so a
   * provider that can talk but cannot build is never picked for a
   * build/edit/deep run.
   */
  toolCapable?: boolean;
  /**
   * What the last failure was, when ok is false. An "auth" failure (bad /
   * revoked key) never heals on its own, so the selector excludes the
   * provider for 24h; a "dead" failure (the backend answered 404 /
   * "unknown model" for this model id) is equally permanent — that model
   * will not start existing on that provider by waiting, so the selector
   * excludes it for 24h too; a "request" failure (unknown model / bad
   * request shape) means this provider cannot serve this kind of request;
   * a "capacity" failure (provider out of credits / rate-limited /
   * overloaded — 402/429/5xx) is transient, so the provider is excluded
   * only for minutes and the run re-selects a different healthy backup
   * in the same run; any other failure is stale after 10 minutes.
   */
  failKind?: "auth" | "request" | "capacity" | "dead" | "other";
};

const health = new Map<string, ProviderState>();
let healthLoadedAt = 0;

/** A capacity failure (402/429/5xx) excludes the provider for minutes, not a day. */
export const CAPACITY_COOLDOWN_MS = 10 * 60 * 1000;

export function recordProviderResult(
  modeId: string,
  ok: boolean,
  ms: number,
  error?: string,
  toolCapable?: boolean,
  failKind?: ProviderState["failKind"],
): void {
  const prev = health.get(modeId);
  if (ok) {
    // A provider proven healthy is usable immediately: a stale cooldown
    // from an earlier failure must not keep it out after it recovered
    // (e.g. its key was re-issued and the probe just passed).
    failures.delete(modeId);
    cooldownUntil.delete(modeId);
  }
  health.set(modeId, {
    ok,
    ms,
    at: Date.now(),
    error: ok ? undefined : error?.slice(0, 200),
    okStreak: ok ? (prev?.okStreak ?? 0) + 1 : 0,
    failStreak: ok ? 0 : (prev?.failStreak ?? 0) + 1,
    // A probe that did not test tool-calling keeps the previous signal;
    // only an explicit true/false overwrites it.
    toolCapable: toolCapable ?? prev?.toolCapable,
    // The failure kind survives only while the failure does; a success
    // clears it so the provider is judged on its own merits again. A
    // later failure that does not name a kind keeps the previous one —
    // a key proven bad stays bad until something proves it healthy.
    failKind: ok ? undefined : (failKind ?? prev?.failKind),
  });
}

export function providerHealthSnapshot(): Record<string, ProviderState> {
  return Object.fromEntries(health.entries());
}

export function seedProviderHealth(snapshot: Record<string, ProviderState>): void {
  const now = Date.now();
  for (const [id, state] of Object.entries(snapshot ?? {})) {
    if (!state || typeof state.at !== "number") continue;
    // Keep records up to 24h: an auth failure must survive in the snapshot
    // for its full exclusion window (best-provider AUTH_FAILURE_STALE_MS).
    // The selector itself still treats a success older than 6h as stale,
    // so keeping the record longer never over-trusts an old success.
    if (now - state.at > 24 * 60 * 60 * 1000) continue;
    const local = health.get(id);
    if (!local || state.at > local.at) {
      health.set(id, state);
      if (state.ok) {
        failures.delete(id);
        cooldownUntil.delete(id);
      }
    }
  }
}

/**
 * 0 = measured healthy (faster is better), 1 = unknown, 2 = cooling down.
 * Health beats preference: this is what makes the switch automatic.
 */
function healthRank(modeId: string): number {
  if (isCoolingDown(modeId)) return 2;
  const h = health.get(modeId);
  if (!h) return 1;
  // A single recent failure demotes below a fresh success, but an old success
  // is not allowed to outrank a provider that answered seconds ago.
  if (!h.ok) return 1.5;
  return 0;
}

/** An auth failure (bad/revoked key) never heals by waiting a few minutes. */
export const AUTH_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** A dead-model failure (404 / "unknown model") never heals by waiting either. */
export const DEAD_MODEL_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export function noteProviderFailure(
  modeId: string,
  failKind?: ProviderState["failKind"],
): void {
  const now = Date.now();
  if (failKind === "auth") {
    // A bad key is not a blip: exclude this provider for a day on this
    // isolate (the durable snapshot carries the same exclusion to every
    // other isolate — see best-provider AUTH_FAILURE_STALE_MS). A probe
    // that proves the key healthy again clears this (recordProviderResult).
    cooldownUntil.set(modeId, now + AUTH_COOLDOWN_MS);
    failures.set(modeId, [
      ...(failures.get(modeId) ?? []).filter((t) => now - t < FAIL_WINDOW_MS),
      now,
    ]);
    recordProviderResult(modeId, false, 0, undefined, undefined, "auth");
    return;
  }
  if (failKind === "dead") {
    // The backend says this model id does not exist on it (404 /
    // "unknown model"): waiting cannot make it exist. Exclude the
    // provider for a day on this isolate (the durable snapshot carries
    // the same exclusion to every other isolate — see best-provider
    // tierOf). A probe or a real run that proves it healthy again
    // clears this (recordProviderResult with ok=true).
    cooldownUntil.set(modeId, now + DEAD_MODEL_COOLDOWN_MS);
    failures.set(modeId, [
      ...(failures.get(modeId) ?? []).filter((t) => now - t < FAIL_WINDOW_MS),
      now,
    ]);
    recordProviderResult(modeId, false, 0, undefined, undefined, "dead");
    return;
  }
  if (failKind === "capacity") {
    // A provider that just told us it is out of credits / overloaded is
    // not a blip, but it is not dead either: one failure is enough to
    // exclude it for minutes (unlike "other", which needs two failures
    // in 10 min for a cooldown), and the selector re-picks it once the
    // window passes — a daily quota that resets at UTC midnight stays
    // excluded by the health snapshot until then, a per-minute limit
    // clears on its own. (2026-12-04 Spider-Verse: every pick returned
    // 402 and the run kept re-trying the same overloaded providers.)
    cooldownUntil.set(modeId, now + CAPACITY_COOLDOWN_MS);
    failures.set(modeId, [
      ...(failures.get(modeId) ?? []).filter((t) => now - t < FAIL_WINDOW_MS),
      now,
    ]);
    recordProviderResult(modeId, false, 0, undefined, undefined, "capacity");
    return;
  }
  const recent = (failures.get(modeId) ?? []).filter((t) => now - t < FAIL_WINDOW_MS);
  recent.push(now);
  failures.set(modeId, recent);
  if (recent.length >= 2) cooldownUntil.set(modeId, now + COOLDOWN_MS);
  recordProviderResult(modeId, false, 0, undefined, undefined, failKind);
}

export function noteProviderSuccess(modeId: string, ms = 0): void {
  failures.delete(modeId);
  cooldownUntil.delete(modeId);
  recordProviderResult(modeId, true, ms);
}

function isCoolingDown(modeId: string): boolean {
  const until = cooldownUntil.get(modeId);
  return until !== undefined && until > Date.now();
}

/** Public read of the cooldown state, for the best-provider selector. */
export function providerCoolingDown(modeId: string): boolean {
  return isCoolingDown(modeId);
}

/** Learn from one attempt: success/failure plus how long it took. */
export function noteAttempt(
  modeId: string,
  ok: boolean,
  ms: number,
  error?: string,
  failKind?: ProviderState["failKind"],
): void {
  if (ok) noteProviderSuccess(modeId, ms);
  else {
    noteProviderFailure(modeId, failKind);
    recordProviderResult(modeId, false, ms, error, undefined, failKind);
  }
}

/**
 * Order candidates by measured health, keeping the curated preference as the
 * tie-break. Stable, so equal-health providers keep their designed order.
 */
function byHealth(ids: string[]): string[] {
  return ids
    .map((id, index) => ({ id, index, rank: healthRank(id), ms: health.get(id)?.ms ?? 0 }))
    .sort((a, b) => a.rank - b.rank || a.ms - b.ms || a.index - b.index)
    .map((x) => x.id);
}

// ---------------------------------------------------------------------------
// Chains — ordered candidate mode ids per class. Pool entries appear only
// when their key is configured (an unconfigured pool is an explicit skip,
// never a silent fall-through) and the caller is cooling-down filtered.
// ---------------------------------------------------------------------------

/**
 * Shared-pool registry. A pool is routable only when its key is configured
 * (explicit skip, never a silent fall-through). GLM and xKiro are
 * live-verified and front the build chain; the rest extend it in claimed-
 * quota order. AgentRouter fronts the deep chain (prepaid frontier credit).
 * Vercel stays OUT: its gateway refuses requests without a card on file.
 */
export const POOL_DEFS: Array<{
  id: string;
  label: string;
  configured: () => boolean;
}> = [
  { id: "glm", label: "GLM · Z.ai pool", configured: () => !!getZaiKey() },
  { id: "cerebras", label: "Cerebras pool", configured: () => !!getCerebrasKey() },
  { id: "sambanova", label: "SambaNova pool (gpt-oss-120b)", configured: () => !!getSambaNovaKey() },
  {
    id: "sambanova-gemma",
    label: "SambaNova pool (gemma-4-31B)",
    configured: () => !!getSambaNovaKey(),
  },
  { id: "scaleway", label: "Scaleway pool", configured: () => !!getScalewayKey() },
  { id: "githubmodels", label: "GitHub Models pool", configured: () => !!getGithubModelsKey() },
  { id: "mistral", label: "Mistral pool", configured: () => !!getMistralKey() },
  { id: "groq", label: "Groq pool", configured: () => !!getGroqKey() },
  { id: "openrouter", label: "OpenRouter free pool", configured: () => !!getOpenRouterKey() },
  { id: "pollinations", label: "Pollinations pool", configured: () => !!getPollinationsKey() },
  { id: "bazaarlink", label: "BazaarLink free-model pool", configured: () => !!getBazaarLinkKey() },
  { id: "xkiro", label: "xKiro pool", configured: () => !!getXkiroKey() },
  { id: "llm7", label: "LLM7 pool", configured: () => !!getLlm7Key() },
  { id: "dahl", label: "DAHL pool", configured: () => !!getDahlKey() },
  { id: "apmix", label: "apmix pool", configured: () => !!getApmixKey() },
  {
    id: "cloudflare",
    label: "Cloudflare Workers AI pool",
    configured: () => !!getCloudflareKey(),
  },
  {
    id: "agentrouter",
    label: "AgentRouter pool",
    configured: () => !!getAgentRouterKey(),
  },
  // Gemini-188 wave pools (claimed + verified LIVE 2026-11-05/06). Ordered
  // by verified quota in the chains below, not here — health re-orders at
  // runtime, so a dead head drops behind the ones that answer.
  { id: "inceptionlabs", label: "InceptionLabs pool (100M tokens)", configured: () => !!getInceptionLabsKey() },
  { id: "iteracompute", label: "IteraCompute pool (30M/mo)", configured: () => !!getIteraComputeKey() },
  { id: "opentyphoon", label: "OpenTyphoon pool (200 RPM)", configured: () => !!getOpenTyphoonKey() },
  { id: "ollama", label: "Ollama Cloud pool", configured: () => !!getOllamaKey() },
  { id: "sarvam", label: "Sarvam pool (100 credits)", configured: () => !!getSarvamKey() },
  { id: "aion", label: "Aion Labs pool (20K/day)", configured: () => !!getAionKey() },
  { id: "siliconflow", label: "SiliconFlow pool", configured: () => !!getSiliconFlowKey() },
  { id: "sealion", label: "SEA-LION pool (10 RPM)", configured: () => !!getSeaLionKey() },
  { id: "meganova", label: "MegaNova pool (free model)", configured: () => !!getMegaNovaKey() },
  { id: "agnes", label: "Agnes pool (free flash)", configured: () => !!getAgnesKey() },
  { id: "tokenreply", label: "TokenReply pool (40/day)", configured: () => !!getTokenReplyKey() },
  { id: "opper", label: "Opper pool (50/day)", configured: () => !!getOpperKey() },
  // Ultra-only Fable models (Coarena gateway, $5/day per key, pooled). These are
  // never in a chainFor list — they only ever head a chain when an Ultra
  // user explicitly picked one and the handler approved it (see
  // routeRequest). Listing them here keeps them visible in poolHealth and
  // lets isPoolModelId recognise them.
  { id: "fable-5", label: "Fable 5 · Coarena (Ultra)", configured: () => !!getCoarenaKey() },
  { id: "fable-5-1", label: "Fable 5.1 · Coarena (Ultra)", configured: () => !!getCoarenaKey() },
  { id: "fable-5-2", label: "Fable 5.2 · Coarena (Ultra)", configured: () => !!getCoarenaKey() },
];

const POOL_IDS = new Set(POOL_DEFS.map((p) => p.id));

/** True for shared-pool backends (credit-gated, open to every plan). */
export function isPoolModelId(id?: string | null): boolean {
  return !!id && POOL_IDS.has(id);
}

function chainFor(routeClass: RouteClass): string[] {
  switch (routeClass) {
    case "ask":
      return [
        ...poolInOrder(["cloudflare", "cerebras", "sambanova", "sambanova-gemma", "scaleway", "githubmodels", "mistral", "groq", "openrouter", "pollinations", "bazaarlink", "inceptionlabs", "iteracompute", "opentyphoon", "ollama", "siliconflow", "sarvam", "sealion", "meganova", "agnes", "aion", "tokenreply", "opper", "xkiro", "llm7", "glm"]),
        "power",
        "max",
      ];
    case "edit":
      return [
        ...poolInOrder(["cloudflare", "cerebras", "sambanova", "sambanova-gemma", "scaleway", "githubmodels", "mistral", "groq", "openrouter", "pollinations", "bazaarlink", "inceptionlabs", "iteracompute", "opentyphoon", "ollama", "siliconflow", "sarvam", "sealion", "meganova", "agnes", "aion", "tokenreply", "opper", "glm", "xkiro", "llm7"]),
        "power",
        "max",
      ];
    case "build":
      // Order is decided by what actually answers, verified live on 2026-11-04
      // with /api/ai-health: cloudflare 775ms OK, the gateway OK — while glm
      // hangs past 20s, xkiro reports "model temporarily unavailable", llm7 /
      // dahl / apmix answer "unknown model", and agentrouter returns
      // "unauthorized client". A build used to START on those and burn the
      // run before reaching a provider that works, which is exactly the
      // "starts, two steps, then request failed" failure. Working providers
      // serve first; the rest stay behind them as backups.
      return [
        ...poolInOrder(["cloudflare", "cerebras", "sambanova", "sambanova-gemma", "scaleway", "githubmodels", "mistral", "groq", "openrouter", "pollinations", "bazaarlink", "inceptionlabs", "iteracompute", "opentyphoon", "ollama", "siliconflow", "sarvam", "sealion", "meganova", "agnes", "aion", "tokenreply", "opper", "glm", "xkiro", "llm7", "dahl", "apmix"]),
        "power",
        "max",
      ];
    case "deep":
      return [
        ...poolInOrder(["cloudflare", "cerebras", "sambanova", "sambanova-gemma", "scaleway", "githubmodels", "mistral", "groq", "openrouter", "pollinations", "bazaarlink", "inceptionlabs", "iteracompute", "opentyphoon", "ollama", "siliconflow", "sarvam", "sealion", "meganova", "agnes", "aion", "tokenreply", "opper", "glm", "xkiro", "llm7", "dahl", "apmix"]),
        "max",
        "power",
      ];
    case "game":
      return [];
  }
}

/** The given pool preference order, restricted to pools whose key exists. */
function poolInOrder(preference: string[]): string[] {
  const available = new Set(
    POOL_DEFS.filter((p) => p.configured()).map((p) => p.id),
  );
  return preference.filter((id) => available.has(id));
}

export type PoolHealth = {
  id: string;
  label: string;
  configured: boolean;
  coolingDown: boolean;
  note?: string;
};

/** Admin-only pool status: configuration + live cooldown state. */
export function poolHealth(): PoolHealth[] {
  const pools: PoolHealth[] = POOL_DEFS.map((p) => ({
    id: p.id,
    label: p.label,
    configured: p.configured(),
    coolingDown: isCoolingDown(p.id),
  }));
  pools.push({
    id: "vercel",
    label: "Vercel pool",
    configured: !!getVercelGatewayKey(),
    coolingDown: false,
    note: "Disabled — gateway requires a credit card on file",
  });
  return pools;
}

export function routeRequest(ctx: RouteContext): RouteResult {
  const routeClass = classifyRoute(ctx);
  const access = {
    isPro: ctx.access?.isPro ?? false,
    isOwner: ctx.access?.isOwner,
    isPremium: ctx.access?.isPremium,
    isUltra: ctx.access?.isUltra,
  };

  // Pool backends are credit-gated (slice 4) and open to every plan;
  // gateway classes keep their plan rules via canUseModel.
  const usable = chainFor(routeClass).filter(
    (id) => isPoolModelId(id) || canUseModel(id, access),
  );
  // Health decides the order; a cooling-down provider is last resort, not
  // removed, so a single health regression can never leave a run with nowhere
  // to go.
  let chain = byHealth(usable);
  // Ultra-only Fable pick: an Ultra user who picked a Fable model in the
  // section selector gets it — and ONLY it. The chain is the picked model alone,
  // so a Fable failure surfaces as an honest error instead of silently
  // switching to another model (no Auto fallback for this send). The
  // handler must have approved the pick (fableAllowed === true, decided
  // from Ultra access + the $2 monthly limit + the key being configured);
  // anything else is ignored here and serves on Auto.
  if (
    ctx.requestedModel &&
    isFableModelId(ctx.requestedModel) &&
    ctx.fableAllowed === true &&
    access.isUltra === true &&
    getCoarenaKey()
  ) {
    chain = [ctx.requestedModel];
  }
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
 * The full ordered `chain` rides along so the caller can fall back to the
 * next candidate when the head provider fails; `modelId` stays chain[0]
 * exactly as before.
 */
export function resolveRoutedModelId(
  body: { model?: string | null; mode?: string; reasoning?: string },
  ctx: Omit<RouteContext, "requestedModel" | "access"> & {
    access: RouteContext["access"];
  },
): { modelId: string; routeClass: RouteClass; chain: string[] } {
  if (isOwnKeyModel(body.model)) {
    // Own-key runs serve on the user's key only: the chain is the model
    // itself, so no house provider ever sits behind it as a fallback.
    return {
      modelId: body.model as string,
      routeClass: "build",
      chain: [body.model as string],
    };
  }
  const result = routeRequest({
    ...ctx,
    mode: body.mode,
    reasoning: body.reasoning,
    requestedModel: body.model ?? null,
  });
  return { modelId: result.modelId, routeClass: result.routeClass, chain: result.chain };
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

