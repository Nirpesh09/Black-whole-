import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { AIModel } from "./ai-gateway.server";

export type { AIModel };

export function estimateCredits(prompt: string) {
  const len = prompt.trim().length;
  return Math.max(1, Math.min(6, Math.ceil(len / 110)));
}

export function estimatePromptCost(prompt: string) {
  const text = prompt.trim();
  const base = Math.max(1, Math.ceil(text.length / 140));
  const hits = (
    text.match(
      /\b(dashboard|ecommerce|e-commerce|auth|login|signup|payment|checkout|api|database|animation|multi-page|cms|booking|chart|graph|3d|realtime|clone|admin|integration)\b/gi,
    ) || []
  ).length;
  const complexity = Math.min(4, hits);
  return Math.max(1, Math.min(8, base + complexity));
}

export const analyzePrompt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { prompt: string; model?: string }) =>
    z.object({ prompt: z.string().min(1).max(4000), model: z.string().optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await (await import("@/lib/moderation.server")).assertAccountActive(userId);

    const submitCost = estimatePromptCost(data.prompt);
    const analysisCost = Math.max(1, Math.ceil(submitCost / 2));
    const total = submitCost + analysisCost;

    const { data: credits } = await supabase
      .from("credits")
      .select("balance")
      .eq("user_id", userId)
      .maybeSingle();
    const balance = credits?.balance ?? 0;

    // Credits are charged by ONE system now: agent runs reserve at creation
    // (see credits.server.ts). Prompt analysis no longer deducts — the
    // legacy soft deduction was retired with the auto-router redesign.
    const usageWarning = balance < total;

    const { analyzePromptAI } = await import("./cosmic-agent.server");
    const result = await analyzePromptAI(data.prompt, (data.model as AIModel) ?? "gpt-4o-mini");

    return {
      ...result,
      estimatedCredits: estimatePromptCost(data.prompt),
      submitCost,
      analysisCost,
      newBalance: balance,
      usageWarning,
    };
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
    await (await import("@/lib/moderation.server")).assertAccountActive(userId);
    const cost = estimateCredits(data.prompt);

    const { data: project } = await supabase
      .from("projects")
      .select("id, user_id, preview_html")
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!project) throw new Error("Project not found");

    // Soft usage model: check balance for informational purposes only.
    // Never hard-block — show a non-blocking warning instead.
    const { data: credits } = await supabase
      .from("credits")
      .select("balance")
      .eq("user_id", userId)
      .maybeSingle();
    const balance = credits?.balance ?? 0;
    const usageWarning = balance < cost;

    const { planBuildAI, extractCloneUrl, fetchCloneReference } = await import(
      "./cosmic-agent.server"
    );
    // Clone fetches: https only, default port, and a per-account quota so the
    // server cannot be used as a general-purpose fetcher.
    let cloneUrl = extractCloneUrl(data.prompt);
    if (cloneUrl) {
      try {
        const u = new URL(cloneUrl);
        if (u.protocol !== "https:" || u.port || u.username || u.password) cloneUrl = null;
      } catch {
        cloneUrl = null;
      }
    }
    if (cloneUrl) {
      const { getRequest } = await import("@tanstack/react-start/server");
      const { checkRateLimitShared } = await import("./rate-limit-shared.server");
      const verdict = await checkRateLimitShared(getRequest(), {
        limit: 10,
        windowMs: 60 * 60_000,
        scope: "clone-fetch",
        identity: userId,
      });
      if (!verdict.ok) cloneUrl = null;
    }
    const cloneReference = cloneUrl ? await fetchCloneReference(cloneUrl) : null;
    const plan = await planBuildAI({
      prompt: data.prompt,
      answers: data.answers,
      previousHtml: data.isIteration ? project.preview_html : null,
      cloneReference,
      model: (data.model as AIModel) ?? "gpt-4o-mini",
    });

    return { ...plan, cost, cloned: !!cloneReference, usageWarning };
  });

// NOTE (audit 3.4): the legacy `generateSite` server fn lived here and was
// deleted 2026-11-15. It generated first and deducted only
// min(cost, balance) via a non-atomic read-modify-write, bypassing the
// bw_* credit RPCs. Verified dead on fresh main at c8c16deb: zero
// importers repo-wide (the only other hit is the unrelated
// generateSiteHtml helper in agent-ai.server.ts). All builds go through
// the agent-background / build-chat reserve-settle path now. Do not
// re-add a soft-metering path.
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
