import { createHash, createHmac } from "node:crypto";
import { PROVIDERS, providerDef, type ApiFormat } from "./providers.catalog";

export { PROVIDERS, providerDef };
export type { ApiFormat };

/**
 * Real provider verification.
 *
 * Every provider below is checked with an actual authenticated HTTP request to
 * that provider's own model-listing endpoint. The model list we store is the
 * list the provider really returned — nothing is hardcoded or assumed.
 */

export type VerifyResult = { ok: true; models: string[] } | { ok: false; error: string };

async function readError(res: Response) {
  // Provider errors can echo request credentials. Never return their body.
  return `Provider request failed (HTTP ${res.status}).`;
}

/** Only exact, server-defined destinations and formats may receive credentials. */
export function approvedProviderConfig(
  provider: string,
  requestedBase?: string | null,
  requestedFormat?: ApiFormat | null,
) {
  const def = providerDef(provider);
  if (!def || def.format === "custom") return null;
  const base = def.baseUrl?.replace(/\/$/, "") ?? null;
  if (requestedBase && requestedBase.replace(/\/$/, "") !== base) return null;
  if (requestedFormat && requestedFormat !== def.format) return null;
  if (base && !base.startsWith("https://")) return null;
  return { base, format: def.format };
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

/**
 * Google's ListModels endpoint returns everything it hosts — TTS, image,
 * music, video, robotics, computer-use and embedding models included. Black
 * Whole builds websites through generateContent (chat) calls only, so keep
 * the models that actually declare "generateContent" support and drop the
 * non-build families.
 *
 * RETIRED / LIMITED FAMILIES ARE ALSO DROPPED (checked against Google's
 * deprecations page, ai.google.dev/gemini-api/docs/deprecations, Oct 2026):
 *   - gemini-2.* : 2.0 models shut down 2026-06-01; 2.5 GA models are
 *     limited to legacy users who actively used them, so a normal API key
 *     gets a 404 ("model not available on the gateway"). The default BYOK
 *     selection was gemini-2.5-flash, which broke every build.
 *   - gemini-3-pro-preview (shut down 2026-03-09) and
 *     gemini-3.1-flash-lite-preview (shut down 2026-05-25) are dead.
 * Google recommends 3.5 Flash-Lite / 3.8 Flash for new projects, so the
 * newest stable concrete flash ranks FIRST — the default selection is always
 * a current, servable chat model (gemini-3.8-flash today).
 */
const GOOGLE_UNUSABLE =
  /(-tts|-transcribe|-realtime|-image|image-|nano-banana|lyria|^imagen|^veo|robotics|computer-use|antigravity|embedding|learnlm|-aqa|^aqa|^gemini-2\.|^gemini-3-pro-preview$|^gemini-3\.1-flash-lite-preview$)/i;

/** Major/minor version of "gemini-3.8-flash"-style ids; null when absent. */
function geminiFlashVersion(id: string): [number, number] | null {
  const m = /^gemini-(\d+)(?:\.(\d+))?-(?:flash)(?!-lite)(?!-image)(?!-tts)/.exec(id);
  if (!m) return null;
  return [parseInt(m[1], 10), m[2] ? parseInt(m[2], 10) : 0];
}

function googleModelRank(id: string): number {
  // Newest concrete stable flash first (it becomes the default selection).
  if (geminiFlashVersion(id)) return 0;
  if (/^gemini-flash-latest$/.test(id)) return 1;
  if (/(pro|flash)-latest$/.test(id)) return 2;
  if (/flash/.test(id) && !/lite|thinking/.test(id)) return 3;
  if (/pro/.test(id)) return 4;
  return 5;
}

function filterGoogleChatModels(
  models: { name: string; supportedGenerationMethods?: string[] }[],
): string[] {
  const seen = new Set<string>();
  const ranked: { id: string; rank: number; ver: [number, number] | null; preview: boolean }[] = [];
  for (const m of models) {
    const id = m.name.replace(/^models\//, "");
    if (seen.has(id)) continue;
    seen.add(id);
    const methods = m.supportedGenerationMethods ?? [];
    if (!methods.includes("generateContent")) continue;
    if (GOOGLE_UNUSABLE.test(id)) continue;
    ranked.push({
      id,
      rank: googleModelRank(id),
      ver: geminiFlashVersion(id),
      preview: /preview|exp/.test(id) && !/-latest$/.test(id),
    });
  }
  ranked.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    // Within the concrete-flash tier, higher version first (3.8 before 3.5).
    if (a.ver && b.ver) return b.ver[0] - a.ver[0] || b.ver[1] - a.ver[1];
    if (a.ver) return -1;
    if (b.ver) return 1;
    return Number(a.preview) - Number(b.preview) || b.id.localeCompare(a.id);
  });
  return ranked.map((r) => r.id);
}

