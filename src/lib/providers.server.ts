import { createHash, createHmac } from "node:crypto";

/**
 * Real provider verification.
 *
 * Every provider below is checked with an actual authenticated HTTP request to
 * that provider's own model-listing endpoint. The model list we store is the
 * list the provider really returned — nothing is hardcoded or assumed.
 */

export type ApiFormat = "openai" | "anthropic" | "google" | "bedrock" | "custom";

export type ProviderDef = {
  id: string;
  name: string;
  format: ApiFormat;
  baseUrl?: string;
  keyPlaceholder: string;
  /** Where the user's real usage lives when the API does not expose it. */
  dashboard: string;
  /** True when the provider exposes a real usage/credit endpoint we can read. */
  usageEndpoint?: boolean;
  help?: string;
};

export const PROVIDERS: ProviderDef[] = [
  {
    id: "openai",
    name: "OpenAI",
    format: "openai",
    baseUrl: "https://api.openai.com/v1",
    keyPlaceholder: "sk-…",
    dashboard: "https://platform.openai.com/usage",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    format: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    keyPlaceholder: "sk-ant-…",
    dashboard: "https://console.anthropic.com/settings/usage",
  },
  {
    id: "google",
    name: "Google AI Studio",
    format: "google",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    keyPlaceholder: "AIza…",
    dashboard: "https://aistudio.google.com/app/apikey",
  },
  {
    id: "mistral",
    name: "Mistral",
    format: "openai",
    baseUrl: "https://api.mistral.ai/v1",
    keyPlaceholder: "…",
    dashboard: "https://console.mistral.ai/usage",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    format: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    keyPlaceholder: "sk-or-…",
    dashboard: "https://openrouter.ai/credits",
    usageEndpoint: true,
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    format: "openai",
    baseUrl: "https://api.deepseek.com/v1",
    keyPlaceholder: "sk-…",
    dashboard: "https://platform.deepseek.com/usage",
    usageEndpoint: true,
  },
  {
    id: "together",
    name: "Together AI",
    format: "openai",
    baseUrl: "https://api.together.xyz/v1",
    keyPlaceholder: "…",
    dashboard: "https://api.together.ai/settings/billing",
  },
  {
    id: "bedrock",
    name: "Amazon Bedrock",
    format: "bedrock",
    keyPlaceholder: "AKIA…:secret:us-east-1",
    dashboard: "https://console.aws.amazon.com/billing/home#/bills",
    help: "Paste as accessKeyId:secretAccessKey:region",
  },
  {
    id: "custom",
    name: "Custom provider",
    format: "custom",
    keyPlaceholder: "your API key",
    dashboard: "",
    help: "Any OpenAI- or Anthropic-compatible endpoint",
  },
];

export function providerDef(id: string) {
  return PROVIDERS.find((p) => p.id === id);
}

export type VerifyResult = { ok: true; models: string[] } | { ok: false; error: string };

async function readError(res: Response) {
  const text = await res.text().catch(() => "");
  try {
    const j = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
    const e = typeof j.error === "string" ? j.error : j.error?.message;
    return `${res.status} ${e ?? j.message ?? text.slice(0, 200)}`;
  } catch {
    return `${res.status} ${text.slice(0, 200) || res.statusText}`;
  }
}

/** SigV4-signed GET, used for the real Bedrock ListFoundationModels call. */
function sigv4Headers(opts: {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  host: string;
  path: string;
}) {
  const service = "bedrock";
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = createHash("sha256").update("").digest("hex");
  const canonical = [
    "GET",
    opts.path,
    "",
    `host:${opts.host}\n` + `x-amz-date:${amzDate}\n`,
    "host;x-amz-date",
    payloadHash,
  ].join("\n");
  const scope = `${dateStamp}/${opts.region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    createHash("sha256").update(canonical).digest("hex"),
  ].join("\n");
  const hmac = (k: Buffer | string, d: string) => createHmac("sha256", k).update(d).digest();
  const signing = hmac(
    hmac(hmac(hmac(`AWS4${opts.secretAccessKey}`, dateStamp), opts.region), service),
    "aws4_request",
  );
  const signature = createHmac("sha256", signing).update(stringToSign).digest("hex");
  return {
    "x-amz-date": amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${opts.accessKeyId}/${scope}, SignedHeaders=host;x-amz-date, Signature=${signature}`,
  };
}

