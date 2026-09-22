// Server-only live web research.
//
// Perplexity is the primary source (connected through the Lovable connector
// gateway, Search API). Tavily stays as a fallback so research keeps working
// if the Perplexity connection is ever unavailable. Results are always real —
// nothing here fabricates sources.
import { tavilySearch, type WebResult } from "./agent-ai.server";

const GATEWAY = "https://connector-gateway.lovable.dev/perplexity";

export type ResearchResult = {
  provider: "perplexity" | "tavily" | "none";
  answer: string | null;
  results: WebResult[];
  error?: string;
};

type PerplexityHit = {
  title?: string;
  url?: string;
  snippet?: string;
  date?: string;
};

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
    if (res.status === 402) {
      return {
        provider: "none",
        answer: null,
        results: [],
        error: "Research is paused: the workspace is out of credits for live search.",
      };
    }
    return null; // fall through to Tavily
  }

  const data = (await res.json()) as { results?: PerplexityHit[] };
  const results: WebResult[] = (data.results ?? []).slice(0, maxResults).map((r) => ({
    title: r.title ?? r.url ?? "Result",
    url: r.url ?? "",
    snippet: (r.snippet ?? "").slice(0, 600),
  }));
  return { provider: "perplexity", answer: null, results };
}

/**
 * Real research entry point used by the builder agent and the Superagent
 * research surface. Perplexity first, Tavily second, honest empty result last.
 */
export async function researchWeb(query: string, maxResults = 6): Promise<ResearchResult> {
  const trimmed = query.trim();
  if (!trimmed) return { provider: "none", answer: null, results: [], error: "Empty query." };

  try {
    const pplx = await perplexitySearch(trimmed, maxResults);
    if (pplx && (pplx.results.length > 0 || pplx.error)) return pplx;
  } catch (e) {
    console.error("[research] Perplexity request threw:", e);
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
