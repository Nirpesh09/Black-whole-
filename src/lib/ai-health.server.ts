// Autonomous provider health — the part of the router that keeps working when
// nobody is watching.
//
// Every AI backend the product can use is probed with a one-word request, and
// the result (ok / latency / error) is recorded in the router's live health
// table, which decides the order candidates are tried in. So the product never
// depends on a human noticing that Groq is down or that a pool silently started
// answering "unknown model": it learns, demotes, and switches on its own.
//
// The snapshot is persisted (durable_settings) and re-seeded on a cold worker,
// so a fresh isolate starts from the last known picture instead of rediscovering
// a dead provider on a user's build.

import { generateText, stepCountIs, tool } from "ai";
import { z } from "zod";
import { getModelProvider } from "@/lib/ai-gateway.server";
import { describeAiError, isUnknownModelFailure, toFailKind } from "@/lib/ai-errors";
import { hydratePoolKeys } from "@/lib/ai-pool-keys.server";
import {
  POOL_DEFS,
  providerHealthSnapshot,
  recordProviderResult,
  seedProviderHealth,
} from "@/lib/ai-router.server";

const PROBE_PROMPT = "Reply with the single word OK.";
const PROBE_TIMEOUT_MS = 15_000;
const SETTINGS_KEY = "ai_provider_health";
/** Probe at most this often, however the probes are triggered. */
const REFRESH_EVERY_MS = 10 * 60_000;

let lastRefreshAt = 0;

export type ProbeResult = {
  id: string;
  label: string;
  configured: boolean;
  ok: boolean;
  ms: number;
  text?: string;
  error?: string;
  /**
   * True when the provider actually called a tool during the probe, false
   * when it answered prose without one. The build agent needs tool calls,
   * so a provider that can talk but cannot call tools is not "fully
   * healthy" for a build — the best-provider selector treats
   * toolCapable === false as unusable for build/edit/deep runs.
   */
  toolCapable?: boolean;
};

