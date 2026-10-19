import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenAI } from "@ai-sdk/openai";
import { DEFAULT_MODEL_ID, gatewayModelFor } from "./ai-models";


declare const process: { env: Record<string, string | undefined> };


/** Legacy aliases kept so existing call sites keep working. */
export type AIModel = "gpt-4o-mini" | "gemini-flash" | (string & {});


const LEGACY_ALIASES: Record<string, string> = {
  "gpt-4o-mini": DEFAULT_MODEL_ID,
  "gemini-flash": DEFAULT_MODEL_ID,
};


// Google AI direct model IDs (OpenAI-compatible endpoint), used only as a fallback.
const GOOGLE_FALLBACK_MODEL = "gemini-3.6-flash";


/**
 * Watchdog for every model HTTP call.
 *
 * A build request is one long-lived stream: the agent's run stays open for as
 * long as the provider keeps sending bytes. But NOTHING in this file had a
 * timeout, so when a provider connection stalls silently (dropped socket,
 * half-open proxy, gateway hiccup) the awaited promise never settled — the
 * agent kept "thinking" forever with no result and no error. That is the
 * original "thinking but nothing builds" failure.
 *
 * This wrapper is idle-based, never absolute: the timer resets on every byte
 * received, so a legitimately long generation is never cut off. Only a stream
 * that goes completely silent for IDLE_TIMEOUT_MS is aborted — and the abort
 * becomes a real error the UI can show, instead of an infinite spinner.
 */
const IDLE_TIMEOUT_MS = 180_000;

export function withIdleWatchdog(baseFetch: typeof fetch = fetch): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const controller = new AbortController();
    const callerSignal = (init as RequestInit | undefined)?.signal;
    if (callerSignal) {
      if (callerSignal.aborted) controller.abort(callerSignal.reason);
      else callerSignal.addEventListener("abort", () => controller.abort(callerSignal.reason), {
        once: true,
      });
    }
    let timer: ReturnType<typeof setTimeout> = setTimeout(
      () =>
        controller.abort(
          new Error(
            `The model stopped responding for ${Math.round(IDLE_TIMEOUT_MS / 1000)}s — the run was stopped instead of waiting forever.`,
          ),
        ),
      IDLE_TIMEOUT_MS,
    );
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(
        () =>
          controller.abort(
            new Error(
              `The model stopped responding for ${Math.round(IDLE_TIMEOUT_MS / 1000)}s — the run was stopped instead of waiting forever.`,
            ),
          ),
        IDLE_TIMEOUT_MS,
      );
    };

    try {
      const res = await baseFetch(input, {
        ...init,
        signal: controller.signal,
      } as RequestInit);
      if (!res.body) return res;

      const reader = res.body.getReader();
      const guarded = new ReadableStream<Uint8Array>({
        async pull(chunk) {
          try {
            const { done, value } = await reader.read();
            if (done) {
              clearTimeout(timer);
              chunk.close();
              return;
            }
            reset();
            chunk.enqueue(value);
          } catch (err) {
            clearTimeout(timer);
            chunk.error(err);
            reader.cancel().catch(() => undefined);
          }
        },
        cancel(reason) {
          clearTimeout(timer);
          return reader.cancel(reason);
        },
      });
      return new Response(guarded, {
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
      });
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }) as typeof fetch;
}


function getGatewayKey(): string | null {
  return process.env.LOVABLE_API_KEY ?? null;
}


function getGoogleKey(): string | null {
  return process.env.GOOGLE_GENERATIVE_AI_API_KEY ?? process.env.GEMINI_API_KEY ?? null;
}


