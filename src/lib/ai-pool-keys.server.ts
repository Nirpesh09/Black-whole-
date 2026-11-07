// Pool keys from the owner's own saved provider connections.
//
// The router's pools normally read `<NAME>_API_KEY` from the environment. That
// means adding a provider needed a deploy-time secret, which is why the agent
// was running on one or two working backends. The owner can already connect a
// provider in the app (Providers → paste key → verified, encrypted, stored).
// This module makes the router USE those connections: the key is decrypted
// server-side, cached for a few minutes, and handed to the pool that matches
// the provider. Add a key in the UI and the next run can be served by it — no
// deploy, no code change.
//
// Scope: owner/admin connections only, decrypted in memory, never logged and
// never sent to a browser.

import { agentRunsDb } from "@/lib/agent-runs.server";
import { decryptSecret } from "@/lib/provider-crypto.server";

/** provider id in the catalog -> env var name the pool reads. */
const PROVIDER_ENV: Record<string, string> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  google: "GOOGLE_API_KEY",
  groq: "GROQ_API_KEY",
  mistral: "MISTRAL_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
  together: "TOGETHER_API_KEY",
  nvidia: "NVIDIA_API_KEY",
  cerebras: "CEREBRAS_API_KEY",
  githubmodels: "GITHUB_MODELS_TOKEN",
  cloudflare: "CLOUDFLARE_API_TOKEN",
  zai: "ZAI_API_KEY",
  glm: "ZAI_API_KEY",
  "bazaarlink": "BAZAARLINK_API_KEY",
  "llm7": "LLM7_API_KEY",
  "ifm-horizon": "IFM_API_KEY",
  "vikasit": "VIKASIT_API_KEY",
  "nara-router": "NARA_API_KEY",
  "iteracompute": "ITERACOMPUTE_API_KEY",
  "tokenrouter": "TOKENROUTER_API_KEY",
  "gonkabroker": "GONKABROKER_API_KEY",
  "tokenharbor": "TOKENHARBOR_API_KEY",
  "freeinference": "FREEINFERENCE_API_KEY",
  "nscale": "NSCALE_API_KEY",
  "inferx": "INFERX_API_KEY",
  "modelscope": "MODELSCOPE_API_KEY",
  "siliconflow": "SILICONFLOW_API_KEY",
  "dashscope-intl": "DASHSCOPE_API_KEY",
  "tencent-tokenhub": "TENCENT_TOKENHUB_API_KEY",
  "moark": "MOARK_API_KEY",
  "routeway": "ROUTEWAY_API_KEY",
  "simplellm": "SIMPLELLM_API_KEY",
  "bluesminds": "BLUESMINDS_API_KEY",
  "atria-asi": "ATRIA_API_KEY",
  "aionlabs": "AIONLABS_API_KEY",
  "airforce": "AIRFORCE_API_KEY",
  "kilo": "KILO_API_KEY",
  "opencode-zen": "OPENCODE_ZEN_API_KEY",
  "intern-discovery": "INTERN_API_KEY",
  "agnes-apihub": "AGNES_API_KEY",
  "amd-radeon": "AMD_RADEON_API_KEY",
  "longcat": "LONGCAT_API_KEY",
  "deepinfra": "DEEPINFRA_API_KEY",
};

const overrides = new Map<string, string>();
let loadedAt = 0;
const TTL_MS = 5 * 60_000;

/** Named key from a saved connection, if one has been added. */
export function poolKeyOverride(name: string): string | null {
  return overrides.get(name) ?? null;
}

/**
 * Load the owner/admin connections once per TTL. Never throws: a key cache is
 * an optimisation, and a failed load must not break a run (the env key, if
 * any, still applies).
 */
export async function hydratePoolKeys(force = false): Promise<void> {
  if (!force && Date.now() - loadedAt < TTL_MS) return;
  try {
    const db = agentRunsDb();
    const { data: roles } = await db
      .from("user_roles")
      .select("user_id, role")
      .in("role", ["owner", "admin", "super_admin"]);
    const ownerIds = ((roles ?? []) as Array<{ user_id?: string }>)
      .map((r) => r.user_id)
      .filter((id): id is string => !!id);
    if (!ownerIds.length) {
      loadedAt = Date.now();
      return;
    }
    const { data: rows } = await db
      .from("user_provider_connections")
      .select("provider, encrypted_key, verified_at")
      .in("user_id", ownerIds)
      .order("updated_at", { ascending: false })
      .limit(50);
    for (const row of (rows ?? []) as Array<{
      provider?: string;
      encrypted_key?: string;
      verified_at?: string | null;
    }>) {
      const env = row.provider ? PROVIDER_ENV[row.provider] : undefined;
      if (!env || !row.encrypted_key) continue;
      try {
        const key = decryptSecret(row.encrypted_key);
        if (key && key.length > 8) overrides.set(env, key);
      } catch {
        /* an undecryptable key is simply not used */
      }
    }
    loadedAt = Date.now();
  } catch {
    loadedAt = Date.now();
  }
}
