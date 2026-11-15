// ---------------------------------------------------------------------------
// GET /api/free-apis — the public product list of free API providers.
//
// Answers the question every "free API" list gets wrong: which of these
// actually work without a payment method, and which only pretend to. Rows
// carry the official page each claim came from, so a caller can check.
//
// Query params (all optional):
//   category=llm|search|image|audio|vision|data|infra|email|media
//   card=no|yes|unset        filter by the card rule as the provider stated it
//   wired=1                  only providers already in this app's model pools
//   q=groq                   substring match on id/name
//   probe=1                  ALSO live-probe the keyless providers and report
//                            what answers right now (slower, ~10s, cached 60s)
//
// No auth: it exposes no secrets — only public product facts and env var
// NAMES, never values.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { ok, assertMethod } from "@/lib/api";
import { FREE_APIS, FREE_API_SUMMARY, type ApiCategory, type ApiCardRule } from "@/data/free-api-catalog";

/** Keyless endpoints that can be proven live without a single credential. */
const KEYLESS_PROBES: Array<{ id: string; url: string; kind: "json" | "text" | "image" }> = [
  { id: "pollinations-image", url: "https://image.pollinations.ai/prompt/a%20cat?width=128&height=128", kind: "image" },
  { id: "hn-algolia", url: "https://hn.algolia.com/api/v1/search?query=test&tags=story", kind: "json" },
  { id: "wikipedia", url: "https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=test&format=json", kind: "json" },
  { id: "open-meteo", url: "https://api.open-meteo.com/v1/forecast?latitude=52.52&longitude=13.41&current=temperature_2m", kind: "json" },
  { id: "jina-reader", url: "https://r.jina.ai/https://example.com", kind: "text" },
  { id: "openrouter", url: "https://openrouter.ai/api/v1/models", kind: "json" },
];

type ProbeResult = {
  id: string;
  status: number | null;
  ok: boolean;
  ms: number;
  /** 429: throttled from this server's IP, endpoint itself healthy. */
  rateLimited?: boolean;
  note?: string;
};

let probeCache: { at: number; results: ProbeResult[] } | null = null;
const PROBE_TTL_MS = 120_000;

async function runProbes(): Promise<ProbeResult[]> {
  if (probeCache && Date.now() - probeCache.at < PROBE_TTL_MS) return probeCache.results;
  const results = await Promise.all(
    KEYLESS_PROBES.map(async ({ id, url }): Promise<ProbeResult> => {
      const started = Date.now();
      try {
        const res = await fetch(url, {
          method: "GET",
          headers: { "User-Agent": "blackwhole-free-api-check/1.0 (+https://blackwhole.online)" },
          signal: AbortSignal.timeout(9000),
        });
        // 429 from a datacentre IP means "this shared IP is being throttled",
        // not "the provider is dead" — label it so the list stays honest.
        const isThrottled = res.status === 429;
        return {
          id,
          status: res.status,
          ok: res.ok,
          rateLimited: isThrottled,
          ms: Date.now() - started,
          ...(isThrottled
            ? { note: "throttled from this server's IP; the endpoint itself is up" }
            : {}),
        };
      } catch (err) {
        // Raw fetch error text never reaches the client — logged server-side
        // only; the probe row carries a generic note.
        console.error(`[free-apis] probe "${id}" failed:`, err instanceof Error ? err.message : err);
        return {
          id,
          status: null,
          ok: false,
          ms: Date.now() - started,
          note: "probe request failed",
        };
      }
    }),
  );
  probeCache = { at: Date.now(), results };
  return results;
}

export const Route = createFileRoute("/api/free-apis")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const methodError = assertMethod(request, "GET");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 60, windowMs: 60_000, scope: "free-apis" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const url = new URL(request.url);
        const category = url.searchParams.get("category");
        const card = url.searchParams.get("card");
        const wiredOnly = url.searchParams.get("wired") === "1";
        const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
        const wantProbe = url.searchParams.get("probe") === "1";

        let items = FREE_APIS;
        if (category) items = items.filter((p) => p.category === (category as ApiCategory));
        if (card) items = items.filter((p) => p.card === (card as ApiCardRule));
        if (wiredOnly) items = items.filter((p) => p.wired);
        if (q) {
          items = items.filter(
            (p) => p.id.includes(q) || p.name.toLowerCase().includes(q) || p.category.includes(q),
          );
        }

        // Public shape: what a client needs to act, nothing secret.
        const providers = items.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          free: p.free,
          cardRequired: p.card === "yes",
          cardRule: p.card,
          signupUrl: p.signup || null,
          baseUrl: p.baseUrl || null,
          auth: p.auth || null,
          openaiCompatible: p.openaiCompatible === true,
          envVar: p.env ?? null,
          wiredInApp: p.wired === true,
          note: p.note ?? null,
          trap: p.trap === true,
          source: p.source,
        }));

        const body: Record<string, unknown> = {
          generatedAt: new Date().toISOString(),
          count: providers.length,
          summary: {
            ...FREE_API_SUMMARY,
            traps: FREE_APIS.filter((p) => p.trap).length,
          },
          providers,
        };

        if (wantProbe) {
          body.probe = {
            checkedAt: new Date().toISOString(),
            results: await runProbes(),
          };
        }

        return ok(body);
      },
    },
  },
});