function lovableGateway() {
  const key = getGatewayKey();
  if (!key) throw new Error("Missing LOVABLE_API_KEY.");
  return createOpenAICompatible({
    name: "lovable",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    // Required: without this the SDK sends json_object and every structured
    // (multi-file) generation fails with "response did not match schema".
    supportsStructuredOutputs: true,
    fetch: withIdleWatchdog(),
    headers: {
      "Lovable-API-Key": key,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
  });
}


function lovableResponses() {
  const key = getGatewayKey();
  if (!key) throw new Error("Missing LOVABLE_API_KEY.");
  return createOpenAI({
    baseURL: "https://ai.gateway.lovable.dev/v1",
    apiKey: key,
    fetch: withIdleWatchdog(),
    headers: {
      "Lovable-API-Key": key,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
  });
}


function googleDirectProvider() {
  const key = getGoogleKey();
  if (!key) throw new Error("Missing GOOGLE_GENERATIVE_AI_API_KEY.");
  return createOpenAICompatible({
    name: "google-direct",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    // Gemini 3 tool loops fail on the second call without this (see below).
    fetch: googleSignatureFetch(),
  });
}


/**
 * BYOK support — a model id of the form
 *   byok|<nonce>|<format>|<baseUrl>|<modelId>
 * is routed to the user's own provider using the key registered for this
 * request. Keys live only in memory for the duration of the run.
 *
 * The nonce makes every call's token unique, even when two runs use the same
 * connection/model at once (two tabs, or the agent's own concurrent tool
 * calls) — without it, both calls shared one map entry and whichever run
 * finished first released the key out from under the other, failing it with
 * "This provider connection is unavailable for this run."
 */
const byokKeys = new Map<string, string>();


export function byokToken(opts: { format: string; baseUrl: string; modelId: string }) {
  return `byok|${crypto.randomUUID()}|${opts.format}|${opts.baseUrl}|${opts.modelId}`;
}


export function registerByokKey(token: string, apiKey: string) {
  byokKeys.set(token, apiKey);
}


export function releaseByokKey(token: string) {
  byokKeys.delete(token);
}


export function isByok(model?: string | null): boolean {
  return !!model && model.startsWith("byok|");
}


/**
 * Gemini 3 models attach a `thought_signature` to every function call. Google
 * returns it (OpenAI-compat shape) as
 *   tool_calls[].extra_content.google.thought_signature
 * and rejects the follow-up request of a tool loop with 400 "Function call is
 * missing a thought_signature" when a replayed functionCall part has lost it —
 * which is exactly what happens if the AI SDK's OpenAI-compatible converter
 * re-serialises the assistant turn, because it drops unknown fields.
 *
 * This fetch wrapper closes the loop: it scans every Google response (JSON or
 * SSE) for tool-call signatures and re-injects them into the replayed
 * assistant tool_calls of later requests, so multi-step tool loops keep working
 * on Gemini 3+ with either the project's own key or a user's BYOK key.
 */
const googleThoughtSignatures = new Map<string, string>();


function collectGoogleToolSignatures(json: unknown): void {
  const j = json as {
    choices?: {
      message?: { tool_calls?: ToolCallWithSignature[] };
      delta?: { tool_calls?: ToolCallWithSignature[] };
    }[];
  };
  for (const choice of j?.choices ?? []) {
    for (const tc of [
      ...(choice?.message?.tool_calls ?? []),
      ...(choice?.delta?.tool_calls ?? []),
    ]) {
      const sig = tc?.extra_content?.google?.thought_signature;
      if (typeof tc?.id === "string" && typeof sig === "string") {
        googleThoughtSignatures.set(tc.id, sig);
      }
    }
  }
}


type ToolCallWithSignature = {
  id?: string;
  extra_content?: { google?: { thought_signature?: string } };
};


const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));


