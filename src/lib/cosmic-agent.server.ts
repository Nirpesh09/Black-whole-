// Server-only AI logic for the Black Whole agent.
// Uses generateObject (not generateText + Output.object) for reliable structured output
// across all providers including Google's OpenAI-compatible Gemini endpoint.
import { generateObject, generateText } from "ai";
import { z } from "zod";
import { inlineProjectScript } from "./preview-links";
import { getModelProvider, type AIModel } from "./ai-gateway.server";
import { safeWebsiteUrl } from "./web-browse.server";

export type CloneReference = {
  url: string;
  title: string;
  description: string;
  text: string;
};

// Detects a "clone this URL" intent in the prompt and returns the URL to clone.
export function extractCloneUrl(prompt: string): string | null {
  const m = prompt.match(/https?:\/\/[^\s"'<>)]+/i);
  if (!m) return null;
  const wantsClone =
    /clone|copy|recreate|replicate|rebuild|like this|same as|inspired by|based on/i.test(prompt);
  return wantsClone ? m[0].replace(/[.,)]+$/, "") : null;
}

// Fetches a page server-side and extracts a compact reference.
export async function fetchCloneReference(url: string): Promise<CloneReference | null> {
  try {
    // SSRF guard: only allow fetching public websites.
    let safeUrl: string;
    try {
      safeUrl = (await safeWebsiteUrl(url)).toString();
    } catch {
      return null;
    }
    // Security (critical, 2026-12-03): the first URL is SSRF-checked by
    // safeWebsiteUrl, but `redirect: "follow"` would let a public page
    // 302-redirect the fetch to a private/internal address (169.254.x,
    // localhost, cloud metadata) with no further check. Follow redirects
    // manually and re-validate EVERY hop through safeWebsiteUrl, exactly
    // like browsePage does.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    let current = safeUrl;
    let res: Response | null = null;
    try {
      for (let hop = 0; hop < 5; hop++) {
        const r = await fetch(current, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; WarpBot/1.0; +https://warpbuilder.app)",
            Accept: "text/html,application/xhtml+xml",
          },
          redirect: "manual",
          signal: controller.signal,
        });
        const location = r.headers.get("location");
        if (r.status >= 300 && r.status < 400 && location) {
          await r.arrayBuffer().catch(() => null);
          current = (await safeWebsiteUrl(new URL(location, current).toString())).toString();
          continue;
        }
        res = r;
        break;
      }
    } finally {
      clearTimeout(timeout);
    }
    if (!res || !res.ok) return null;
    let html = await res.text();

    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim() : "";
    const descMatch = html.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i,
    );
    const description = descMatch ? descMatch[1].trim() : "";

    html = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<svg[\s\S]*?<\/svg>/gi, " ");

    const text = html
      .replace(/<[^>]+>/g, " ")
      .replace(/&[a-z]+;/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 7000);

    return { url, title, description, text };
  } catch {
    return null;
  }
}

function cloneBlock(ref: CloneReference | null | undefined): string {
  if (!ref) return "";
  return `\n\nCLONE TARGET — recreate the look, structure, sections, tone and content of this real website as closely as you can (improve quality where helpful):
URL: ${ref.url}
Title: ${ref.title || "(none)"}
Description: ${ref.description || "(none)"}
Extracted page content:
"""${ref.text}"""`;
}

const PERSONA = `You are Black Whole, a friendly, highly competent senior product engineer who builds beautiful, modern websites. You are warm, concise, and confident — like a great pair-programmer. You build production-quality, visually striking single-page websites.`;

export type ClarifyQuestion = {
  question: string;
  options: string[];
  suggested: number;
};

const analyzeSchema = z.object({
  needsClarification: z.boolean(),
  intro: z.string(),
  questions: z.array(
    z.object({
      question: z.string(),
      options: z.array(z.string()),
      suggested: z.number(),
    }),
  ),
});

