import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { previewUrl, loadFiles } from "../project-files";

export default defineTool({
  name: "get_preview_url",
  title: "Get the live preview URL",
  description:
    "Return the URL where the project's site can be viewed right now, plus how many files it currently has. Use this to show the user their site after building.",
  inputSchema: {
    projectId: z.string().describe("The project id (UUID)."),
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ projectId }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    try {
      const { files } = await loadFiles(ctx, projectId);
      const url = previewUrl(projectId);
      return {
        content: [{ type: "text", text: `${url}\nFiles: ${files.length}` }],
        structuredContent: { previewUrl: url, fileCount: files.length },
      };
    } catch (e) {
      return {
        content: [{ type: "text", text: e instanceof Error ? e.message : "Failed" }],
        isError: true,
      };
    }
  },
});