export function googleSignatureFetch(): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    // A string body is safely replayable, which both the signature injection and
    // the rate-limit retry below rely on. Streamed bodies are sent once, as-is.
    const rawBody = typeof init?.body === "string" ? (init.body as string) : undefined;

    const send = async (): Promise<Response> => {
      let body = rawBody;
      if (typeof body === "string") {
        try {
          const parsed = JSON.parse(body) as {
            messages?: { tool_calls?: { id?: string; extra_content?: unknown }[] }[];
          };
          let touched = false;
          for (const message of parsed?.messages ?? []) {
            for (const tc of message?.tool_calls ?? []) {
              const sig = tc?.id ? googleThoughtSignatures.get(tc.id) : undefined;
              if (sig) {
                tc.extra_content = {
                  ...((tc.extra_content as object | undefined) ?? {}),
                  google: { thought_signature: sig },
                };
                touched = true;
              }
            }
          }
          if (touched) body = JSON.stringify(parsed);
        } catch {
          // Not JSON or unexpected shape — send the body through untouched.
        }
      }
      return withIdleWatchdog()(input, (body !== undefined ? { ...init, body } : init) as RequestInit);
    };

    let res = await send();

    // Free-tier Gemini keys trip the token-per-minute quota mid-build; Google
    // tells us how long to wait (retryDelay in the JSON body, or Retry-After).
    // The SDK's own retries fire within seconds and always lose that race, so
    // wait the REAL delay here, up to three times, before giving up.
    for (
      let attempt = 0;
      attempt < 3 && rawBody !== undefined && RETRYABLE_STATUSES.has(res.status);
      attempt++
    ) {
      let delayMs = 0;
      const ra = res.headers.get("retry-after");
      if (ra) {
        const seconds = Number(ra);
        delayMs = Number.isFinite(seconds)
          ? seconds * 1000
          : Math.max(0, Date.parse(ra) - Date.now());
      }
      try {
        const err = (await res
          .clone()
          .json()
          .catch(() => null)) as { error?: { details?: { retryDelay?: string }[] } } | null;
        const retryDelay = err?.error?.details?.find(
          (d) => typeof d?.retryDelay === "string",
        )?.retryDelay;
        const match = /^([\d.]+)s$/.exec(retryDelay ?? "");
        if (match) delayMs = Math.max(delayMs, parseFloat(match[1]) * 1000);
      } catch {
        // Body unreadable — fall back to the header or the backoff below.
      }
      if (!delayMs) delayMs = Math.min(60000, 5000 * 2 ** attempt);
      // Google's retryDelay for quota errors is optimistic (often ~9s), but the
      // free tier quota is a rolling 60s window: retrying inside it always
      // fails again. A 429 therefore waits out the full window.
      if (res.status === 429) delayMs = Math.max(delayMs, 60000);
      delayMs = Math.min(delayMs, 90000);
      console.warn(
        `[ai] ${res.status} from provider — retrying in ${Math.round(delayMs / 1000)}s (attempt ${attempt + 1}/3)`,
      );
      await sleep(delayMs);
      res = await send();
    }

    if (!res.ok || !res.body) return res;
    const contentType = res.headers.get("content-type") ?? "";

    const scanSse = (stream: ReadableStream<Uint8Array>) => {
      const reader = stream.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      void (async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let newline: number;
            while ((newline = buffer.indexOf("\n")) >= 0) {
              const line = buffer.slice(0, newline).trim();
              buffer = buffer.slice(newline + 1);
              if (line.startsWith("data:")) {
                const payload = line.slice(5).trim();
                if (payload && payload !== "[DONE]") {
                  try {
                    collectGoogleToolSignatures(JSON.parse(payload));
                  } catch {
                    /* partial chunk */
                  }
                }
              }
            }
          }
          const tail = buffer.trim();
          if (tail.startsWith("data:")) {
            try {
              collectGoogleToolSignatures(JSON.parse(tail.slice(5).trim()));
            } catch {
              /* ignore */
            }
          }
        } catch {
          // The scan stream is best-effort; never break the real one.
        }
      })();
    };

    if (contentType.includes("application/json")) {
      try {
        collectGoogleToolSignatures(await res.clone().json());
      } catch {
        /* ignore */
      }
      return res;
    }
    if (contentType.includes("text/event-stream")) {
      const [main, scan] = res.body.tee();
      scanSse(scan);
      return new Response(main, {
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
      });
    }
    return res;
  }) as typeof fetch;
}