export async function analyzePromptAI(prompt: string, model: AIModel = "gpt-4o-mini") {
  const provider = getModelProvider(model);
  try {
    const { object } = await generateObject({
      model: provider,
      schema: analyzeSchema,
      system: `${PERSONA}
The user gives you a website idea. Analyze it and produce 2 to 4 short, high-impact clarifying questions that will make the final website dramatically better (e.g. style/vibe, color direction, target audience, key sections, tone). Each question must have 2-4 concrete clickable options. Pick the best default option index in "suggested". Keep "intro" to one friendly sentence acknowledging the idea. Always set needsClarification true unless the prompt is already extremely detailed.`,
      prompt: `Website idea: """${prompt}"""`,
    });
    return object;
  } catch (err) {
    // If structured output fails, return a safe no-clarification default
    console.error("[analyzePromptAI] generateObject failed:", err);
    return {
      needsClarification: false,
      intro: "Great idea! Building it now.",
      questions: [] as ClarifyQuestion[],
    };
  }
}

// ---- Phase 1: fast planning (name, summary, plan, files) ----
const planSchema = z.object({
  name: z.string(),
  summary: z.string(),
  plan: z.array(z.string()),
  files: z.array(z.string()),
});

export async function planBuildAI(opts: {
  prompt: string;
  answers: { question: string; answer: string }[];
  previousHtml?: string | null;
  cloneReference?: CloneReference | null;
  model?: AIModel;
}) {
  const provider = getModelProvider(opts.model ?? "gpt-4o-mini");
  const answerText = opts.answers.length
    ? opts.answers.map((a) => `- ${a.question} => ${a.answer}`).join("\n")
    : "(none provided)";
  const iteration = opts.previousHtml
    ? "\n\nThis is an iteration on an existing site — the plan should describe the requested change, not a from-scratch rebuild."
    : "";
  const clone = cloneBlock(opts.cloneReference);

  try {
    const { object } = await generateObject({
      model: provider,
      schema: planSchema,
      system: `${PERSONA}

You are about to build a website. Produce ONLY the build plan (no HTML yet) so the user can watch progress in real time.
- "name": short product name (2-4 words).
- "summary": one friendly first-person sentence describing what you'll build (e.g. "I'll build a sleek coffee shop site with online ordering and a warm amber palette.").
- "plan": 3-7 concise present-tense action steps (e.g. "Set up the hero and layout"). If a CLONE TARGET is provided, the steps should describe recreating that site's sections.
- "files": 3-10 realistic file paths you are conceptually creating (e.g. "index.html", "styles/main.css", "components/Hero.tsx").`,
      prompt: `Idea: """${opts.prompt}"""\n\nUser preferences:\n${answerText}${iteration}${clone}`,
    });
    return object;
  } catch (err) {
    console.error("[planBuildAI] generateObject failed:", err);
    // Fallback: generate a minimal plan from plain text
    const { text } = await generateText({
      model: provider,
      system: PERSONA,
      prompt: `Give me a short name (2-4 words), a one-sentence summary starting with "I'll", three to five action steps, and three file names for building this website. Format as JSON with keys: name, summary, plan (array), files (array). Idea: """${opts.prompt}"""`,
    });
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as {
          name?: string;
          summary?: string;
          plan?: string[];
          files?: string[];
        };
        return {
          name: parsed.name ?? "My Website",
          summary: parsed.summary ?? "I'll build a beautiful website for you.",
          plan: Array.isArray(parsed.plan)
            ? parsed.plan.slice(0, 7)
            : ["Design layout", "Build sections", "Polish and finalize"],
          files: Array.isArray(parsed.files)
            ? parsed.files.slice(0, 10)
            : ["index.html", "styles.css", "script.js"],
        };
      }
    } catch {
      // An invalid model response falls through to the default project plan.
    }
    return {
      name: "My Website",
      summary: "I'll build a beautiful, responsive website based on your idea.",
      plan: [
        "Design the layout and hero section",
        "Build the main content sections",
        "Add styling and animations",
        "Polish and finalize",
      ],
      files: ["index.html", "styles.css", "script.js"],
    };
  }
}

// ---- Phase 2: generate the full HTML for the agreed plan ----
export type GeneratedFile = { path: string; content: string };

const filesSchema = z.object({
  files: z.array(
    z.object({
      path: z.string(),
      content: z.string(),
    }),
  ),
});

