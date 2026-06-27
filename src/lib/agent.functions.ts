import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { AIModel } from "./ai-gateway.server";

export type { AIModel };

export function estimateCredits(prompt: string) {
  const len = prompt.trim().length;
  return Math.max(1, Math.min(6, Math.ceil(len / 110)));
}

export const analyzePrompt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { prompt: string; model?: string }) =>
    z.object({ prompt: z.string().min(1).max(4000), model: z.string().optional() }).parse(d),
  )
  .handler(async ({ data }) => {
    const { analyzePromptAI } = await import("./cosmic-agent.server");
    const result = await analyzePromptAI(data.prompt, (data.model as AIModel) ?? "gemini-flash");
    return { ...result, estimatedCredits: estimateCredits(data.prompt) };
  });

export const planBuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      projectId: string;
      prompt: string;
      answers: { question: string; answer: string }[];
      isIteration?: boolean;
      model?: string;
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
          model: z.string().optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const cost = estimateCredits(data.prompt);

    const { data: project } = await supabase
      .from("projects")
      .select("id, user_id, preview_html")
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!project) throw new Error("Project not found");

    const { data: credits } = await supabase
      .from("credits")
      .select("balance")
      .eq("user_id", userId)
      .maybeSingle();
    const balance = credits?.balance ?? 0;
    if (balance < cost) throw new Error(`INSUFFICIENT_CREDITS:${cost}:${balance}`);

    const { planBuildAI, extractCloneUrl, fetchCloneReference } = await import(
      "./cosmic-agent.server"
    );
    const cloneUrl = extractCloneUrl(data.prompt);
    const cloneReference = cloneUrl ? await fetchCloneReference(cloneUrl) : null;
    const plan = await planBuildAI({
      prompt: data.prompt,
      answers: data.answers,
      previousHtml: data.isIteration ? project.preview_html : null,
      cloneReference,
      model: (data.model as AIModel) ?? "gemini-flash",
    });

    return { ...plan, cost, cloned: !!cloneReference };
  });

export const generateSite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      projectId: string;
      prompt: string;
      answers: { question: string; answer: string }[];
      isIteration?: boolean;
      name: string;
      summary: string;
      plan: string[];
      files: string[];
      model?: string;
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
          name: z.string().min(1).max(120),
          summary: z.string().min(1).max(600),
          plan: z.array(z.string()).min(1).max(12),
          files: z.array(z.string()).min(1).max(12),
          model: z.string().optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const cost = estimateCredits(data.prompt);

    const { data: project } = await supabase
      .from("projects")
      .select("*")
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!project) throw new Error("Project not found");

    const { data: credits } = await supabase
      .from("credits")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    const balance = credits?.balance ?? 0;
    if (balance < cost) {
      throw new Error(`INSUFFICIENT_CREDITS:${cost}:${balance}`);
    }

    const { generateHtmlAI, extractCloneUrl, fetchCloneReference } = await import(
      "./cosmic-agent.server"
    );
    const cloneUrl = extractCloneUrl(data.prompt);
    const cloneReference = cloneUrl ? await fetchCloneReference(cloneUrl) : null;
    const { files: code, html } = await generateHtmlAI({
      prompt: data.prompt,
      answers: data.answers,
      previousHtml: data.isIteration ? project.preview_html : null,
      plan: data.plan,
      name: data.name,
      cloneReference,
      model: (data.model as AIModel) ?? "gemini-flash",
    });

    const newBalance = balance - cost;
    await supabase.from("credits").update({ balance: newBalance }).eq("user_id", userId);
    await supabase.from("credit_ledger").insert({
      user_id: userId,
      delta: -cost,
      reason: `Build: ${data.name}`,
    });

    await supabase
      .from("projects")
      .update({
        name: project.name === "New Project" ? data.name : project.name,
        preview_html: html,
        status: "built",
      })
      .eq("id", data.projectId);

    await supabase.from("messages").insert({
      project_id: data.projectId,
      user_id: userId,
      role: "assistant",
      content: data.summary,
      parts: {
        plan: data.plan,
        files: code.map((f) => f.path),
        code,
        name: data.name,
      },
    });

    return {
      name: data.name,
      summary: data.summary,
      plan: data.plan,
      files: code.map((f) => f.path),
      code,
      html,
      cost,
      newBalance,
    };
  });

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
