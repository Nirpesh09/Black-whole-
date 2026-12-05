// Health-based best-provider selection for the Normal Agent.
//
// This replaces the old blind chain for house runs (Model Auto): the backend
// no longer walks up to 10 providers in a fixed order hoping one answers.
// Instead, for every prompt it picks the ONE provider that is currently the
// healthiest for that prompt's route, with up to two healthy backups.
//
// "Healthy" means, in order:
//   1. Configured (a key exists for it) and, for build/edit/deep routes,
//      able to return structured outputs / call tools.
//   2. Recently proven healthy: it answered (fastest first), or its health
//      is unknown (never tried / cold worker) — unknown is still selectable,
//      because a cold worker must be able to serve.
//   3. NOT cooling down, and NOT recently failed. A failure older than
//      FAILURE_STALE_MS is treated as unknown again, so a provider that
//      recovered is not wedged out forever while the health probe catches up.
//   4. For tool routes, a provider that was probed and answered WITHOUT
//      calling tools (toolCapable === false) is not selectable — it can talk,
//      but it cannot build.
//
// The module is pure: it takes the candidate list and a health snapshot and
// returns a ranking. No network, no database, no probing here — the health
// snapshot comes from the router's table, which is fed by run outcomes and
// by /api/ai-health probes. That keeps selection fast and quota-free on
// every chat request: no live probe per prompt.
//
// A prose-only round is NOT a success: build-chat records it as a failure
// (noteAttempt false), which demotes that provider in the health table, so
// the next round — and the next user — automatically picks a different best.

import type { RouteClass } from "@/lib/ai-router.server";

/** A run may try the best provider plus this many healthy backups, total. */
export const MAX_BEST_PROVIDER_ATTEMPTS = 3;

/** A recorded failure stops counting after this long (matches the 10-minute cooldown window). */
export const FAILURE_STALE_MS = 10 * 60 * 1000;

/**
 * An auth failure (bad/revoked key) stops counting only after this long.
 * A bad key never heals by waiting a few minutes, so the provider stays
 * excluded for a full day — on every isolate, via the persisted snapshot.
 */
export const AUTH_FAILURE_STALE_MS = 24 * 60 * 60 * 1000;

/** A recorded success stops counting after this long (matches health seeding). */
export const SUCCESS_STALE_MS = 6 * 60 * 60 * 1000;

/** Honest error when nothing selectable remains — never masked as a generic failure. */
export const NO_HEALTHY_PROVIDER_MESSAGE =
  "No healthy AI provider is available right now for this task. Every configured provider is down, cooling down, or out of quota — please try again in a few minutes.";

/** Build/edit/deep runs must act (tools, files, commands); ask/game runs may just answer. */
export function routeNeedsToolCalls(routeClass: RouteClass): boolean {
  return routeClass === "build" || routeClass === "edit" || routeClass === "deep";
}

/**
 * Capability of the model behind each pool id (1 = light, 2 = strong,
 * 3 = frontier), from the model each pool serves in ai-gateway.server.ts:
 *   3 — agentrouter (gpt-4o), apmix (claude-sonnet-4-6), mistral
 *       (mistral-large-latest), dahl (GLM-5.3-Flash), glm (glm-4.5-flash),
 *       openrouter (deepseek-chat-v3.1), xkiro (qwen3-coder-plus).
 *   2 — sambanova/cerebras (gpt-oss-120b), groq/scaleway/cloudflare
 *       (llama-3.3-70b), sealion (SEA-LION 70B), sarvam (sarvam-105b),
 *       aion (aion-3.5), ollama (gemma4:31b), opentyphoon (typhoon 30b),
 *       iteracompute (qwen 27b), sambanova-gemma/opper (gemma-4-31B),
 *       githubmodels/llm7 (gpt-4o-mini), inceptionlabs (mercury-3),
 *       tokenreply (nemotron-3.5-super).
 *   1 — pollinations, bazaarlink (qwen3.7-flash), siliconflow (Qwen3-8B),
 *       meganova (manta-mini), agnes (agnes-2.5-flash).
 * Unknown ids score 1: a pool whose model is not listed here never outranks
 * a known strong one. This is a static ranking of model class, not a live
 * benchmark — health still decides first (a dead frontier model is
 * useless); capability only breaks ties among providers that are actually
 * usable, and only when the caller asks for it (High/Max runs).
 */