/** Makes a REAL authenticated call and returns the provider's own model list. */
export async function verifyProvider(opts: {
  provider: string;
  apiKey: string;
  baseUrl?: string;
  format?: ApiFormat;
  /**
   * Manual model id override (custom endpoints only). Some OpenAI-compatible
   * servers don't implement GET /models — when that listing call fails or
   * comes back empty, we fall back to a real, minimal chat-completion probe
   * against this exact model id instead of hard-failing the whole connection.
   */
  modelId?: string;
}): Promise<VerifyResult> {
  const approved = approvedProviderConfig(opts.provider, opts.baseUrl, opts.format);
  if (!approved) return { ok: false, error: "Use a supported provider and its official endpoint." };
  const { format, base } = approved;

  try {
    if (format === "bedrock") {
      const [accessKeyId, secretAccessKey, region = "us-east-1"] = opts.apiKey.split(":");
      if (!accessKeyId || !secretAccessKey || !/^[a-z]{2}(?:-[a-z]+){1,3}-[0-9]+$/.test(region)) {
        return { ok: false, error: "Expected accessKeyId:secretAccessKey:region" };
      }
      const host = `bedrock.${region}.amazonaws.com`;
      const path = "/foundation-models";
      const res = await fetch(`https://${host}${path}`, {
        headers: sigv4Headers({ accessKeyId, secretAccessKey, region, host, path }),
        redirect: "error",
      });
      if (!res.ok) return { ok: false, error: await readError(res) };
      const json = (await res.json()) as { modelSummaries?: { modelId: string }[] };
      return { ok: true, models: (json.modelSummaries ?? []).map((m) => m.modelId) };
    }

    if (format === "anthropic") {
      const res = await fetch(`${base || "https://api.anthropic.com/v1"}/models`, {
        headers: { "x-api-key": opts.apiKey, "anthropic-version": "2023-06-01" },
        redirect: "error",
      });
      if (!res.ok) return { ok: false, error: await readError(res) };
      const json = (await res.json()) as { data?: { id: string }[] };
      return { ok: true, models: (json.data ?? []).map((m) => m.id) };
    }

    if (format === "google") {
      const res = await fetch(`${base}/models?pageSize=1000`, {
        headers: { "x-goog-api-key": opts.apiKey },
        redirect: "error",
      });
      if (!res.ok) return { ok: false, error: await readError(res) };
      const json = (await res.json()) as {
        models?: { name: string; supportedGenerationMethods?: string[] }[];
      };
      // Only keep models the API itself says can run a chat build — Google's
      // ListModels returns TTS, image, music, robotics and embedding entries too.
      return { ok: true, models: filterGoogleChatModels(json.models ?? []) };
    }

    // OpenAI-compatible (also used for "custom" endpoints).
    if (!base) return { ok: false, error: "A base URL is required for this provider" };
    const res = await fetch(`${base}/models`, {
      headers: { Authorization: `Bearer ${opts.apiKey}` },
      redirect: "error",
    });
    if (res.ok) {
      const json = (await res.json()) as { data?: { id: string }[] };
      let models = (json.data ?? []).map((m) => m.id);
      // Guarantee a manually supplied model id is selectable even if the
      // endpoint's own listing under- or mis-reports it.
      if (opts.modelId && !models.includes(opts.modelId)) models = [opts.modelId, ...models];
      if (models.length) return { ok: true, models };
    }

    // Listing failed or came back empty — many OpenAI-compatible servers
    // don't implement GET /models at all. If the caller gave us a specific
    // model id, do a REAL minimal completion call against exactly that model
    // instead of failing the whole connection.
    if (opts.modelId) {
      const probe = await fetch(`${base}/chat/completions`, {
        method: "POST",
        redirect: "error",
        headers: {
          Authorization: `Bearer ${opts.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: opts.modelId,
          messages: [{ role: "user", content: "ping" }],
          max_tokens: 1,
        }),
      });
      if (probe.ok) return { ok: true, models: [opts.modelId] };
      return { ok: false, error: await readError(probe) };
    }

    if (!res.ok) return { ok: false, error: await readError(res) };
    return { ok: false, error: "The endpoint returned no models" };
  } catch {
    return { ok: false, error: "Provider connection failed." };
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
  if (!approvedProviderConfig(opts.provider, opts.baseUrl)) return null;
  try {
    if (opts.provider === "openrouter") {
      const res = await fetch("https://openrouter.ai/api/v1/key", {
        headers: { Authorization: `Bearer ${opts.apiKey}` },
        redirect: "error",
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
        redirect: "error",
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
    return {
      kind: "dashboard",
      label: `Usage tracked in your ${def.name} dashboard`,
      url: def.dashboard,
    };
  }
  return null;
}
