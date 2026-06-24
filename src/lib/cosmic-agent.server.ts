// Server-only AI logic for the Cosmic AI agent.
import { generateText, Output } from "ai";
import { z } from "zod";
import { createLovableAiGatewayProvider } from "./ai-gateway.server";

const MODEL = "google/gemini-3-flash-preview";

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

// Fetches a page server-side and extracts a compact reference (title, meta,
// visible text) the model can use to faithfully recreate the design.
export async function fetchCloneReference(url: string): Promise<CloneReference | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; CosmicAI/1.0; +https://cosmic.host)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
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

function getProvider() {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("Missing LOVABLE_API_KEY");
  return createLovableAiGatewayProvider(key);
}

const PERSONA = `You are Cosmic AI, a friendly, highly competent senior product engineer who builds beautiful, modern websites. You are warm, concise, and confident — like a great pair-programmer. You build production-quality, visually striking single-page websites.`;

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
      options: z.array(z.string()).min(2).max(4),
      suggested: z.number(),
    }),
  ),
});

export async function analyzePromptAI(prompt: string) {
  const provider = getProvider();
  const { output } = await generateText({
    model: provider(MODEL),
    output: Output.object({ schema: analyzeSchema }),
    system: `${PERSONA}
The user gives you a website idea. Analyze it and produce 2 to 4 short, high-impact clarifying questions that will make the final website dramatically better (e.g. style/vibe, color direction, target audience, key sections, tone). Each question must have 2-4 concrete clickable options. Pick the best default option index in "suggested". Keep "intro" to one friendly sentence acknowledging the idea. Always set needsClarification true unless the prompt is already extremely detailed.`,
    prompt: `Website idea: """${prompt}"""`,
  });
  return output;
}

// ---- Phase 1: fast planning (name, summary, plan, files) — shown live ----
const planSchema = z.object({
  name: z.string(),
  summary: z.string(),
  plan: z.array(z.string()).min(3).max(7),
  files: z.array(z.string()).min(3).max(10),
});

export async function planBuildAI(opts: {
  prompt: string;
  answers: { question: string; answer: string }[];
  previousHtml?: string | null;
  cloneReference?: CloneReference | null;
}) {
  const provider = getProvider();
  const answerText = opts.answers.length
    ? opts.answers.map((a) => `- ${a.question} => ${a.answer}`).join("\n")
    : "(none provided)";
  const iteration = opts.previousHtml
    ? "\n\nThis is an iteration on an existing site — the plan should describe the requested change, not a from-scratch rebuild."
    : "";
  const clone = cloneBlock(opts.cloneReference);

  const { output } = await generateText({
    model: provider(MODEL),
    output: Output.object({ schema: planSchema }),
    system: `${PERSONA}

You are about to build a website. Produce ONLY the build plan (no HTML yet) so the user can watch progress in real time.
- "name": short product name (2-4 words).
- "summary": one friendly first-person sentence describing what you'll build (e.g. "I built a sleek...").
- "plan": 3-7 concise present-tense action steps (e.g. "Set up the hero and layout"). If a CLONE TARGET is provided, the steps should describe recreating that site's sections.
- "files": 3-10 realistic file paths you are conceptually creating (e.g. "index.html", "styles/main.css", "components/Hero.tsx").`,
    prompt: `Idea: """${opts.prompt}"""\n\nUser preferences:\n${answerText}${iteration}${clone}`,
  });
  return output;
}

// ---- Phase 2: generate the full HTML for the agreed plan ----
export type GeneratedFile = { path: string; content: string };

const filesSchema = z.object({
  files: z
    .array(
      z.object({
        path: z.string(),
        content: z.string(),
      }),
    )
    .min(1)
    .max(8),
});

// Combine a multi-file project into one self-contained HTML document so it can
// render inside a sandboxed <iframe srcDoc> (relative file refs don't resolve
// there) and be published as a single document.
export function assembleHtml(files: GeneratedFile[]): string {
  const byName = new Map(files.map((f) => [f.path.replace(/^\.?\//, ""), f.content]));
  const htmlFile =
    files.find((f) => /index\.html$/i.test(f.path)) ??
    files.find((f) => /\.html$/i.test(f.path)) ??
    files[0];
  let html = htmlFile?.content ?? "";

  // Inline <link rel="stylesheet" href="styles.css"> -> <style>...</style>
  html = html.replace(
    /<link[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
    (match, href: string) => {
      const key = String(href).replace(/^\.?\//, "");
      const css = byName.get(key);
      return css ? `<style>\n${css}\n</style>` : match;
    },
  );

  // Inline <script src="app.js"></script> -> <script>...</script>
  html = html.replace(
    /<script[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi,
    (match, src: string) => {
      const key = String(src).replace(/^\.?\//, "");
      const js = byName.get(key);
      return js ? `<script>\n${js}\n</script>` : match;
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
}): Promise<{ files: GeneratedFile[]; html: string }> {
  const provider = getProvider();
  const answerText = opts.answers.length
    ? opts.answers.map((a) => `- ${a.question} => ${a.answer}`).join("\n")
    : "(none provided)";

  const iterationContext = opts.previousHtml
    ? `\n\nThis is an iteration on an existing site. Here is the current assembled HTML to improve/modify based on the new request (keep what works, apply the change):\n\`\`\`html\n${opts.previousHtml.slice(0, 24000)}\n\`\`\``
    : "";
  const clone = cloneBlock(opts.cloneReference);

  const { output } = await generateText({
    model: provider(MODEL),
    output: Output.object({ schema: filesSchema }),
    system: `${PERSONA}

You generate a COMPLETE, production-quality website as a small MULTI-FILE project in the "files" array. Each file has a "path" and full "content".

STRICT RULES:
- ALWAYS include "index.html" as the main entry. It must reference its sibling files with RELATIVE paths only: <link rel="stylesheet" href="styles.css"> and <script src="script.js"></script> (no leading slash, no folders for css/js).
- Split the project into clear files, e.g.: "index.html", "styles.css", "script.js", and optionally "about.html" or a "README.md". Aim for 3-6 files. Never cram everything into a single file.
- index.html must be a full document: <!DOCTYPE html> ... </html>.
- Modern, premium, responsive design with strong visual hierarchy, generous spacing, smooth hover states, and tasteful animation.
- You MAY load Google Fonts via a <link> tag and use images from https://images.unsplash.com or https://picsum.photos. No other external scripts/frameworks.
- Make it genuinely impressive and complete (hero, real sections, footer) — never a placeholder.
- If a CLONE TARGET is provided, faithfully recreate its layout, sections, copy and overall feel (you may refine and polish it).`,
    prompt: `Build this website titled "${opts.name}".

Idea: """${opts.prompt}"""

Approved plan:
${opts.plan.map((p, i) => `${i + 1}. ${p}`).join("\n")}

User preferences:
${answerText}${iterationContext}${clone}`,
  });

  const files = (output.files ?? []).filter((f) => f.path && f.content);
  const html = assembleHtml(files);
  return { files, html };
}


// Auto-answer: pick best answers for the questions (used by the Auto-answer button server-side fallback).
export async function autoAnswerAI(prompt: string, questions: ClarifyQuestion[]) {
  // Deterministic: choose the model-suggested option for each question.
  return questions.map((q) => ({
    question: q.question,
    answer: q.options[q.suggested] ?? q.options[0],
  }));
}
