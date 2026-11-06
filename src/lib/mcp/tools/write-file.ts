import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { writeFiles, previewUrl } from "../project-files";

export default defineTool({
  name: "write_file",
  title: "Create or update project files",
  description:
    "Write one or more files into a Black Whole project — this is how you actually build the website. Give full file contents (not diffs). Writing index.html also refreshes the project's live preview. Returns the preview URL.",
  inputSchema: {
    projectId: z.string().describe("The project id (UUID)."),
    files: z
      .array(
        z.object({
          path: z.string().describe("File path, e.g. index.html, styles.css, src/app.js."),
          content: z.string().describe("The complete file contents."),
        }),
      )
      .min(1)
      .describe("Files to write. Existing paths are overwritten with the new contents."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ projectId, files }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    try {
      const { written } = await writeFiles(ctx, projectId, files);
      const url = previewUrl(projectId);
      return {
        content: [
          {
            type: "text",
            text: `Wrote ${written} file${written === 1 ? "" : "s"} (${files
              .map((f) => f.path)
              .join(", ")}).\nPreview: ${url}`,
          },
        ],
        structuredContent: { written, previewUrl: url },
      };
    } catch (e) {
      return {
        content: [{ type: "text", text: e instanceof Error ? e.message : "Failed" }],
        isError: true,
      };
    }
  },
});
