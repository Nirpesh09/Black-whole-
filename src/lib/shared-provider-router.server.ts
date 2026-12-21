import { POOL_DEFS, isPoolModelId, providerCoolingDown } from "./ai-router.server";
import {
  isGatewayLastResortConfigured,
  providerSupportsStructuredOutputs,
} from "./ai-gateway.server";
import type { ProviderCandidateInput } from "./best-provider.server";
export function sharedProviderCandidates(ids: readonly string[]): ProviderCandidateInput[] {
  const gateway = isGatewayLastResortConfigured();
  return [...new Set(ids)].map((id) => ({
    id,
    configured: isPoolModelId(id)
      ? (POOL_DEFS.find((pool) => pool.id === id)?.configured() ?? false)
      : gateway,
    supportsStructuredOutputs: providerSupportsStructuredOutputs(id),
    coolingDown: providerCoolingDown(id),
  }));
}

/**
 * Alert the owner only when the entire eligible Auto work pool is unavailable.
 * A successful alternate provider is not an outage. Keep details in the admin
 * screen and use an atomic, daily dedup row to prevent visitor-triggered spam.
 * This never claims that every individual API account has exhausted its quota.
 */
export async function notifyAutoProviderOutage(ids: readonly string[]): Promise<void> {
  try {
    const { providerHealthSnapshot } = await import("./ai-router.server");
    const { selectBestProvider } = await import("./best-provider.server");
    const candidates = sharedProviderCandidates(ids);
    if (!candidates.some((candidate) => candidate.configured)) return;
    const selection = selectBestProvider({
      routeClass: "build",
      candidates,
      health: providerHealthSnapshot(),
    });
    if (!selection.noHealthyProvider) return;
    const { agentRunsDb } = await import("./agent-runs.server");
    const { sendWatcherAlert } = await import("./watcher.server");
    const day = new Date().toISOString().slice(0, 10);
    const key = "ai_auto_provider_outage:" + day;
    const { data, error } = await agentRunsDb()
      .from("durable_settings")
      .upsert(
        { key, value: JSON.stringify({ detectedAt: Date.now() }) },
        { onConflict: "key", ignoreDuplicates: true },
      )
      .select("key")
      .maybeSingle();
    if (error || !data) return;
    await sendWatcherAlert(
      "Black Whole: AI work provider pool unavailable",
      "<p>No eligible Auto work model was selectable at the time of the request. Open the admin API Usage screen for current provider health.</p><p>This is not proof that every individual API balance is exhausted.</p>",
    );
  } catch {
    // A diagnostic delivery problem must never break the user's agent.
  }
}