export async function probePool(
  id: string,
  label: string,
  configured: boolean,
): Promise<ProbeResult> {
  if (!configured) return { id, label, configured, ok: false, ms: 0, error: "not configured" };
  const started = Date.now();
  try {
    const provider = getModelProvider(id);
    if (!provider) {
      return { id, label, configured, ok: false, ms: 0, error: "provider not available" };
    }
    // First probe: can it call a tool? A one-word prose reply proves the
    // provider is up, but the build agent needs tool calls — a provider
    // that only ever answers in prose is exactly the "replied without
    // running anything" failure, so liveness alone must not mark it healthy.
    try {
      const res = await generateText({
        model: provider,
        prompt: "Call the ping tool once with the word OK, then reply with the single word OK.",
        tools: {
          ping: tool({
            description: "Health-check ping. Call it once with the word OK.",
            inputSchema: z.object({ word: z.string() }),
            execute: async () => "pong",
          }),
        },
        stopWhen: stepCountIs(2),
        maxOutputTokens: 64,
        abortSignal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
      // Tool calls may surface on the result itself (older SDK) or on its
      // steps (newer SDK); check both so the signal is version-proof.
      const toolCallsMade =
        ((res as { toolCalls?: unknown[] }).toolCalls?.length ?? 0) > 0 ||
        ((res as { steps?: Array<{ toolCalls?: unknown[] }> }).steps ?? []).some(
          (s) => (s.toolCalls?.length ?? 0) > 0,
        );
      return {
        id,
        label,
        configured,
        ok: true,
        ms: Date.now() - started,
        text: (res.text ?? "").trim().slice(0, 40),
        toolCapable: toolCallsMade,
      };
    } catch {
      // The provider may not support tools at all (or the tool call
      // failed): fall back to a plain prose probe so liveness is still
      // measured, and record that it cannot call tools.
      const res = await generateText({
        model: provider,
        prompt: PROBE_PROMPT,
        maxOutputTokens: 16,
        abortSignal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
      return {
        id,
        label,
        configured,
        ok: true,
        ms: Date.now() - started,
        text: (res.text ?? "").trim().slice(0, 40),
        toolCapable: false,
      };
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return {
      id,
      label,
      configured,
      ok: false,
      ms: Date.now() - started,
      error: message.slice(0, 240),
    };
  }
}

/** Probe every pool plus the gateway classes and teach the router. */
export async function probeAllProviders(): Promise<ProbeResult[]> {
  // Owner-connected keys count as configured, so a provider added in the app is
  // probed (and used) without any deploy.
  await hydratePoolKeys().catch(() => null);
  const gatewayClasses: Array<[string, string]> = [
    ["power", "Gateway · power"],
    ["max", "Gateway · max"],
    // The game agent's brain. Probed like everything else so a dead NVIDIA
    // endpoint shows up in health instead of as a game build stuck at 0%.
    ["nvidia-game", "Game brain · NVIDIA NIM"],
  ];
  const results = await Promise.all([
    ...POOL_DEFS.map((p) => probePool(p.id, p.label, p.configured())),
    ...gatewayClasses.map(([id, label]) => probePool(id, label, true)),
  ]);
  for (const r of results) {
    if (!r.configured) continue;
    // A failed probe classifies its error the same way a run failure does:
    // a probe that answers "unknown model" / 404 records failKind "dead",
    // so the selector excludes that provider for 24h without waiting for
    // a user run to fail on it first. Before this, probes never passed a
    // failKind, so they could never record "dead" — only run outcomes
    // could, and every cold run re-discovered the dead provider.
    // The dead check runs on the raw error text first: a probe stores only
    // the message string (no status object), so a bare "404 Not Found"
    // would not reach kind "model" in describeAiError and would fall
    // through to "other". A passing probe clears the kind
    // (recordProviderResult drops failKind on ok), so a recovered model is
    // usable again immediately.
    recordProviderResult(
      r.id,
      r.ok,
      r.ms,
      r.error,
      r.toolCapable,
      r.ok
        ? undefined
        : isUnknownModelFailure(r.error)
          ? "dead"
          : toFailKind(describeAiError(r.error).kind, r.error),
    );
  }
  lastRefreshAt = Date.now();
  await persistHealth();
  return results;
}

/** Refresh at most every REFRESH_EVERY_MS; safe to call from any tick. */
export async function refreshProviderHealthIfDue(force = false): Promise<ProbeResult[] | null> {
  if (!force && Date.now() - lastRefreshAt < REFRESH_EVERY_MS) return null;
  return probeAllProviders();
}

async function db() {
  const { agentRunsDb } = await import("@/lib/agent-runs.server");
  return agentRunsDb();
}

export async function persistHealth(): Promise<void> {
  try {
    await loadPersistedHealth();
    await (await db())
      .from("durable_settings")
      .upsert({ key: SETTINGS_KEY, value: JSON.stringify(providerHealthSnapshot()) }, {
        onConflict: "key",
      });
  } catch {
    /* health is a cache: a failed write never breaks a run */
  }
}

/**
 * Persist the health snapshot right now, fire-and-forget. Run outcomes
 * call this after every attempt, so a failure on one isolate is visible
 * to the next run on any other isolate. Deliberately NOT debounced: the
 * whole point is cross-isolate visibility, and a delayed write may never
 * fire if the isolate freezes — a dropped write is exactly the bug this
 * fixes (the selector re-picking the same dead provider on every retry).
 * One single-row upsert per attempt is negligible, and it never throws.
 *
 * Before this existed, persistHealth() was only called from
 * probeAllProviders() — so a provider that failed during a real user run
 * was demoted only in that isolate's memory, and the next retry (likely
 * on a fresh isolate) picked the same dead provider as "best" again.
 */
export function persistHealthSoon(): void {
  persistHealth().catch(() => undefined);
}

export async function loadPersistedHealth(): Promise<void> {
  try {
    const { data } = await (await db())
      .from("durable_settings")
      .select("value")
      .eq("key", SETTINGS_KEY)
      .maybeSingle();
    const raw = (data as { value?: string } | null)?.value;
    if (!raw) return;
    seedProviderHealth(JSON.parse(raw));
  } catch {
    /* ignore: unknown health just means preference order until the first probe */
  }
}
