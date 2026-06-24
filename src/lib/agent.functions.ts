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

// Phase 1: produce the plan/file-tree (no credit debit yet) so the UI can
// stream progress live before the slower HTML generation runs.
export const planBuild = createServerFn({ method: "POST" })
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

    const { data: project } = await supabase
      .from("projects")
      .select("id, user_id, preview_html")
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!project) throw new Error("Project not found");

    // Fail early if the user can't afford the build.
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
    });

    return { ...plan, cost, cloned: !!cloneReference };
  });

// Phase 2: generate the full HTML for the approved plan, debit credits, persist.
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

    // Generate the HTML for the approved plan (with optional clone reference)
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
    });

    // Debit credits
    const newBalance = balance - cost;
    await supabase.from("credits").update({ balance: newBalance }).eq("user_id", userId);
    await supabase.from("credit_ledger").insert({
      user_id: userId,
      delta: -cost,
      reason: `Build: ${data.name}`,
    });

    // Persist project
    await supabase
      .from("projects")
      .update({
        name: project.name === "New Project" ? data.name : project.name,
        preview_html: html,
        status: "built",
      })
      .eq("id", data.projectId);

    // Persist assistant message (store real generated file contents so the
    // code view can show the multi-file project on reload).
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
