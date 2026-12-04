import { isOmniRouteModel, omniRouteConfig } from "./omniroute-config.server";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenAI } from "@ai-sdk/openai";
import { DEFAULT_MODEL_ID, gatewayModelFor } from "./ai-models";
import { poolKeyOverride } from "./ai-pool-keys.server";
import { FABLE_COARENA_MODELS, FABLE_MODEL_IDS } from "./fable-models";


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

/**
 * Whether a mode id can return structured outputs / call tools. Mirrors the
 * provider constructors below: only the SambaNova providers set
 * supportsStructuredOutputs: false (sambaNovaProvider,
 * sambaNovaGemmaProvider). Everything else is constructed with true.
 * The best-provider selector uses this so a build/edit/deep run is never
 * served by a backend that can only answer in prose.
 */
const NO_STRUCTURED_OUTPUTS = new Set(["sambanova", "sambanova-gemma"]);

export function providerSupportsStructuredOutputs(modelId: string): boolean {
  return !NO_STRUCTURED_OUTPUTS.has(modelId);
}

/**
 * Whether the gateway last resort ("power" / "max" / the built-in fallback
 * model) can even be constructed. Without a Google key or a Lovable gateway
 * key, getModelProvider() throws "Missing GOOGLE_GENERATIVE_AI_API_KEY."
 * for those classes — the selector must not offer them as candidates.
 */
