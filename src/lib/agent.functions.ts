import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export function estimateCredits(prompt: string) {
  const len = prompt.trim().length;
  return Math.max(1, Math.min(6, Math.ceil(len / 110)));
}

export const analyzePrompt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { prompt: string }) =>
    z.object({ prompt: z.string().min(1).max(4000) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { analyzePromptAI } = await import("./cosmic-agent.server");
    const result = await analyzePromptAI(data.prompt);
    return { ...result, estimatedCredits: estimateCredits(data.prompt) };
  });

export const generateSite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      projectId: string;
      prompt: string;
      answers: { question: string; answer: string }[];
      isIteration?: boolean;
    }) =>
      z
        .object({
          projectId: z.string().uuid(),
          prompt: z.string().min(1).max(4000),
          answers: z
            .array(z.object({ question: z.string(), answer: z.string() }))
            .max(8)
            .default([]),
          isIteration: z.boolean().optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const cost = estimateCredits(data.prompt);

    // Verify ownership + get previous html for iterations
    const { data: project } = await supabase
      .from("projects")
      .select("*")
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!project) throw new Error("Project not found");

    // Check credits
    const { data: credits } = await supabase
      .from("credits")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    const balance = credits?.balance ?? 0;
    if (balance < cost) {
      throw new Error(`INSUFFICIENT_CREDITS:${cost}:${balance}`);
    }

    // Generate
    const { generateSiteAI } = await import("./cosmic-agent.server");
    const result = await generateSiteAI({
      prompt: data.prompt,
      answers: data.answers,
      previousHtml: data.isIteration ? project.preview_html : null,
    });

    // Debit credits
    const newBalance = balance - cost;
    await supabase.from("credits").update({ balance: newBalance }).eq("user_id", userId);
    await supabase.from("credit_ledger").insert({
      user_id: userId,
      delta: -cost,
      reason: `Generation: ${result.name}`,
    });

    // Persist project
    await supabase
      .from("projects")
      .update({
        name: project.name === "New Project" ? result.name : project.name,
        preview_html: result.html,
        status: "built",
      })
      .eq("id", data.projectId);

    // Persist assistant message (without the heavy html duplicated)
    await supabase.from("messages").insert({
      project_id: data.projectId,
      user_id: userId,
      role: "assistant",
      content: result.summary,
      parts: {
        plan: result.plan,
        files: result.files,
        name: result.name,
      },
    });

    return {
      name: result.name,
      summary: result.summary,
      plan: result.plan,
      files: result.files,
      html: result.html,
      cost,
      newBalance,
    };
  });

// Generates suggested answers for clarifying questions (Auto-answer button).
export const autoAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      prompt: string;
      questions: { question: string; options: string[]; suggested: number }[];
    }) =>
      z
        .object({
          prompt: z.string(),
          questions: z.array(
            z.object({
              question: z.string(),
              options: z.array(z.string()),
              suggested: z.number(),
            }),
          ),
        })
        .parse(d),
  )
  .handler(async ({ data }) => {
    const { autoAnswerAI } = await import("./cosmic-agent.server");
    return autoAnswerAI(data.prompt, data.questions);
  });
