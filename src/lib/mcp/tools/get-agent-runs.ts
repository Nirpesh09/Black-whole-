import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { getAgentRun, listProjectRuns } from "@/lib/agent-runs.server";
import { assertProjectAccess } from "../project-files";

/** Public shape of a run: status and progress only — never the model or
 *  route internals. Mirrors the GET /api/agent-background projection. */
function publicRun(run: {
  id: string;
  project_id: string;
  status: string;
  current_step?: string | null;
  prompt?: string | null;
  timeline?: unknown;
  result_summary?: string | null;
  created_at?: string;
  updated_at?: string;
  completed_at?: string | null;
}) {
  return {
    id: run.id,
    projectId: run.project_id,
    status: run.status,
    currentStep: run.current_step ?? null,
    prompt: run.prompt ?? null,
    timeline: Array.isArray(run.timeline) ? run.timeline : [],
    resultSummary: run.result_summary ?? null,
    createdAt: run.created_at,
    updatedAt: run.updated_at,
    completedAt: run.completed_at ?? null,
  };
}

export const getAgentRunsTool = defineTool({
  name: "get_agent_runs",
  title: "List agent runs for a project",
  description:
    "List the background agent runs (builds) for a Black Whole project owned by the signed-in user, most recent first. Use this to watch a build started from the workspace.",
  inputSchema: {
    projectId: z.string().describe("The project id (UUID)."),
    limit: z
      .number()
      .int()
      .optional()
      .describe("Maximum number of runs to return (default 10, max 25)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ projectId, limit }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const userId = ctx.getUserId();
    if (!userId)
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    try {
      // Owner-or-collaborator check on the user client first: agent_runs
      // rows are readable only through the admin client (RLS denies all
      // client access), exactly like GET /api/agent-background.
      await assertProjectAccess(ctx, projectId, false);
    } catch {
      return { content: [{ type: "text", text: "Project not found" }], isError: true };
    }
    try {
      const take = Math.min(Math.max(limit ?? 10, 1), 25);
      const runs = await listProjectRuns(projectId, userId, take);
      const visible = runs.map((r) => publicRun(r as never));
      return {
        content: [{ type: "text", text: JSON.stringify(visible) }],
        structuredContent: { projectId, runs: visible },
      };
    } catch (e) {
      return {
        content: [{ type: "text", text: e instanceof Error ? e.message : "Failed" }],
        isError: true,
      };
    }
  },
});

export const getAgentRunTool = defineTool({
  name: "get_agent_run",
  title: "Get an agent run",
  description:
    "Fetch one background agent run (build) by id — its status, current step, timeline, and result summary. The run must belong to the signed-in user.",
  inputSchema: {
    runId: z.string().describe("The agent run id (UUID)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ runId }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const userId = ctx.getUserId();
    if (!userId)
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    try {
      const run = await getAgentRun(runId);
      if (!run || run.user_id !== userId)
        return { content: [{ type: "text", text: "Run not found" }], isError: true };
      const visible = publicRun(run as never);
      return {
        content: [{ type: "text", text: JSON.stringify(visible) }],
        structuredContent: { run: visible },
      };
    } catch (e) {
      return {
        content: [{ type: "text", text: e instanceof Error ? e.message : "Failed" }],
        isError: true,
      };
    }
  },
});

export default getAgentRunsTool;