export const PROVIDER_CAPABILITY: Record<string, number> = {
  agentrouter: 3,
  apmix: 3,
  mistral: 3,
  dahl: 3,
  glm: 3,
  openrouter: 3,
  xkiro: 3,
  sambanova: 2,
  cerebras: 2,
  groq: 2,
  scaleway: 2,
  cloudflare: 2,
  sealion: 2,
  sarvam: 2,
  aion: 2,
  ollama: 2,
  opentyphoon: 2,
  iteracompute: 2,
  "sambanova-gemma": 2,
  opper: 2,
  githubmodels: 2,
  llm7: 2,
  inceptionlabs: 2,
  tokenreply: 2,
  pollinations: 1,
  bazaarlink: 1,
  siliconflow: 1,
  meganova: 1,
  agnes: 1,
};

export function providerCapability(id: string): number {
  return PROVIDER_CAPABILITY[id] ?? 1;
}

export type ProviderHealthInput = {
  ok: boolean;
  /** Last observed latency in ms (0 when unknown). */
  ms: number;
  /** Epoch ms of the last observation. */
  at: number;
  okStreak?: number;
  failStreak?: number;
  /**
   * True when a probe observed this provider actually calling a tool,
   * false when it answered prose without one, undefined when untested.
   */
  toolCapable?: boolean;
  /**
   * What the last failure was ("auth" = bad/revoked key, "capacity" =
   * provider out of credits / rate-limited / overloaded, "dead" = the
   * backend answered 404 / "unknown model" for this model id), when ok is
   * false. A capacity failure excludes the provider for minutes
   * (FAILURE_STALE_MS) — long enough to stop re-picking it, short enough
   * to recover. "dead" and "auth" exclude it for 24h (see tierOf): that
   * model id will not start existing by waiting.
   */
  failKind?: "auth" | "request" | "capacity" | "dead" | "other";
};

export type ProviderCandidateInput = {
  /** Router mode id, e.g. "sambanova", "power", "google/gemini-3-flash-preview". */
  id: string;
  configured: boolean;
  supportsStructuredOutputs: boolean;
  coolingDown: boolean;
};

export type ProviderTier =
  | "healthy"
  | "unknown"
  | "failed"
  | "cooling-down"
  | "unsupported"
  | "not-configured";

export type RankedProvider = {
  id: string;
  tier: ProviderTier;
  /** Latency of the last healthy observation (0 when unknown). */
  ms: number;
  /** True when this provider may be picked for this run. */
  selectable: boolean;
  reason: string;
};

export type BestProviderSelection = {
  /** The single best provider id, or null when none is selectable. */
  best: string | null;
  /** Best first, at most MAX_BEST_PROVIDER_ATTEMPTS ids. */
  attempts: string[];
  ranked: RankedProvider[];
  excluded: Array<{ id: string; reason: string }>;
  noHealthyProvider: boolean;
  reason: string;
};

function tierOf(
  candidate: ProviderCandidateInput,
  state: ProviderHealthInput | undefined,
  needsTools: boolean,
  now: number,
): { tier: ProviderTier; selectable: boolean; reason: string; ms: number } {
  if (!candidate.configured) {
    return { tier: "not-configured", selectable: false, reason: "no key configured", ms: 0 };
  }
  if (needsTools && !candidate.supportsStructuredOutputs) {
    return {
      tier: "unsupported",
      selectable: false,
      reason: "cannot return structured outputs / call tools",
      ms: 0,
    };
  }
  if (candidate.coolingDown) {
    return { tier: "cooling-down", selectable: false, reason: "cooling down after failures", ms: 0 };
  }
  if (!state) {
    return { tier: "unknown", selectable: true, reason: "never observed — cold start", ms: 0 };
  }
  const age = now - state.at;
  // A provider proven unable to call tools is never selectable for a
  // tool route — even when its last failure is stale. Only positive
  // evidence (a probe or a run that actually called tools) clears it.
  if (needsTools && state.toolCapable === false) {
    return {
      tier: "failed",
      selectable: false,
      reason: "answered before but never called tools",
      ms: state.ms,
    };
  }
  if (!state.ok) {
    // An auth failure (bad/revoked key) never heals by waiting: exclude
    // the provider for a full day, so the next run — on any worker —
    // picks a different best instead of re-trying the dead key. A "dead"
    // failure (the backend answered 404 / "unknown model" for this model
    // id) is equally permanent — that model will not start existing on
    // that provider by waiting — so it gets the same 24h exclusion.
    // Anything else is only excluded while the failure is fresh: a
    // "request" (bad request shape) or "capacity" failure older than
    // FAILURE_STALE_MS is treated as unknown again.
    if (
      (state.failKind === "auth" || state.failKind === "dead") &&
      age <= AUTH_FAILURE_STALE_MS
    ) {
      return {
        tier: "failed",
        selectable: false,
        reason:
          state.failKind === "dead"
            ? "model unknown on this provider — excluded for 24h"
            : "key rejected (auth) — excluded for 24h",
        ms: 0,
      };
    }
    // Any other stale failure is not evidence any more: the provider may
    // have recovered, so it becomes selectable again as "unknown".
    if (age > FAILURE_STALE_MS) {
      return { tier: "unknown", selectable: true, reason: "last failure is stale — retryable", ms: 0 };
    }
    return { tier: "failed", selectable: false, reason: "failed recently", ms: 0 };
  }
  if (age > SUCCESS_STALE_MS) {
    return { tier: "unknown", selectable: true, reason: "last success is stale", ms: 0 };
  }
  return { tier: "healthy", selectable: true, reason: "healthy", ms: state.ms };
}

