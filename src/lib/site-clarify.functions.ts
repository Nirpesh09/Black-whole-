/**
 * Rocket-style clarification gate for the site builder.
 *
 * Before the first build of a new site, the agent asks ONE short question
 * with concrete selectable answers (title + description), exactly like
 * rocket.new does. The user can answer (the prompt is then redrafted and
 * shown back before building) or skip and build as-is.
 *
 * There is deliberately NO prompt score anywhere: the completeness grade
 * stays internal to the AI call and is never returned or shown.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ClarifyOption = { title: string; description: string };

export type ClarifyResult = {
  needed: boolean;
  reason: string;
  question: string;
  options: ClarifyOption[];
};

const clarifySchema = z.object({
  prompt: z.string().min(1).max(8000),
  projectName: z.string().max(120).optional(),
});

const redraftSchema = z.object({
  prompt: z.string().min(1).max(8000),
  question: z.string().max(600).optional(),
  answer: z.string().min(1).max(4000),
});

/** Best-effort timeout so a slow AI call can never stall a build. */
function withTimeout<T>(p: Promise<T>, ms = 16000, fallback: T): Promise<T> {
  return Promise.race([
    p.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

/** Parse a JSON object out of a model reply, tolerating code fences. */
function parseJson(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  const cleaned = raw.replace(/```json|```/g, "").trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

const NO_CLARIFY: ClarifyResult = { needed: false, reason: "", question: "", options: [] };

export const clarifyBrief = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => clarifySchema.parse(input))
  .handler(async ({ data }) => {
    const { callGeminiDirect } = await import("@/lib/ai-gateway.server");
    const raw = await withTimeout(
      callGeminiDirect({
        jsonMode: true,
        prompt: [
          `You are the clarification step of an AI website builder (like rocket.new).`,
          `A user just submitted this build brief:`,
          `"""${data.prompt}"""`,
          ``,
          `Decide whether ONE short clarifying question would meaningfully improve the build.`,
          `Ask only when a key direction is genuinely missing (what makes the business special, who the audience is, the style/mood, or the main goal). A brief that already names the product, its sections and any style direction needs NO question.`,
          ``,
          `Reply with ONLY JSON:`,
          `{"needed": true|false, "reason": "one short sentence", "question": "one clear question", "options": [{"title": "short label, max 5 words", "description": "one short sentence on what the visitor gets"}, ...]}`,
          ``,
          `Rules: exactly ONE question; exactly 4 options when needed=true; options must be concrete, distinct directions (not yes/no); reason is one short sentence explaining why you are asking.`,
          `When needed=false use empty strings and an empty options array. Use English only.`,
        ].join("\n"),
      }),
      16000,
      "",
    );
    const parsed = parseJson(raw);
    if (!parsed || parsed.needed !== true) return NO_CLARIFY;
    const options = Array.isArray(parsed.options)
      ? (parsed.options as Record<string, unknown>[])
          .filter((o) => typeof o?.title === "string" && (o.title as string).trim())
          .slice(0, 4)
          .map((o) => ({
            title: String(o.title).trim().slice(0, 80),
            description: typeof o.description === "string" ? o.description.trim().slice(0, 200) : "",
          }))
      : [];
    const question = typeof parsed.question === "string" ? parsed.question.trim() : "";
    if (!question || options.length < 2) return NO_CLARIFY;
    return {
      needed: true,
      reason: typeof parsed.reason === "string" ? parsed.reason.trim().slice(0, 200) : "",
      question,
      options,
    } satisfies ClarifyResult;
  });

export const redraftBrief = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => redraftSchema.parse(input))
  .handler(async ({ data }) => {
    const { callGeminiDirect } = await import("@/lib/ai-gateway.server");
    const raw = await withTimeout(
      callGeminiDirect({
        jsonMode: true,
        prompt: [
          `A user is building a website. Their original brief:`,
          `"""${data.prompt}"""`,
          ``,
          `The builder asked one clarifying question${data.question ? `: "${data.question}"` : ""}.`,
          `The user answered: "${data.answer}".`,
          ``,
          `Redraft the brief as the build instruction the AI agent will execute.`,
          `Reply with ONLY JSON:`,
          `{"enhanced": "First person redraft starting with \"I'm building\", 2-4 sentences, folding the user's answer in as the deciding direction, naming the key sections the site will have", "stack": "HTML5, Tailwind CSS, Lucide Icons, JavaScript"}`,
          `Use English only.`,
        ].join("\n"),
      }),
      16000,
      "",
    );
    const parsed = parseJson(raw) as { enhanced?: string; stack?: string } | null;
    const enhanced = typeof parsed?.enhanced === "string" ? parsed.enhanced.trim() : "";
    if (!enhanced) {
      // Fold the answer in deterministically rather than stalling the build.
      const answerLine = `${data.question ? `Direction: ${data.answer}` : data.answer}`;
      return { enhanced: `${data.prompt}\n\n${answerLine}. Build on that direction.`, stack: "HTML5, Tailwind CSS, Lucide Icons, JavaScript" };
    }
    return {
      enhanced,
      stack:
        typeof parsed?.stack === "string" && parsed.stack.trim()
          ? parsed.stack.trim()
          : "HTML5, Tailwind CSS, Lucide Icons, JavaScript",
    };
  });