/** Makes a REAL authenticated call and returns the provider's own model list. */
export async function verifyProvider(opts: {
  provider: string;
  apiKey: string;
  baseUrl?: string;
  format?: ApiFormat;
}): Promise<VerifyResult> {
  const def = providerDef(opts.provider);
  const format = opts.format ?? def?.format ?? "openai";
  const base = (opts.baseUrl || def?.baseUrl || "").replace(/\/$/, "");

  try {
    if (format === "bedrock") {
      const [accessKeyId, secretAccessKey, region = "us-east-1"] = opts.apiKey.split(":");
      if (!accessKeyId || !secretAccessKey) {
        return { ok: false, error: "Expected accessKeyId:secretAccessKey:region" };
      }
      const host = `bedrock.${region}.amazonaws.com`;
      const path = "/foundation-models";
      const res = await fetch(`https://${host}${path}`, {
        headers: sigv4Headers({ accessKeyId, secretAccessKey, region, host, path }),
      });
      if (!res.ok) return { ok: false, error: await readError(res) };
      const json = (await res.json()) as { modelSummaries?: { modelId: string }[] };
      return { ok: true, models: (json.modelSummaries ?? []).map((m) => m.modelId) };
    }

    if (format === "anthropic") {
      const res = await fetch(`${base || "https://api.anthropic.com/v1"}/models`, {
        headers: { "x-api-key": opts.apiKey, "anthropic-version": "2023-06-01" },
      });
      if (!res.ok) return { ok: false, error: await readError(res) };
      const json = (await res.json()) as { data?: { id: string }[] };
      return { ok: true, models: (json.data ?? []).map((m) => m.id) };
    }

    if (format === "google") {
      const res = await fetch(`${base}/models?key=${encodeURIComponent(opts.apiKey)}`);
      if (!res.ok) return { ok: false, error: await readError(res) };
      const json = (await res.json()) as { models?: { name: string }[] };
      return {
        ok: true,
        models: (json.models ?? []).map((m) => m.name.replace(/^models\//, "")),
      };
    }

    // OpenAI-compatible (also used for "custom" endpoints).
    if (!base) return { ok: false, error: "A base URL is required for this provider" };
    const res = await fetch(`${base}/models`, {
      headers: { Authorization: `Bearer ${opts.apiKey}` },
    });
    if (!res.ok) return { ok: false, error: await readError(res) };
    const json = (await res.json()) as { data?: { id: string }[] };
    const models = (json.data ?? []).map((m) => m.id);
    if (!models.length) return { ok: false, error: "The endpoint returned no models" };
    return { ok: true, models };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export type ProviderUsage =
  | { kind: "numbers"; label: string; used?: number; limit?: number | null; currency?: string }
  | { kind: "dashboard"; label: string; url: string };

/** Reads the provider's REAL usage endpoint where one exists. */
export async function fetchProviderUsage(opts: {
  provider: string;
  apiKey: string;
  baseUrl?: string;
}): Promise<ProviderUsage | null> {
  const def = providerDef(opts.provider);
  try {
    if (opts.provider === "openrouter") {
      const res = await fetch("https://openrouter.ai/api/v1/key", {
        headers: { Authorization: `Bearer ${opts.apiKey}` },
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        data?: { usage?: number; limit?: number | null };
      };
      return {
        kind: "numbers",
        label: "OpenRouter credits",
        used: json.data?.usage,
        limit: json.data?.limit ?? null,
        currency: "USD",
      };
    }
    if (opts.provider === "deepseek") {
      const res = await fetch("https://api.deepseek.com/user/balance", {
        headers: { Authorization: `Bearer ${opts.apiKey}` },
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        balance_infos?: { total_balance: string; currency: string }[];
      };
      const info = json.balance_infos?.[0];
      if (!info) return null;
      return {
        kind: "numbers",
        label: "DeepSeek balance",
        used: undefined,
        limit: Number(info.total_balance),
        currency: info.currency,
      };
    }
  } catch {
    return null;
  }
  if (def?.dashboard) {
    return { kind: "dashboard", label: `Usage tracked in your ${def.name} dashboard`, url: def.dashboard };
  }
  return null;
}