export function isGatewayLastResortConfigured(): boolean {
  return !!getGoogleKey() || !!getGatewayKey();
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
  if (format === "codex") {
    // A connected Codex CLI: the subscription is served by the ChatGPT
    // backend's Responses API, authenticated with the CLI's own OAuth token
    // plus the account id the CLI stores next to it. No house key is used.
    let accessToken = apiKey;
    let accountId: string | null = null;
    try {
      const parsed = JSON.parse(apiKey) as { accessToken?: string; accountId?: string };
      if (parsed.accessToken) accessToken = parsed.accessToken;
      accountId = parsed.accountId ?? null;
    } catch {
      /* a bare token still works */
    }
    return createOpenAI({
      name: "byok-codex",
      baseURL: base,
      apiKey: accessToken,
      headers: {
        ...(accountId ? { "chatgpt-account-id": accountId } : {}),
        originator: "codex_cli_rs",
      },
      fetch: withIdleWatchdog(),
    }).responses(modelId);
  }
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
/**
 * Resolve a model id to its provider. `coarenaKeyIndex` threads a
 * specific Coarena pool key through for a Fable pick (failover: the
 * caller walks availableCoarenaKeyIndices()); with no index the first
 * available key is used.
 */
export function getModelProvider(model: AIModel = DEFAULT_MODEL_ID, coarenaKeyIndex?: number) {
  if (isOmniRouteModel(model)) {
    const cfg = omniRouteConfig(process.env);
    return createOpenAICompatible({
      name: "omniroute",
      baseURL: cfg.baseURL,
      apiKey: cfg.key,
      supportsStructuredOutputs: true,
      fetch: withIdleWatchdog(),
    })(cfg.model);
  }
  if (model === NVIDIA_GAME_MODEL_ID) {
    const nvidia = nvidiaGameProvider();
    if (nvidia) return nvidia;
  }
  if (model === ZAI_MODEL_ID) {
    const zai = zaiProvider();
    if (zai) return zai;
  }
  if (model === VERCEL_GATEWAY_MODEL_ID) {
    const vercel = vercelGatewayProvider();
    if (vercel) return vercel;
  }
  if (model === XKIRO_MODEL_ID) {
    const xkiro = xkiroProvider();
    if (xkiro) return xkiro;
  }
  if (model === LLM7_MODEL_ID) {
    const llm7 = llm7Provider();
    if (llm7) return llm7;
  }
  if (model === AGENTROUTER_MODEL_ID) {
    const agentRouter = agentRouterProvider();
    if (agentRouter) return agentRouter;
  }
  if (model === APMIX_MODEL_ID) {
    const apmix = apmixProvider();
    if (apmix) return apmix;
  }
  if (model === DAHL_MODEL_ID) {
    const dahl = dahlProvider();
    if (dahl) return dahl;
  }
  if (model === BAZAARLINK_MODEL_ID) {
    const bazaarlink = bazaarLinkProvider();
    if (bazaarlink) return bazaarlink;
  }
  if (model === CLOUDFLARE_MODEL_ID) {
    const cloudflare = cloudflareProvider();
    if (cloudflare) return cloudflare;
  }
  if (model === CEREBRAS_MODEL_ID) {
    const cerebras = cerebrasProvider();
    if (cerebras) return cerebras;
  }
  if (model === SAMBANOVA_MODEL_ID) {
    const sambanova = sambaNovaProvider();
    if (sambanova) return sambanova;
  }
  if (model === SAMBANOVA_GEMMA_MODEL_ID) {
    const gemma = sambaNovaGemmaProvider();
    if (gemma) return gemma;
  }
  if (model === SCALEWAY_MODEL_ID) {
    const scaleway = scalewayProvider();
    if (scaleway) return scaleway;
  }
  if (model === GITHUB_MODELS_MODEL_ID) {
    const gh = githubModelsProvider();
    if (gh) return gh;
  }
  if (model === MISTRAL_MODEL_ID) {
    const mistral = mistralProvider();
    if (mistral) return mistral;
  }
  if (model === GROQ_MODEL_ID) {
    const groq = groqProvider();
    if (groq) return groq;
  }
  if (model === OPENROUTER_MODEL_ID) {
    const openRouter = openRouterProvider();
    if (openRouter) return openRouter;
  }
  if (model === POLLINATIONS_MODEL_ID) {
    const pollinations = pollinationsProvider();
    if (pollinations) return pollinations;
  }
  if (model === INCEPTIONLABS_MODEL_ID) {
    const inceptionlabs = inceptionLabsProvider();
    if (inceptionlabs) return inceptionlabs;
  }
  if (model === ITERACOMPUTE_MODEL_ID) {
    const iteracompute = iteraComputeProvider();
    if (iteracompute) return iteracompute;
  }
  if (model === OPENTYPHOON_MODEL_ID) {
    const opentyphoon = openTyphoonProvider();
    if (opentyphoon) return opentyphoon;
  }
  if (model === OLLAMA_MODEL_ID) {
    const ollama = ollamaProvider();
    if (ollama) return ollama;
  }
  if (model === SARVAM_MODEL_ID) {
    const sarvam = sarvamProvider();
    if (sarvam) return sarvam;
  }
  if (model === AION_MODEL_ID) {
    const aion = aionProvider();
    if (aion) return aion;
  }
  if (model === SILICONFLOW_MODEL_ID) {
    const siliconflow = siliconFlowProvider();
    if (siliconflow) return siliconflow;
  }
  if (model === SEALION_MODEL_ID) {
    const sealion = seaLionProvider();
    if (sealion) return sealion;
  }
  if (model === MEGANOVA_MODEL_ID) {
    const meganova = megaNovaProvider();
    if (meganova) return meganova;
  }
  if (model === AGNES_MODEL_ID) {
    const agnes = agnesProvider();
    if (agnes) return agnes;
  }
  if (model === TOKENREPLY_MODEL_ID) {
    const tokenreply = tokenReplyProvider();
    if (tokenreply) return tokenreply;
  }
  if (model === OPPER_MODEL_ID) {
    const opper = opperProvider();
    if (opper) return opper;
  }
  // Ultra-only Fable pick (Coarena): the router only ever sends a Fable id
  // here after the server-side Ultra + $2-limit checks, and only when a
  // key is configured. A Fable id must NEVER silently serve on another
  // provider: if the key is gone (it vanished mid-send), fail honestly
  // instead of answering as a different model. Callers treat the throw
  // as a failed candidate and surface the real error. A throw here also
  // covers the pool being fully exhausted for the day — the message says
  // so (and names the 05:30 IST reset) instead of claiming no key exists.
  if ((FABLE_MODEL_IDS as readonly string[]).includes(model)) {
    const coarena = coarenaProvider(model, coarenaKeyIndex);
    if (coarena) return coarena;
    if (getCoarenaKey()) {
      throw new Error(
        "Fable is unavailable right now — the daily Fable allowance is used up. It resets at 05:30 IST.",
      );
    }
    throw new Error("Fable is unavailable right now — the Fable key isn't configured.");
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
  reasoning: "standard" | "deep" | "expert" | "max" = "standard",
) {
  if (isOmniRouteModel(model)) return undefined;
  if (isByok(model)) return undefined;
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
    // Max is the deepest level, not the weakest: it gets the largest
    // thinking budget (it used to fall through to the 1024 default).
    const thinkingBudget =
      reasoning === "max"
        ? 16384
        : reasoning === "expert"
          ? 8192
          : reasoning === "deep"
            ? 4096
            : 1024;
    // Sent as a top-level `google` field: `extra_body` is a Python SDK helper
    // and Google rejects it as an unknown parameter.
    const googleThinking = {
      google: {
        thinking_config: { include_thoughts: true, thinking_budget: thinkingBudget },
      },
    };
    return { "google-own-key": googleThinking, "google-direct": googleThinking };
  }
  if (!getGatewayKey() || !modelId.startsWith("openai/")) return undefined;
  return {
    openai: {
      forceReasoning: true,
      // Max runs at full effort like High (it used to fall through to "low").
      reasoningEffort:
        reasoning === "expert" || reasoning === "max"
          ? "high"
          : reasoning === "deep"
            ? "medium"
            : "low",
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

/**
 * Multi-key rotation for pooled free providers.
 *
 * Every pool used to read a single env var, so the whole app was only as
 * reliable as one free key. Each getter now accepts a comma / newline / space
 * separated list in `<NAME>S` (e.g. GROQ_API_KEYS) and round-robins across the
 * keys, falling back to the single `<NAME>` var. Adding capacity is now a
 * paste, not a code change — and a dead key only costs one request.
 */
const keyCursor = new Map<string, number>();

function pickPoolKey(name: string): string | null {
  // A key the owner connected in the app outranks nothing, but stands in where
  // the environment has none: that is what lets a provider be added without a
  // deploy. Loaded lazily by the call sites that can await.
  const saved = poolKeyOverride(name);
  const envList = (process.env[`${name}S`] ?? process.env[name] ?? "")
    .split(/[,\n\s]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  if (envList.length) {
    const list = envList;
    if (list.length === 1) return list[0];
    const next = (keyCursor.get(name) ?? 0) % list.length;
    keyCursor.set(name, next + 1);
    return list[next];
  }
  return saved;
}

export function getNvidiaKey(): string | null {
  return pickPoolKey("NVIDIA_API_KEY");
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

export function getZaiKey(): string | null {
  return pickPoolKey("ZAI_API_KEY");
}

export const ZAI_MODEL = process.env.ZAI_MODEL || "glm-4.5-flash";

/**
 * Sentinel mode id for the shared free pool: Pro and Premium members (and the
 * owner) can build on Black Whole's own Z.ai key instead of the Lovable
 * gateway budget. Entitlement is enforced by canUseModel (the mode is locked),
 * never by the client alone.
 */
export const ZAI_MODEL_ID = "glm";

/** OpenAI-compatible provider backed by the platform Z.ai (GLM) key. */
export function zaiProvider() {
  const key = getZaiKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "zai",
    baseURL: "https://api.z.ai/api/paas/v4",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(ZAI_MODEL);
}

export function getVercelGatewayKey(): string | null {
  return process.env.VERCEL_GATEWAY_API_KEY ?? null;
}

export const VERCEL_GATEWAY_MODEL =
  process.env.VERCEL_GATEWAY_MODEL || "reflection/beam-free";

/**
 * Sentinel mode id for the Vercel leg of the shared free pool: Pro and
 * Premium members (and the owner) can build on Black Whole's own Vercel AI
 * Gateway key instead of the Lovable gateway budget. Entitlement is enforced
 * by canUseModel (the mode is locked), never by the client alone.
 */
export const VERCEL_GATEWAY_MODEL_ID = "vercel";

/** OpenAI-compatible provider backed by the platform Vercel AI Gateway key. */
export function vercelGatewayProvider() {
  const key = getVercelGatewayKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "vercel-gateway",
    baseURL: "https://ai-gateway.vercel.sh/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(VERCEL_GATEWAY_MODEL);
}

export function getXkiroKey(): string | null {
  return pickPoolKey("XKIRO_API_KEY");
}

export const XKIRO_MODEL = process.env.XKIRO_MODEL || "qwen/qwen3-coder-plus:free";

/**
 * Sentinel mode id for the xKiro leg of the shared free pool: Pro and Premium
 * members (and the owner) can build on Black Whole's own xKiro key instead of
 * the Lovable gateway budget. Entitlement is enforced by canUseModel (the mode
 * is locked), never by the client alone.
 */
export const XKIRO_MODEL_ID = "xkiro";

/** OpenAI-compatible provider backed by the platform xKiro key. */
export function xkiroProvider() {
  const key = getXkiroKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "xkiro",
    baseURL: "https://api.xkiro.com/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(XKIRO_MODEL);
}

// ─── Coarena key pool (Fable) ───────────────────────────────────────────────
// The user adds Coarena keys as numbered Lovable secrets — COARENA_API_KEY,
// COARENA_API_KEY_2, COARENA_API_KEY_3, ... — one $5/day free allowance per
// key, so 2 keys = $10/day. The pool is auto-detected from the environment
// on every read: adding a key is a secret paste + Publish, never a code
// change. A gap (e.g. _2 missing, _3 present) is still found — the scan
// matches every COARENA_API_KEY_<n> name, not just consecutive ones.
// Keys are NEVER logged, printed, or stored anywhere; callers refer to
// them only by pool index ("key #2").
//
// Index scheme (stable when keys are added later): 0 = COARENA_API_KEY,
// n-1 = COARENA_API_KEY_n, 1000+ = the COARENA_API_KEYS comma list /
// in-app override, in order. Exhaustion is tracked per index (below), so
// a key added later never shifts an existing key's index.
type CoarenaPoolEntry = { index: number; key: string };

function coarenaPoolEntries(): CoarenaPoolEntry[] {
  const entries: CoarenaPoolEntry[] = [];
  const seen = new Set<string>();
  const add = (index: number, raw: string | null | undefined) => {
    const key = (raw ?? "").trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    entries.push({ index, key });
  };
  add(0, process.env.COARENA_API_KEY);
  const numbered = Object.keys(process.env)
    .map((name) => /^COARENA_API_KEY_(\d+)$/.exec(name))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => Number(m[1]))
    .filter((n) => Number.isInteger(n) && n >= 2 && n <= 999)
    .sort((a, b) => a - b);
  for (const n of numbered) add(n - 1, process.env[`COARENA_API_KEY_${n}`]);
  let extraIndex = 1000;
  for (const k of (process.env.COARENA_API_KEYS ?? "").split(/[,\n\s]+/)) {
    add(extraIndex++, k);
  }
  add(2000, poolKeyOverride("COARENA_API_KEY"));
  return entries;
}

/** All configured Coarena keys, in pool order (base first, then _2, _3, ...). */
export function getCoarenaKeys(): string[] {
  return coarenaPoolEntries().map((e) => e.key);
}

/** Number of configured Coarena keys — the pool total is $5/day per key. */
export function getCoarenaKeyCount(): number {
  return coarenaPoolEntries().length;
}

/** First configured Coarena key — the "is Fable configured?" check. */
export function getCoarenaKey(): string | null {
  return coarenaPoolEntries()[0]?.key ?? null;
}

/** The Coarena key at a pool index (null when that index is not configured). */
export function getCoarenaKeyAt(index: number): string | null {
  return coarenaPoolEntries().find((e) => e.index === index)?.key ?? null;
}

// ─── Per-key daily exhaustion ───────────────────────────────────────────────
// Each Coarena key has its own $5/day allowance, resetting at 00:00 UTC
// (05:30 IST). When a key fails with a daily-limit error it is marked
// exhausted until the next UTC midnight; the other keys keep serving.
// Per-isolate, best-effort state — a cold worker simply re-learns it from
// the next failure — and it only affects the Fable gate/picker, never the
// normal Auto route. Keyed by pool index (stable), never by key value.
const coarenaKeyExhaustedUntil = new Map<number, number>();

function coarenaNextUtcMidnight(): number {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
}

/** Mark one pool key exhausted until its next UTC-midnight reset. */
export function markCoarenaKeyExhausted(index: number): void {
  coarenaKeyExhaustedUntil.set(index, coarenaNextUtcMidnight());
}

/** True when this pool key is exhausted for today. */
export function isCoarenaKeyExhausted(index: number): boolean {
  const until = coarenaKeyExhaustedUntil.get(index) ?? 0;
  return Date.now() < until;
}

/** Pool indices that can serve right now (configured + not exhausted today). */
export function availableCoarenaKeyIndices(): number[] {
  return coarenaPoolEntries()
    .filter((e) => !isCoarenaKeyExhausted(e.index))
    .map((e) => e.index);
}

/** First available Coarena key (null when none can serve right now). */
export function getAvailableCoarenaKey(): string | null {
  const first = availableCoarenaKeyIndices()[0];
  return first === undefined ? null : getCoarenaKeyAt(first);
}

/**
 * Coarena model ids behind each Fable picker id (verified live 2026-11-11:
 * GET /api/v1/models 200, chat on claude-fable-5-2 → "OK" in 2.6s).
 * Free tier: $5/day PER KEY — one allowance per Coarena key, so the pool
 * total is $5 × key count ($10/day with 2 keys) — 30 req/min per key,
 * resets 00:00 UTC. Privacy: Coarena stores prompts/replies and may use
 * chats for training — never send passwords, keys, or personal data
 * beyond the user's prompt. (Ids live in fable-models.ts — single source
 * of truth, shared with the picker and the router.)
 */

/**
 * OpenAI-compatible provider backed by one platform Coarena key (Fable
 * models). `keyIndex` picks a specific pool key (failover: the caller
 * walks availableCoarenaKeyIndices()); with no index it uses the first
 * available key. Returns null when the model is unknown or no key can
 * serve right now (none configured, or every key exhausted today).
 */
export function coarenaProvider(modelId: string, keyIndex?: number) {
  const key =
    keyIndex === undefined ? getAvailableCoarenaKey() : getCoarenaKeyAt(keyIndex);
  if (!key) return null;
  const model = FABLE_COARENA_MODELS[modelId as keyof typeof FABLE_COARENA_MODELS];
  if (!model) return null;
  return createOpenAICompatible({
    name: "coarena",
    baseURL: "https://coarena.ai/api/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(model);
}

// ---------------------------------------------------------------------------
// Additional shared pools (auto-router redesign, slice 5). Each is an
// OpenAI-compatible endpoint keyed by its own env secret; the router only
// routes to a pool whose key is configured. Default model ids are the
// providers' documented free-tier ids and can be overridden by env without
// a code change. AgentRouter's balance is prepaid credit, so it fronts the
// deep chain; the rest extend the build/ask/edit chains behind the two
// live-verified pools (GLM, xKiro).
// ---------------------------------------------------------------------------

export function getLlm7Key(): string | null {
  return pickPoolKey("LLM7_API_KEY");
}
export const LLM7_MODEL = process.env.LLM7_MODEL || "gpt-4o-mini";
export const LLM7_MODEL_ID = "llm7";
export function llm7Provider() {
  const key = getLlm7Key();
  if (!key) return null;
  return createOpenAICompatible({
    name: "llm7",
    baseURL: "https://api.llm7.io/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(LLM7_MODEL);
}

// ---------------------------------------------------------------------------
// No-card free-tier pools (each verified Nov 2026 against its own pricing page:
// Groq, OpenRouter's :free variants, Pollinations). Each reads a comma-separated
// *_API_KEYS list and round-robins, so free limits stack instead of replacing
// each other.
// ---------------------------------------------------------------------------

export function getGroqKey(): string | null {
  return pickPoolKey("GROQ_API_KEY");
}
export const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
export const GROQ_MODEL_ID = "groq";
export function groqProvider() {
  const key = getGroqKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "groq",
    baseURL: "https://api.groq.com/openai/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(GROQ_MODEL);
}

export function getOpenRouterKey(): string | null {
  return pickPoolKey("OPENROUTER_API_KEY");
}
/** Must stay a :free variant — a paid id would bill the pool. */
export const OPENROUTER_MODEL =
  process.env.OPENROUTER_MODEL || "deepseek/deepseek-chat-v3.1:free";
export const OPENROUTER_MODEL_ID = "openrouter";
export function openRouterProvider() {
  const key = getOpenRouterKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "openrouter",
    baseURL: "https://openrouter.ai/api/v1",
    supportsStructuredOutputs: true,
    headers: {
      Authorization: `Bearer ${key}`,
      "HTTP-Referer": "https://blackwhole.online",
      "X-Title": "Black Whole",
    },
    fetch: withIdleWatchdog(),
  })(OPENROUTER_MODEL);
}

export function getPollinationsKey(): string | null {
  return pickPoolKey("POLLINATIONS_API_KEY");
}
export const POLLINATIONS_MODEL = process.env.POLLINATIONS_MODEL || "openai";
export const POLLINATIONS_MODEL_ID = "pollinations";
export function pollinationsProvider() {
  // Anonymous calls answer 401 on /v1/chat/completions whenever the request
  // streams, and the agent always streams, so a key is genuinely required here.
  const key = getPollinationsKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "pollinations",
    baseURL: "https://gen.pollinations.ai/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(POLLINATIONS_MODEL);
}

// ---------------------------------------------------------------------------
// BazaarLink — an OpenAI-compatible relay that publishes a handful of $0.00
// models. Not a model vendor: traffic passes through their infrastructure, so
// it sits last among free pools and never takes a paid model. The free ids are
// the only ones this pool may call; anything else would bill the account.
// ---------------------------------------------------------------------------
export function getBazaarLinkKey(): string | null {
  return pickPoolKey("BAZAARLINK_API_KEY");
}
export const BAZAARLINK_MODEL = process.env.BAZAARLINK_MODEL || "qwen/qwen3.7-flash:free";
export const BAZAARLINK_MODEL_ID = "bazaarlink";
export function bazaarLinkProvider() {
  const key = getBazaarLinkKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "bazaarlink",
    baseURL: "https://api.bazaarlink.ai/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(BAZAARLINK_MODEL);
}

export function getAgentRouterKey(): string | null {
  return pickPoolKey("AGENTROUTER_API_KEY");
}
export const AGENTROUTER_MODEL = process.env.AGENTROUTER_MODEL || "gpt-4o";
export const AGENTROUTER_MODEL_ID = "agentrouter";
export function agentRouterProvider() {
  const key = getAgentRouterKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "agentrouter",
    baseURL: "https://agentrouter.org/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(AGENTROUTER_MODEL);
}

export function getApmixKey(): string | null {
  return pickPoolKey("APMIX_API_KEY");
}
export const APMIX_MODEL = process.env.APMIX_MODEL || "claude-sonnet-4-6-free";
export const APMIX_MODEL_ID = "apmix";
export function apmixProvider() {
  const key = getApmixKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "apmix",
    baseURL: "https://api.apmix.ai/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(APMIX_MODEL);
}

export function getDahlKey(): string | null {
  return pickPoolKey("DAHL_API_KEY");
}
export const DAHL_MODEL = process.env.DAHL_MODEL || "zai-org/GLM-5.3-Flash";
export const DAHL_MODEL_ID = "dahl";
export function dahlProvider() {
  const key = getDahlKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "dahl",
    baseURL: "https://inference.dahl.global/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(DAHL_MODEL);
}

export function getCloudflareKey(): string | null {
  return pickPoolKey("CLOUDFLARE_API_TOKEN");
}
export const CLOUDFLARE_MODEL =
  process.env.CLOUDFLARE_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
export const CLOUDFLARE_MODEL_ID = "cloudflare";
export function cloudflareProvider() {
  const key = getCloudflareKey();
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!key || !account) return null;
  return createOpenAICompatible({
    name: "cloudflare",
    baseURL: `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1`,
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(CLOUDFLARE_MODEL);
}
// ---------------------------------------------------------------------------
// Free / no-card pools added 2026-11-05 after reading the maintained free-API
// lists (github.com/cheahjs/free-llm-api-resources and its forks): Cerebras
// (1M tokens/day, OpenAI-compatible), GitHub Models (a GitHub token is enough)
// and Mistral's experiment tier. Each is dormant until its key exists, so a key
// in the environment is all it takes to make the agent use it — no code change.
// ---------------------------------------------------------------------------

export function getCerebrasKey(): string | null {
  return pickPoolKey("CEREBRAS_API_KEY");
}
export const CEREBRAS_MODEL = process.env.CEREBRAS_MODEL || "gpt-oss-120b";
export function getSambaNovaKey(): string | null {
  return pickPoolKey("SAMBANOVA_API_KEY");
}
export const SAMBANOVA_MODEL = process.env.SAMBANOVA_MODEL || "gpt-oss-120b";
/** Second SambaNova slot: gpt-oss answers 429 under load, gemma-4-31B-it did not. */
export const SAMBANOVA_GEMMA_MODEL = process.env.SAMBANOVA_GEMMA_MODEL || "gemma-4-31B-it";
export const SAMBANOVA_GEMMA_MODEL_ID = "sambanova-gemma";
export const SAMBANOVA_MODEL_ID = "sambanova";
export function sambaNovaProvider() {
  const key = getSambaNovaKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "sambanova",
    baseURL: "https://api.sambanova.ai/v1",
    supportsStructuredOutputs: false,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(SAMBANOVA_MODEL);
}

export function sambaNovaGemmaProvider() {
  const key = getSambaNovaKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "sambanova-gemma",
    baseURL: "https://api.sambanova.ai/v1",
    supportsStructuredOutputs: false,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(SAMBANOVA_GEMMA_MODEL);
}

export function getScalewayKey(): string | null {
  return pickPoolKey("SCALEWAY_API_KEY");
}
export const SCALEWAY_MODEL = process.env.SCALEWAY_MODEL || "llama-3.3-70b-instruct";
export const SCALEWAY_MODEL_ID = "scaleway";
export function scalewayProvider() {
  const key = getScalewayKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "scaleway",
    baseURL: "https://api.scaleway.ai/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(SCALEWAY_MODEL);
}

export const CEREBRAS_MODEL_ID = "cerebras";
export function cerebrasProvider() {
  const key = getCerebrasKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "cerebras",
    baseURL: "https://api.cerebras.ai/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(CEREBRAS_MODEL);
}

export function getGithubModelsKey(): string | null {
  return pickPoolKey("GITHUB_MODELS_TOKEN");
}
export const GITHUB_MODELS_MODEL = process.env.GITHUB_MODELS_MODEL || "openai/gpt-4o-mini";
export const GITHUB_MODELS_MODEL_ID = "githubmodels";
export function githubModelsProvider() {
  const key = getGithubModelsKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "githubmodels",
    baseURL: "https://models.github.ai/inference",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(GITHUB_MODELS_MODEL);
}

export function getMistralKey(): string | null {
  return pickPoolKey("MISTRAL_API_KEY");
}
export const MISTRAL_MODEL = process.env.MISTRAL_MODEL || "mistral-large-latest";
export const MISTRAL_MODEL_ID = "mistral";
export function mistralProvider() {
  const key = getMistralKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "mistral",
    baseURL: "https://api.mistral.ai/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(MISTRAL_MODEL);
}

// ---------------------------------------------------------------------------
// Gemini-188 wave pools (claimed + verified LIVE 2026-11-05/06, one key per
// provider, all no-card free tiers). Each is dormant until its key exists in
// the environment, so adding a key is all it takes to join the pool — no
// code change. Model ids are the exact ids that answered HTTP 200 in the
// live probes; anything else on that provider would bill or 402.
// ---------------------------------------------------------------------------

export function getInceptionLabsKey(): string | null {
  return pickPoolKey("INCEPTIONLABS_API_KEY");
}
/** Free tier: 100M tokens, one-time pool. */
export const INCEPTIONLABS_MODEL = process.env.INCEPTIONLABS_MODEL || "mercury-3";
export const INCEPTIONLABS_MODEL_ID = "inceptionlabs";
export function inceptionLabsProvider() {
  const key = getInceptionLabsKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "inceptionlabs",
    baseURL: "https://api.inceptionlabs.ai/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(INCEPTIONLABS_MODEL);
}

export function getIteraComputeKey(): string | null {
  return pickPoolKey("ITERACOMPUTE_API_KEY");
}
/** 30M tokens/month on this model only; free Qwen promo ends 2026-11-24. */
export const ITERACOMPUTE_MODEL = process.env.ITERACOMPUTE_MODEL || "qwen/qwen3.8-27b";
export const ITERACOMPUTE_MODEL_ID = "iteracompute";
export function iteraComputeProvider() {
  const key = getIteraComputeKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "iteracompute",
    baseURL: "https://api.iteracompute.com/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(ITERACOMPUTE_MODEL);
}

export function getOpenTyphoonKey(): string | null {
  return pickPoolKey("OPENTYPHOON_API_KEY");
}
/** Free tier: 200 RPM, key never expires. */
export const OPENTYPHOON_MODEL =
  process.env.OPENTYPHOON_MODEL || "typhoon-v2.5-30b-a3b-instruct";
export const OPENTYPHOON_MODEL_ID = "opentyphoon";
export function openTyphoonProvider() {
  const key = getOpenTyphoonKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "opentyphoon",
    baseURL: "https://api.opentyphoon.ai/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(OPENTYPHOON_MODEL);
}

export function getOllamaKey(): string | null {
  return pickPoolKey("OLLAMA_API_KEY");
}
/** Ollama Cloud free plan; /v1 is the OpenAI-compatible base (verified live). */
export const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "gemma4:31b-cloud";
export const OLLAMA_MODEL_ID = "ollama";
export function ollamaProvider() {
  const key = getOllamaKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "ollama",
    baseURL: "https://ollama.com/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(OLLAMA_MODEL);
}

export function getSarvamKey(): string | null {
  return pickPoolKey("SARVAM_API_KEY");
}
/** Free plan, 100 credits. sarvam-m is deprecated — 105b is the live id. */
export const SARVAM_MODEL = process.env.SARVAM_MODEL || "sarvam-105b";
export const SARVAM_MODEL_ID = "sarvam";
export function sarvamProvider() {
  const key = getSarvamKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "sarvam",
    baseURL: "https://api.sarvam.ai/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(SARVAM_MODEL);
}

export function getAionKey(): string | null {
  return pickPoolKey("AION_API_KEY");
}
/** 20K tokens/day free, 15 RPM. Cloudflare 403s a bare fetch, so this pool
 *  sends a browser-like User-Agent (verified live with the same header). */
export const AION_MODEL = process.env.AION_MODEL || "aion-labs/aion-3.5";
export const AION_MODEL_ID = "aion";
export function aionProvider() {
  const key = getAionKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "aion",
    baseURL: "https://api.aionlabs.ai/v1",
    supportsStructuredOutputs: true,
    headers: {
      Authorization: `Bearer ${key}`,
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    },
    fetch: withIdleWatchdog(),
  })(AION_MODEL);
}

export function getSiliconFlowKey(): string | null {
  return pickPoolKey("SILICONFLOW_API_KEY");
}
export const SILICONFLOW_MODEL = process.env.SILICONFLOW_MODEL || "Qwen/Qwen3-8B";
export const SILICONFLOW_MODEL_ID = "siliconflow";
export function siliconFlowProvider() {
  const key = getSiliconFlowKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "siliconflow",
    baseURL: "https://api.siliconflow.com/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(SILICONFLOW_MODEL);
}

export function getSeaLionKey(): string | null {
  return pickPoolKey("SEALION_API_KEY");
}
/** AI Singapore free tier: 10 RPM, one trial key per account. */
export const SEALION_MODEL =
  process.env.SEALION_MODEL || "Llama-SEA-LION-v3-70B-IT";
export const SEALION_MODEL_ID = "sealion";
export function seaLionProvider() {
  const key = getSeaLionKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "sealion",
    baseURL: "https://api.sea-lion.ai/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(SEALION_MODEL);
}

export function getMegaNovaKey(): string | null {
  return pickPoolKey("MEGANOVA_API_KEY");
}
/** manta-mini-1.0 is the free ($0-priced) model; gpt-4o-mini 404s on this API. */
export const MEGANOVA_MODEL = process.env.MEGANOVA_MODEL || "meganova-ai/manta-mini-1.0";
export const MEGANOVA_MODEL_ID = "meganova";
export function megaNovaProvider() {
  const key = getMegaNovaKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "meganova",
    baseURL: "https://api.meganova.ai/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(MEGANOVA_MODEL);
}

export function getAgnesKey(): string | null {
  return pickPoolKey("AGNES_API_KEY");
}
/** Flash models are $0/M, so a $0 balance does not block this pool. */
export const AGNES_MODEL = process.env.AGNES_MODEL || "agnes-2.5-flash";
export const AGNES_MODEL_ID = "agnes";
export function agnesProvider() {
  const key = getAgnesKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "agnes",
    baseURL: "https://apihub.agnes-ai.com/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(AGNES_MODEL);
}

export function getTokenReplyKey(): string | null {
  return pickPoolKey("TOKENREPLY_API_KEY");
}
/** 40 uses/day, 3 RPM. gemini-3.1-flash-lite needs Plus — the free id below
 *  is the one that answered live. */
export const TOKENREPLY_MODEL =
  process.env.TOKENREPLY_MODEL || "nemotron-3.5-super-vl-free";
export const TOKENREPLY_MODEL_ID = "tokenreply";
export function tokenReplyProvider() {
  const key = getTokenReplyKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "tokenreply",
    baseURL: "https://api.tokenreply.com/v1",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
    fetch: withIdleWatchdog(),
  })(TOKENREPLY_MODEL);
}

export function getOpperKey(): string | null {
  return pickPoolKey("OPPER_API_KEY");
}
/** GATEWAY LIMITED plan: free models 10 req/min each, 50/day total. The v1
 *  Call API was retired 2026-11-01 — v3 compat is the live endpoint, and it
 *  wants an X-Opper-Name header for traces. gpt-4o-mini is premium here
 *  (needs a card); gemma-4-31b is the verified free id. */
export const OPPER_MODEL = process.env.OPPER_MODEL || "gemini/gemma-4-31b";
export const OPPER_MODEL_ID = "opper";
export function opperProvider() {
  const key = getOpperKey();
  if (!key) return null;
  return createOpenAICompatible({
    name: "opper",
    baseURL: "https://api.opper.ai/v3/compat",
    supportsStructuredOutputs: true,
    headers: {
      Authorization: `Bearer ${key}`,
      "X-Opper-Name": "blackwhole",
    },
    fetch: withIdleWatchdog(),
  })(OPPER_MODEL);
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
