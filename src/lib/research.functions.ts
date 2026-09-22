import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type ResearchPayload = {
  provider: "google" | "perplexity" | "tavily" | "none";
  query: string;
  answer: string | null;
  results: { title: string; url: string; snippet: string }[];
  error?: string;
};

/**
 * Live research for the Superagent research surface.
 * Google Search by default (own key, no workspace credits). `deep` switches to
 * Perplexity, which is billed, so it is always an explicit opt-in.
 */
export const runResearch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { query: string; deep?: boolean }) =>
    z.object({ query: z.string().min(2).max(500), deep: z.boolean().optional() }).parse(d),
  )
  .handler(async ({ data }): Promise<ResearchPayload> => {
    const { researchWeb } = await import("./research.server");
    const res = await researchWeb(data.query, 8, data.deep ? "perplexity" : "google");
    return {
      provider: res.provider,
      query: data.query,
      answer: res.answer,
      results: res.results,
      ...(res.error ? { error: res.error } : {}),
    };
  });