export function assembleHtml(files: GeneratedFile[]): string {
  const byName = new Map(files.map((f) => [f.path.replace(/^\.?\//, ""), f.content]));
  const htmlFile =
    files.find((f) => /index\.html$/i.test(f.path)) ??
    files.find((f) => /\.html$/i.test(f.path)) ??
    files[0];
  let html = htmlFile?.content ?? "";

  html = html.replace(
    /<link[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
    (match, href: string) => {
      const key = String(href).replace(/^\.?\//, "");
      const css = byName.get(key);
      return css ? `<style>\n${css}\n</style>` : match;
    },
  );

  html = html.replace(
    /<script[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi,
    (match, src: string) => {
      const key = String(src).replace(/^\.?\//, "");
      const js = byName.get(key);
      if (!js) return match;
      return inlineProjectScript(match, js);
    },
  );

  return html;
}

export async function generateHtmlAI(opts: {
  prompt: string;
  answers: { question: string; answer: string }[];
  previousHtml?: string | null;
  plan: string[];
  name: string;
  cloneReference?: CloneReference | null;
  model?: AIModel;
}): Promise<{ files: GeneratedFile[]; html: string }> {
  const provider = getModelProvider(opts.model ?? "gpt-4o-mini");
  const answerText = opts.answers.length
    ? opts.answers.map((a) => `- ${a.question} => ${a.answer}`).join("\n")
    : "(none provided)";

  const iterationContext = opts.previousHtml
    ? `\n\nThis is an iteration on an existing site. Here is the current assembled HTML to improve/modify based on the new request (keep what works, apply the change):\n\`\`\`html\n${opts.previousHtml.slice(0, 24000)}\n\`\`\``
    : "";
  const clone = cloneBlock(opts.cloneReference);

  const systemPrompt = `${PERSONA}

You generate a COMPLETE, production-quality website as a small MULTI-FILE project in the "files" array. Each file has a "path" and full "content".

STRICT RULES:
- ALWAYS include "index.html" as the main entry. It must reference its sibling files with RELATIVE paths only: <link rel="stylesheet" href="styles.css"> and <script src="script.js"></script> (no leading slash, no folders for css/js).
- Split the project into clear files, e.g.: "index.html", "styles.css", "script.js", and optionally "about.html" or a "README.md". Aim for 3-6 files. Never cram everything into a single file.
- index.html must be a full document: <!DOCTYPE html> ... </html>.
- Modern, premium, responsive design with strong visual hierarchy, generous spacing, smooth hover states, and tasteful animation.
- You MAY load Google Fonts via a <link> tag and use images from https://images.unsplash.com or https://picsum.photos. No other external scripts/frameworks.
- Make it genuinely impressive and complete (hero, real sections, footer) — never a placeholder.
- If a CLONE TARGET is provided, faithfully recreate its layout, sections, copy and overall feel (you may refine and polish it).`;

  const userPrompt = `Build this website titled "${opts.name}".

Idea: """${opts.prompt}"""

Approved plan:
${opts.plan.map((p, i) => `${i + 1}. ${p}`).join("\n")}

User preferences:
${answerText}${iterationContext}${clone}`;

  try {
    const { object } = await generateObject({
      model: provider,
      schema: filesSchema,
      system: systemPrompt,
      prompt: userPrompt,
    });
    const files = (object.files ?? []).filter((f) => f.path && f.content);
    const html = assembleHtml(files);
    return { files, html };
  } catch (err) {
    console.error("[generateHtmlAI] generateObject failed, falling back to generateText:", err);
    // Fallback: ask for raw JSON in plain text mode
    const { text } = await generateText({
      model: provider,
      system: systemPrompt,
      prompt: `${userPrompt}

IMPORTANT: Respond with ONLY a valid JSON object matching this schema exactly:
{"files": [{"path": "index.html", "content": "..."}, {"path": "styles.css", "content": "..."}, {"path": "script.js", "content": "..."}]}
No markdown, no explanation, just the raw JSON.`,
    });
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as { files?: GeneratedFile[] };
        const files = (parsed.files ?? []).filter((f: GeneratedFile) => f.path && f.content);
        if (files.length > 0) {
          const html = assembleHtml(files);
          return { files, html };
        }
      }
    } catch (parseErr) {
      console.error("[generateHtmlAI] JSON parse fallback also failed:", parseErr);
    }
    throw new Error("AI generation failed after all retries. Please try again.");
  }
}

export async function autoAnswerAI(prompt: string, questions: ClarifyQuestion[]) {
  return questions.map((q) => ({
    question: q.question,
    answer: q.options[q.suggested] ?? q.options[0],
  }));
}
