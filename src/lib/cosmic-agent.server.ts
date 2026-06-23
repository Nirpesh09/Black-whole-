// Server-only AI logic for the Cosmic AI agent.
import { generateText, Output } from "ai";
import { z } from "zod";
import { createLovableAiGatewayProvider } from "./ai-gateway.server";

const MODEL = "google/gemini-3-flash-preview";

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
}) {
  const provider = getProvider();
  const answerText = opts.answers.length
    ? opts.answers.map((a) => `- ${a.question} => ${a.answer}`).join("\n")
    : "(none provided)";
  const iteration = opts.previousHtml
    ? "\n\nThis is an iteration on an existing site — the plan should describe the requested change, not a from-scratch rebuild."
    : "";

  const { output } = await generateText({
    model: provider(MODEL),
    output: Output.object({ schema: planSchema }),
    system: `${PERSONA}

You are about to build a website. Produce ONLY the build plan (no HTML yet) so the user can watch progress in real time.
- "name": short product name (2-4 words).
- "summary": one friendly first-person sentence describing what you'll build (e.g. "I built a sleek...").
- "plan": 3-7 concise present-tense action steps (e.g. "Set up the hero and layout").
- "files": 3-10 realistic file paths you are conceptually creating (e.g. "index.html", "styles/main.css", "components/Hero.tsx").`,
    prompt: `Idea: """${opts.prompt}"""\n\nUser preferences:\n${answerText}${iteration}`,
  });
  return output;
}

// ---- Phase 2: generate the full HTML for the agreed plan ----
const htmlSchema = z.object({ html: z.string() });

export async function generateHtmlAI(opts: {
  prompt: string;
  answers: { question: string; answer: string }[];
  previousHtml?: string | null;
  plan: string[];
  name: string;
}) {
  const provider = getProvider();
  const answerText = opts.answers.length
    ? opts.answers.map((a) => `- ${a.question} => ${a.answer}`).join("\n")
    : "(none provided)";

  const iterationContext = opts.previousHtml
    ? `\n\nThis is an iteration on an existing site. Here is the current HTML to improve/modify based on the new request (keep what works, apply the change):\n\`\`\`html\n${opts.previousHtml.slice(0, 24000)}\n\`\`\``
    : "";

  const { output } = await generateText({
    model: provider(MODEL),
    output: Output.object({ schema: htmlSchema }),
    system: `${PERSONA}

You generate a COMPLETE, self-contained, production-quality website as a single HTML document in the "html" field.

STRICT RULES:
- One full HTML document: <!DOCTYPE html> ... </html>.
- All CSS in a single <style> tag in <head>. All JS in a <script> tag before </body>.
- Modern, premium, responsive design with strong visual hierarchy, generous spacing, smooth hover states, and tasteful animation.
- You MAY load Google Fonts via a <link> tag and use images from https://images.unsplash.com or https://picsum.photos. No other external scripts/frameworks.
- Make it genuinely impressive and complete (hero, real sections, footer) — never a placeholder.`,
    prompt: `Build this website titled "${opts.name}".

Idea: """${opts.prompt}"""

Approved plan:
${opts.plan.map((p, i) => `${i + 1}. ${p}`).join("\n")}

User preferences:
${answerText}${iterationContext}`,
  });
  return output;
}


// Auto-answer: pick best answers for the questions (used by the Auto-answer button server-side fallback).
export async function autoAnswerAI(prompt: string, questions: ClarifyQuestion[]) {
  // Deterministic: choose the model-suggested option for each question.
  return questions.map((q) => ({
    question: q.question,
    answer: q.options[q.suggested] ?? q.options[0],
  }));
}