const TIER_ORDER: Record<ProviderTier, number> = {
  healthy: 0,
  unknown: 1,
  failed: 2,
  "cooling-down": 3,
  unsupported: 4,
  "not-configured": 5,
};

/**
 * Rank every candidate for this route. Healthy first (fastest first, and
 * tool-proven before untested), then unknown, then the unusable rest.
 * The input order is the stable tie-break inside a tier.
 *
 * When preferCapability is true (High/Max runs), the strongest model wins
 * inside a tier before latency does: the user pays for the best AI
 * available, not the fastest answer. Health still decides first — a dead
 * frontier model never outranks a healthy weaker one — and a provider
 * that answers prose without tools is still demoted by the attempt loop.
 */
export function rankProviders(
  candidates: ProviderCandidateInput[],
  health: Record<string, ProviderHealthInput>,
  routeClass: RouteClass,
  now: number = Date.now(),
  preferCapability = false,
): RankedProvider[] {
  const needsTools = routeNeedsToolCalls(routeClass);
  return candidates
    .map((candidate, index) => {
      const t = tierOf(candidate, health[candidate.id], needsTools, now);
      return { candidate, index, ...t };
    })
    .sort((a, b) => {
      if (TIER_ORDER[a.tier] !== TIER_ORDER[b.tier]) {
        return TIER_ORDER[a.tier] - TIER_ORDER[b.tier];
      }
      // Inside a tier on High/Max: the strongest model wins before latency.
      if (preferCapability) {
        const cap = providerCapability(b.candidate.id) - providerCapability(a.candidate.id);
        if (cap !== 0) return cap;
      }
      // Inside "healthy": a provider proven to call tools outranks an
      // untested one; then fastest wins; then the given order.
      if (a.tier === "healthy") {
        const aTools = health[a.candidate.id]?.toolCapable === true ? 0 : 1;
        const bTools = health[b.candidate.id]?.toolCapable === true ? 0 : 1;
        if (aTools !== bTools) return aTools - bTools;
        if (a.ms !== b.ms) return a.ms - b.ms;
      }
      return a.index - b.index;
    })
    .map(({ candidate, tier, ms, selectable, reason }) => ({
      id: candidate.id,
      tier,
      ms,
      selectable,
      reason,
    }));
}

/**
 * Pick the single best provider for this prompt, plus healthy backups.
 * Returns noHealthyProvider when nothing is selectable at all — the caller
 * must surface that honestly instead of running a doomed chain.
 */
export function selectBestProvider(input: {
  routeClass: RouteClass;
  candidates: ProviderCandidateInput[];
  health: Record<string, ProviderHealthInput>;
  now?: number;
  maxAttempts?: number;
  /** High/Max: prefer the strongest healthy model over the fastest one. */
  preferCapability?: boolean;
}): BestProviderSelection {
  const now = input.now ?? Date.now();
  const maxAttempts = input.maxAttempts ?? MAX_BEST_PROVIDER_ATTEMPTS;
  const ranked = rankProviders(
    input.candidates,
    input.health,
    input.routeClass,
    now,
    input.preferCapability ?? false,
  );
  const selectable = ranked.filter((r) => r.selectable);
  const attempts = selectable.slice(0, maxAttempts).map((r) => r.id);
  const excluded = ranked
    .filter((r) => !r.selectable)
    .map((r) => ({ id: r.id, reason: `${r.tier}: ${r.reason}` }));
  const best = attempts[0] ?? null;
  return {
    best,
    attempts,
    ranked,
    excluded,
    noHealthyProvider: attempts.length === 0,
    reason: best
      ? `best provider is ${best} (${ranked.find((r) => r.id === best)?.tier ?? "unknown"}${input.preferCapability ? `, capability ${providerCapability(best)}` : ""})`
      : "no selectable provider: every configured provider is failed, cooling down, or cannot call tools",
  };
}