function byokProvider(token: string) {
  const [, , format, baseUrl, ...rest] = token.split("|");
  const modelId = rest.join("|");
  const apiKey = byokKeys.get(token);
  if (!apiKey) throw new Error("This provider connection is unavailable for this run.");
  const base = baseUrl.replace(/\/$/, "");
  if (format === "anthropic") {
    // Anthropic's OpenAI-compatible endpoint (what /chat/completions on this
    // base actually is) authenticates like every other OpenAI-compatible
    // provider, with a Bearer token — not the native x-api-key header, which
    // that endpoint rejects.
    return createOpenAICompatible({
      name: "byok-anthropic",
      baseURL: base,
      supportsStructuredOutputs: false,
      headers: { Authorization: `Bearer ${apiKey}` },
      fetch: withIdleWatchdog(),
    })(modelId);
  }
  if (format === "google") {
    // Google's own base URL (used to verify the key against the native
    // /models listing) has no OpenAI-compatible chat endpoint — that lives
    // under /openai on the same host.
    return createOpenAICompatible({
      name: "byok-google",
      baseURL: `${base.replace(/\/openai$/, "")}/openai`,
      supportsStructuredOutputs: true,
      headers: { Authorization: `Bearer ${apiKey}` },
      // Gemini 3 tool loops fail on the second call without this (see above).
      fetch: googleSignatureFetch(),
    })(modelId);
  }
  return createOpenAICompatible({
    name: "byok",
    baseURL: base,
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${apiKey}` },
    fetch: withIdleWatchdog(),
  })(modelId);
}


/** Maps any incoming id (legacy alias or catalogue id) to a real gateway model id. */
export function resolveGatewayModelId(model?: AIModel | null): string {
  if (!model) return gatewayModelFor(DEFAULT_MODEL_ID);
  const aliased = LEGACY_ALIASES[model] ?? model;
  return gatewayModelFor(aliased);
}


/** Google model used for a given Black Whole mode when running on the own key. */
function googleModelFor(gatewayModelId: string): string {
  // "max" maps to the frontier gateway model; give it the deeper Google model.
  if (gatewayModelId.startsWith("openai/")) return "gemini-3.1-pro-preview";
  return GOOGLE_FALLBACK_MODEL;
}


/**
 * Own key first, Lovable Cloud second.
 *
 * Every request goes to the project's own Google AI key. If that key is out of
 * quota, unauthorised, rate limited or the model is unavailable, the very same
 * request is replayed against the Lovable AI Gateway automatically, so work
 * never stops when the personal key runs out.
 */
function ownKeyFetchWithGatewayFallback(gatewayModelId: string): typeof fetch {
  return async (input, init) => {
    const res = await withIdleWatchdog()(input as RequestInfo, init as RequestInit);
    const gatewayKey = getGatewayKey();
    if (res.ok || !gatewayKey) return res;
    // 400 included: Google's compatibility endpoint rejects some model ids and
    // structured-output fields that the gateway accepts.
    if (![400, 401, 402, 403, 404, 429, 500, 502, 503].includes(res.status)) return res;

    let body: Record<string, unknown> | null = null;
    try {
      body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    } catch {
      body = null;
    }
    if (!body) return res;

    console.warn(
      `[ai] own Google key returned ${res.status} — replaying on the Lovable gateway (${gatewayModelId})`,
    );
    body.model = gatewayModelId;
    return withIdleWatchdog()("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": gatewayKey,
        "X-Lovable-AIG-SDK": "vercel-ai-sdk",
      },
      body: JSON.stringify(body),
      signal: (init as RequestInit | undefined)?.signal ?? null,
    } as RequestInit);
  };
}


function googleFirstProvider(gatewayModelId: string) {
  const key = getGoogleKey()!;
  return createOpenAICompatible({
    name: "google-own-key",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: ownKeyFetchWithGatewayFallback(gatewayModelId),
  })(googleModelFor(gatewayModelId));
}


/**
 * Returns an AI SDK model provider. Uses the project's own provider key first
 * and falls back to the Lovable gateway automatically when it is exhausted.
 *
 */
export function getModelProvider(model: AIModel = DEFAULT_MODEL_ID) {
  if (model === NVIDIA_GAME_MODEL_ID) {
    const nvidia = nvidiaGameProvider();
    if (nvidia) return nvidia;
  }
  if (isAshnaModelRef(model)) {
    if (!ashnaReady()) throw new Error("Ashna AI is not configured on this server.");
    return ashnaProvider(model as string);
  }
  if (isByok(model)) return byokProvider(model as string);
  const modelId = resolveGatewayModelId(model);
  if (getGoogleKey()) return googleFirstProvider(modelId);
  if (getGatewayKey()) {
    return modelId.startsWith("openai/")
      ? lovableResponses().responses(modelId)
      : lovableGateway()(modelId);
  }
  return googleDirectProvider()(GOOGLE_FALLBACK_MODEL);
}


/** True when calls currently run on the project's own provider key. */
export function usingOwnProviderKey(): boolean {
  return !!getGoogleKey();
}


/** Request options that make the model stream its real reasoning. */
export function getModelProviderOptions(
  model?: AIModel | null,
  reasoning: "standard" | "deep" | "expert" = "standard",
) {
  if (isByok(model)) return undefined;
  if (isAshnaModelRef(model)) return undefined;
  if (model === NVIDIA_GAME_MODEL_ID) return undefined;
  const modelId = resolveGatewayModelId(model);
  if (getGoogleKey()) {
    // Own-key runs go to Google's OpenAI-compatible endpoint. Gemini only
    // returns its thoughts when asked, so without this the stream carries no
    // `reasoning` parts and the thinking pull-down stays empty. The AI SDK
    // spreads these provider options into the chat-completions request body,
    // keyed by the `name` given to createOpenAICompatible (config.provider is
    // "<name>.chat"); Google reads thinking config from
    // extra_body.google.thinking_config (Gemini OpenAI-compatibility docs).
    const thinkingBudget = reasoning === "expert" ? 8192 : reasoning === "deep" ? 4096 : 1024;
    const googleThinking = {
      extra_body: {
        google: {
          thinking_config: { include_thoughts: true, thinking_budget: thinkingBudget },
        },
      },
    };
    return { "google-own-key": googleThinking, "google-direct": googleThinking };
  }
  if (!getGatewayKey() || !modelId.startsWith("openai/")) return undefined;
  return {
    openai: {
      forceReasoning: true,
      reasoningEffort: reasoning === "expert" ? "high" : reasoning === "deep" ? "medium" : "low",
      reasoningSummary: "auto",
      store: false,
      include: ["reasoning.encrypted_content"],
    },
  };
}


export function createLovableAiGatewayProvider(_lovableApiKey?: string) {
  if (getGatewayKey()) return lovableGateway();
  return googleDirectProvider();
}


/**
 * Call the model directly for raw text / JSON output.
 *
 */
export async function callGeminiDirect(opts: {
  prompt: string;
  jsonMode?: boolean;
  model?: string;
}): Promise<string> {
  const apiKey = getGoogleKey();


  if (!getGatewayKey() && apiKey) {
    try {
      const { GoogleGenAI } = await import("@google/genai");
      const genai = new GoogleGenAI({ apiKey });
      const response = await genai.models.generateContent({
        model: "gemini-3.6-flash",
        contents: opts.prompt,
        config: opts.jsonMode ? { responseMimeType: "application/json" } : undefined,
      });
      return response.text ?? "";
    } catch (e) {
      console.error("[Gemini Direct] failed, trying AI SDK fallback:", e);
    }
  }


  const { generateText } = await import("ai");
  const { text } = await generateText({
    model: getModelProvider(opts.model),
    prompt: opts.prompt,
  });
  return text;
}


/* ────────────────────────────────────────────────────────────────────────
 * NVIDIA NIM (build.nvidia.com) direct helpers.
 * The Game Builder uses the platform NVIDIA_API_KEY when present and
 * gracefully falls back to Gemini — planning never breaks without it.
 * ──────────────────────────────────────────────────────────────────────── */

export function getNvidiaKey(): string | null {
  return process.env.NVIDIA_API_KEY ?? null;
}

export const NVIDIA_GAME_MODEL = process.env.NVIDIA_GAME_MODEL || "nvidia/nemotron-3.5-lightning-30b-a3b";

/**
 * Sentinel model id used by the workspace when a project is a game: every
 * call with this id routes through the platform NVIDIA key (the game brain),
 * never through the user's provider connection or the shared hosted budget.
 */
export const NVIDIA_GAME_MODEL_ID = "nvidia-game";

/** OpenAI-compatible provider backed by the platform NVIDIA NIM key. */
export function nvidiaGameProvider() {
  const key = getNvidiaKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "nvidia-game",
    baseURL: "https://integrate.api.nvidia.com/v1",
    headers: { Authorization: `Bearer ${key}` },
  })(NVIDIA_GAME_MODEL);
}

/** True when the NVIDIA game brain is configured (used for UI hints). */
export function nvidiaGameBrainReady(): boolean {
  return !!getNvidiaKey();
}

/* ────────────────────────────────────────────────────────────────────────
 * Ashna AI (api.ashna.ai) — platform-hosted models for Pro users.
 *
 * Black Whole holds several Ashna API keys server-side (ASHNA_API_KEYS,
 * comma-separated). Requests rotate across keys and fail over transparently:
 * when a key is out of credit (401/402/403 or an insufficient_quota body) or
 * rate limited (429), the SAME request is retried on the next key — the user
 * never sees the rotation. Only when every key is exhausted does an error
 * surface. Cooldowns keep dead keys out of the rotation for a while, then
 * let them back in (in case they were topped up).
 * ──────────────────────────────────────────────────────────────────────── */

const ASHNA_BASE_URL = "https://api.ashna.ai/v1/api";

function getAshnaKeys(): string[] {
  const raw = process.env.ASHNA_API_KEYS ?? "";
  return raw
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
}

/** True when this model id routes through Black Whole's Ashna keys. */
export function isAshnaModelRef(model?: string | null): boolean {
  return !!model && model.startsWith("ashna/");
}

/** True when the Ashna platform keys are configured (used for UI hints). */
export function ashnaReady(): boolean {
  return getAshnaKeys().length > 0;
}

/** key -> epoch ms when the key may be tried again (quota / rate-limit cooldown). */
const ashnaKeyCooldown = new Map<string, number>();

function ashnaUsableKeys(exclude: Set<string>): string[] {
  const now = Date.now();
  return getAshnaKeys().filter(
    (k) => !exclude.has(k) && (ashnaKeyCooldown.get(k) ?? 0) <= now,
  );
}

/**
 * Fetch wrapper with transparent key rotation. The request body is replayed
 * verbatim on each attempt with a different key; only string bodies are
 * retried (the AI SDK always sends JSON string bodies for chat).
 */
function ashnaFetch(): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const rawBody = typeof init?.body === "string" ? (init.body as string) : undefined;
    const replayable = init?.body === undefined || rawBody !== undefined;
    const tried = new Set<string>();

    for (;;) {
      const keys = ashnaUsableKeys(tried);
      if (!keys.length) {
        throw new Error(
          "All Ashna API keys are out of credit or rate-limited right now. Please try again in a little while.",
        );
      }
      const key = keys[0]!;
      tried.add(key);

      let res: Response;
      try {
        res = await withIdleWatchdog()(input, {
          ...init,
          headers: { ...(init?.headers ?? {}), Authorization: `Bearer ${key}` },
          body: rawBody,
        } as RequestInit);
      } catch (e) {
        // Network-level failure — try the next key without penalising this one.
        if (!replayable || tried.size >= getAshnaKeys().length) throw e;
        continue;
      }
      if (!replayable) return res;
      if (res.ok) return res;

      let errText = "";
      try {
        errText = await res.clone().text();
      } catch {
        /* unreadable body — decide on status alone */
      }
      const quotaGone =
        res.status === 401 ||
        res.status === 402 ||
        res.status === 403 ||
        /insufficient_quota|insufficient credit|out of credit|quota exceeded/i.test(errText);
      if (quotaGone) {
        // Out of credit or revoked — keep this key out for 30 minutes.
        ashnaKeyCooldown.set(key, Date.now() + 30 * 60_000);
        console.warn("[ashna] key out of credit, rotating to next key");
        continue;
      }
      if (res.status === 429) {
        ashnaKeyCooldown.set(key, Date.now() + 60_000);
        console.warn("[ashna] key rate-limited, rotating to next key");
        continue;
      }
      if (res.status >= 500) {
        // Transient provider error — try the next key immediately.
        console.warn(`[ashna] provider ${res.status}, trying next key`);
        continue;
      }
      // Other 4xx (bad model id, bad request) would fail on every key — return as-is.
      return res;
    }
  }) as typeof fetch;
}

/** OpenAI-compatible provider for one Ashna model, backed by the key pool. */
function ashnaProvider(model: string) {
  const apiId = model.slice("ashna/".length);
  return createOpenAICompatible({
    name: "ashna",
    baseURL: ASHNA_BASE_URL,
    supportsStructuredOutputs: true,
    fetch: ashnaFetch(),
  })(apiId);
}

/**
 * One text turn against the NVIDIA NIM serverless API
 * (OpenAI-compatible chat/completions on integrate.api.nvidia.com).
 */
export async function callNvidiaDirect(opts: {
  prompt: string;
  jsonMode?: boolean;
  model?: string;
  maxTokens?: number;
}): Promise<string> {
  const key = getNvidiaKey();
  if (!key) throw new Error("NVIDIA_API_KEY not set");
  const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(120_000),
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      model: opts.model || NVIDIA_GAME_MODEL,
      messages: [
        {
          role: "system",
          content: opts.jsonMode
            ? "You are a precise assistant. Reply with ONLY valid JSON, no prose, no code fences."
            : "You are a helpful game-planning assistant.",
        },
        { role: "user", content: opts.prompt },
      ],
      ...(opts.jsonMode ? { response_format: { type: "json_object" } } : {}),
      temperature: opts.jsonMode ? 0.4 : 0.8,
      max_tokens: opts.maxTokens ?? 2048,
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`NVIDIA API ${res.status}: ${detail.slice(0, 200)}`);
  }
  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return json.choices?.[0]?.message?.content ?? "";
}

/**
 * Game-planning turn: NVIDIA first (when configured), Gemini as a
 * transparent fallback. Never throws — returns "" on total failure so
 * callers can use their template/fallback paths.
 */
export async function callGamePlanAI(opts: {
  prompt: string;
  jsonMode?: boolean;
  maxTokens?: number;
}): Promise<string> {
  if (getNvidiaKey()) {
    try {
      return await callNvidiaDirect(opts);
    } catch (e) {
      console.error("[NVIDIA] plan turn failed, falling back to Gemini:", e);
    }
  }
  try {
    return await callGeminiDirect(opts);
  } catch (e) {
    console.error("[GamePlanAI] Gemini fallback failed:", e);
    return "";
  }
}

/**
 * Game cover art via NVIDIA NIM image generation (stable-image-3 on
 * ai.api.nvidia.com). Returns a JPEG Buffer or null — callers fall back
 * to the gradient art when this is unavailable.
 */
export async function callNvidiaImage(opts: {
  prompt: string;
}): Promise<Buffer | null> {
  const key = getNvidiaKey();
  if (!key) return null;
  try {
    const res = await fetch("https://ai.api.nvidia.com/v1/genai/stabilityai/stable-image-3-medium", {
      method: "POST",
      signal: AbortSignal.timeout(120_000),
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        prompt: opts.prompt.slice(0, 1800),
        mode: "base",
        aspect_ratio: "16:9",
        output_format: "jpeg",
      }),
    });
    if (!res.ok) {
      console.error(`[NVIDIA] image gen ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
      return null;
    }
    const json = (await res.json()) as { image?: string; image_b64?: string; artifacts?: { base64?: string }[] };
    const b64 = json.image ?? json.image_b64 ?? json.artifacts?.[0]?.base64;
    if (!b64) return null;
    return Buffer.from(b64, "base64");
  } catch (e) {
    console.error("[NVIDIA] image gen failed:", e);
    return null;
  }
}
