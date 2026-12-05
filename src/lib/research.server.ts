// Server-only live web research.
//
// Default source is Google Search (through Gemini grounding on the project's
// own Google API key) so research never spends Lovable workspace credits.
// Tavily is the fallback. Perplexity is available only when a surface asks
// for it explicitly, because it bills through the connector gateway.
import { tavilySearch, type WebResult } from "./agent-ai.server";
import type { ResearchFinding } from "./reasoning-effort";

const GATEWAY = "https://connector-gateway.lovable.dev/perplexity";

export type ResearchSource = "google" | "perplexity";

export type ResearchResult = {
  provider: "google" | "perplexity" | "tavily" | "none";
  answer: string | null;
  results: WebResult[];
  error?: string;
};

function googleKey(): string | null {
  return process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY ?? null;
}

/** Real Google Search results via Gemini grounding on the user's own key. */
async function googleSearch(query: string, maxResults: number): Promise<ResearchResult | null> {
  const apiKey = googleKey();
  if (!apiKey) return null;
  try {
    const { GoogleGenAI } = await import("@google/genai");
    const genai = new GoogleGenAI({ apiKey });
    // Bound the call: with no timeout a slow Gemini grounding request
    // eats the whole 60s research budget (the deadline is only checked
    // BETWEEN queries), so the queries after it never run and the run
    // reports "no live sources".
    const response = await genai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: `Research this and answer with current, sourced facts: ${query}`,
      config: {
        tools: [{ googleSearch: {} }],
        abortSignal: AbortSignal.timeout(20_000),
      },
    });

    const answer = (response.text ?? "").trim() || null;
    const meta = response.candidates?.[0]?.groundingMetadata;
    const chunks = (meta?.groundingChunks ?? []) as {
      web?: { uri?: string; title?: string };
    }[];

    const seen = new Set<string>();
    const results: WebResult[] = [];
    for (const chunk of chunks) {
      const url = chunk.web?.uri;
      if (!url || seen.has(url)) continue;
      seen.add(url);
      results.push({
        title: chunk.web?.title ?? url,
        url,
        snippet: "",
      });
      if (results.length >= maxResults) break;
    }

    if (!answer && results.length === 0) return null;
    return { provider: "google", answer, results };
  } catch (e) {
    console.error("[research] Google grounded search failed:", e);
    return null;
  }
}

type PerplexityHit = { title?: string; url?: string; snippet?: string };

async function perplexitySearch(
  query: string,
  maxResults: number,
): Promise<ResearchResult | null> {
  const lovableKey = process.env.LOVABLE_API_KEY;
  const connectionKey = process.env.PERPLEXITY_API_KEY;
  if (!lovableKey || !connectionKey) return null;

  const res = await fetch(`${GATEWAY}/search`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, max_results: Math.min(10, Math.max(1, maxResults)) }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(`[research] Perplexity search failed [${res.status}]: ${body}`);
    return null;
  }

  const data = (await res.json()) as { results?: PerplexityHit[] };
  const results: WebResult[] = (data.results ?? []).slice(0, maxResults).map((r) => ({
    title: r.title ?? r.url ?? "Result",
    url: r.url ?? "",
    snippet: (r.snippet ?? "").slice(0, 600),
  }));
  if (results.length === 0) return null;
  return { provider: "perplexity", answer: null, results };
}

/**
 * Real research. Google first (own key, no workspace credits), Tavily second,
 * and Perplexity only when a caller explicitly asks for it.
 */
export async function researchWeb(
  query: string,
  maxResults = 6,
  source: ResearchSource = "google",
): Promise<ResearchResult> {
  const trimmed = query.trim();
  if (!trimmed) return { provider: "none", answer: null, results: [], error: "Empty query." };

  if (source === "perplexity") {
    const pplx = await perplexitySearch(trimmed, maxResults).catch(() => null);
    if (pplx) return pplx;
  } else {
    const google = await googleSearch(trimmed, maxResults);
    if (google && google.results.length > 0) return google;
    // Google grounded search can answer with NO citable sources (an
    // answer but zero grounding chunks). Returning that answer-only
    // result skips Tavily entirely, so the run gets facts it cannot cite
    // — and the model's own web_search calls then repeat the same empty
    // search. Fall through to Tavily for sources when Google gave none,
    // keeping Google's answer alongside Tavily's URLs.
    if (google && google.answer) {
      const { results: tavilyResults } = await tavilySearch(trimmed);
      if (tavilyResults.length > 0) {
        return {
          provider: "tavily",
          answer: google.answer,
          results: tavilyResults.slice(0, maxResults),
        };
      }
      return google;
    }
  }

  const { answer, results } = await tavilySearch(trimmed);
  if (results.length === 0 && !answer) {
    return {
      provider: "none",
      answer: null,
      results: [],
      error: "No live search provider returned results for this query.",
    };
  }
  return { provider: "tavily", answer, results: results.slice(0, maxResults) };
}

/**
 * Run the forced research pass's searches with their own time budget.
 * The budget starts HERE — after the model has already generated the
 * queries — so slow query generation can never eat the search budget:
 * the old call site set a 60s deadline BEFORE query-gen (two candidates
 * × 60s timeout each), so a slow query-gen left zero time for any
 * search and the run reported "no live sources" with no search ever
 * attempted (2026-12-05 Max live test: first run 30 sources, retry
 * "no live sources" minutes later on the same prompt). The deadline is
 * still checked only between queries — one slow backend can still eat
 * the remainder — but every query that starts gets its own
 * researchWeb call with the 20s/15s backend timeouts, and the loop
 * returns whatever it found instead of nothing.
 */
export async function runResearchQueries(
  queries: string[],
  maxResults: number,
  budgetMs = 60_000,
): Promise<ResearchFinding[]> {
  const deadline = Date.now() + budgetMs;
  const findings: ResearchFinding[] = [];
  for (const query of queries) {
    if (Date.now() > deadline) break;
    try {
      const research = await researchWeb(query, maxResults);
      if (
        !research.error &&
        research.provider !== "none" &&
        (research.results.length > 0 || research.answer)
      ) {
        findings.push({
          query,
          provider: research.provider,
          answer: research.answer,
          results: research.results,
        });
      }
    } catch (e) {
      console.error(
        "[research] research failed for",
        query,
        e instanceof Error ? e.message : String(e ?? ""),
      );
    }
  }
  return findings;
}
