import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { sanitizeUserText } from "@/lib/ai-errors";
import { assertProjectAccess, supabaseForUser } from "../project-files";

/** Stored pre-redesign error messages embedded the serving backend and
 *  internal secret names. Scrub exactly those strings on read (signature
 *  match only — file contents and normal chat text are never rewritten).
 *  Mirrors scrubLegacyErrorParts in src/lib/projects.functions.ts. */
function scrubLegacyErrorParts(parts: unknown): unknown {
  const looksLegacy = (s: string) =>
    s.includes("(model:") ||
    s.includes("AI gateway") ||
    s.includes("LOVABLE_API_KEY") ||
    s.includes("needs to be re-issued");
  if (typeof parts === "string") {
    return looksLegacy(parts) ? sanitizeUserText(parts, 500) : parts;
  }
  if (Array.isArray(parts)) {
    return parts.map((p) => scrubLegacyErrorParts(p));
  }
  if (parts && typeof parts === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(parts as Record<string, unknown>)) {
      // Stored parts come from chat requests: never let a key rewire the
      // copy's prototype for whoever reads the history next.
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      out[k] = scrubLegacyErrorParts(v);
    }
    return out;
  }
  return parts;
}

export default defineTool({
  name: "get_project_messages",
  title: "Get project messages",
  description:
    "Load the build chat history of a Black Whole project owned by the signed-in user (or shared with them), oldest first. This is the conversation that built the site.",
  inputSchema: {
    projectId: z.string().describe("The project id (UUID)."),
    limit: z
      .number()
      .int()
      .optional()
      .describe("Maximum number of messages to return (default 100, max 400)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ projectId, limit }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    try {
      await assertProjectAccess(ctx, projectId, false);
    } catch {
      return { content: [{ type: "text", text: "Project not found" }], isError: true };
    }
    const take = Math.min(Math.max(limit ?? 100, 1), 400);
    const { data: messages, error } = await supabaseForUser(ctx)
      .from("messages")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true })
      .limit(take);
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    const cleaned = (messages ?? []).map((m) => ({
      ...m,
      parts: scrubLegacyErrorParts((m as { parts?: unknown }).parts),
      content:
        typeof (m as { content?: unknown }).content === "string"
          ? scrubLegacyErrorParts((m as { content: string }).content)
          : (m as { content?: unknown }).content,
    }));
    return {
      content: [{ type: "text", text: JSON.stringify(cleaned) }],
      structuredContent: { projectId, messages: cleaned },
    };
  },
});
