// Server-only AI engine for the conversational Warp Agent.
// Uses the user's own OpenAI key (gpt-4o) via the OpenAI-compatible provider,
// plus Tavily for real web search.
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";

export const AGENT_MODEL = "gpt-4o";

function openaiKey(): string {
  const key = process.env.OPENAI_SECRET || process.env.OPENAI_API_KEY;
  if (!key) throw new Error("Missing OpenAI key (OPENAI_SECRET / OPENAI_API_KEY).");
  return key;
}

export function openaiProvider() {
  return createOpenAICompatible({
    name: "openai",
    baseURL: "https://api.openai.com/v1",
    headers: { Authorization: `Bearer ${openaiKey()}` },
  });
}

export function agentModel() {
  return openaiProvider()(AGENT_MODEL);
}

export type WebResult = { title: string; url: string; snippet: string };

// Real web search via Tavily.
export async function tavilySearch(
  query: string,
): Promise<{ answer: string | null; results: WebResult[] }> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) {
    return { answer: null, results: [] };
  }
  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: key,
        query,
        search_depth: "basic",
        max_results: 5,
        include_answer: true,
      }),
    });
    if (!res.ok) return { answer: null, results: [] };
    const data = (await res.json()) as {
      answer?: string;
      results?: { title?: string; url?: string; content?: string }[];
    };
    const results: WebResult[] = (data.results ?? []).slice(0, 5).map((r) => ({
      title: r.title ?? r.url ?? "Result",
      url: r.url ?? "",
      snippet: (r.content ?? "").slice(0, 400),
    }));
    return { answer: data.answer ?? null, results };
  } catch {
    return { answer: null, results: [] };
  }
}

// Generate (or iterate on) a complete, self-contained website as a single HTML document.
export async function generateSiteHtml(opts: {
  prompt: string;
  previousHtml?: string | null;
}): Promise<string> {
  const iteration = opts.previousHtml
    ? `\n\nThis is an ITERATION on an existing site. Here is the current HTML — keep what works and apply the requested change:\n\`\`\`html\n${opts.previousHtml.slice(0, 26000)}\n\`\`\``
    : "";

  const { text } = await generateText({
    model: agentModel(),
    system: `You are Warp, an elite web designer and front-end engineer.
You output a SINGLE, COMPLETE, production-quality HTML document (a full <!DOCTYPE html> page).
STRICT RULES:
- Return ONLY the raw HTML. No markdown fences, no commentary.
- Inline ALL CSS in a <style> tag and ALL JS in a <script> tag — everything must live in one file so it renders in an iframe with no external files.
- Modern, premium, responsive design: strong hierarchy, generous spacing, smooth hover states, tasteful animation.
- You MAY load Google Fonts via <link> and images from https://images.unsplash.com or https://picsum.photos. No other external scripts/frameworks.
- Real content and sections (hero, features/sections, footer). Never placeholders.`,
    prompt: `Build/modify this website.\n\nRequest: """${opts.prompt}"""${iteration}`,
  });

  let html = text.trim();
  // Strip accidental fences.
  html = html
    .replace(/^```(?:html)?\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  return html;
}

// Short, real run report for an automation using OpenAI.
export async function generateRunReport(opts: {
  automationName: string;
  automationType: string;
  agentName: string;
}): Promise<string> {
  const { text } = await generateText({
    model: agentModel(),
    system: `You are ${opts.agentName}, an autonomous operations agent. Produce a concise 2-4 sentence result report for the automation you just ran. Be concrete and useful.`,
    prompt: `Run the "${opts.automationName}" automation (type: ${opts.automationType}) now and report the outcome.`,
  });
  return text.trim();
}
