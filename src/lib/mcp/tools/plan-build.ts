import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { estimateCredits } from "@/lib/agent.functions";
import type { AIModel } from "@/lib/ai-gateway.server";
import { supabaseForUser } from "../project-files";

export default defineTool({
  name: "plan_build",
  title: "Plan a site build",
  description:
    "Plan a website build for a Black Whole project owned by the signed-in user: returns a name, a one-sentence summary, ordered build steps, and the file list. This is step 1 of building — the MCP client then writes the files itself with write_file (and can publish with publish_project). Planning never charges credits; it only warns when the balance is below the estimated build cost.",
  inputSchema: {
    projectId: z.string().describe("The project id (UUID) to plan the build for."),
    prompt: z.string().min(1).max(4000).describe("What to build, in the user's words."),
    answers: z
      .array(z.object({ question: z.string(), answer: z.string() }))
      .max(8)
      .optional()
      .describe("Optional answers to clarifying questions about the build."),
    isIteration: z
      .boolean()
      .optional()
      .describe("Set true when this changes an already-built site instead of starting fresh."),
    model: z.string().optional().describe("Optional model id for the planner (default gpt-4o-mini)."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ projectId, prompt, answers, isIteration, model }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const userId = ctx.getUserId();
    if (!userId)
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const client = supabaseForUser(ctx);
    const cost = estimateCredits(prompt);

    const { data: project } = await client
      .from("projects")
      .select("id, user_id, preview_html")
      .eq("id", projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!project)
      return { content: [{ type: "text", text: "Project not found" }], isError: true };

    const { data: credits } = await client
      .from("credits")
      .select("balance")
      .eq("user_id", userId)
      .maybeSingle();
    const balance = credits?.balance ?? 0;
    const usageWarning = balance < cost;

    try {
      const { planBuildAI, extractCloneUrl, fetchCloneReference } = await import(
        "@/lib/cosmic-agent.server"
      );
      const cloneUrl = extractCloneUrl(prompt);
      const cloneReference = cloneUrl ? await fetchCloneReference(cloneUrl) : null;
      const plan = await planBuildAI({
        prompt,
        answers: answers ?? [],
        previousHtml: isIteration ? project.preview_html : null,
        cloneReference,
        model: (model as AIModel) ?? "gpt-4o-mini",
      });
      const result = { ...plan, cost, cloned: !!cloneReference, usageWarning };
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      };
    } catch (e) {
      return {
        content: [{ type: "text", text: e instanceof Error ? e.message : "Planning failed" }],
        isError: true,
      };
    }
  },
});
