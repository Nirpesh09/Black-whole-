import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../project-files";

function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "site";
}

export default defineTool({
  name: "publish_project",
  title: "Publish project",
  description:
    "Publish a Black Whole project owned by the signed-in user and return its live public URL. The project must already be built (have preview HTML) — build it first with plan_build + write_file, or in the workspace. Republishing keeps the project's existing public URL.",
  inputSchema: {
    projectId: z.string().describe("The project id (UUID) to publish."),
    siteName: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .describe("The public name for the site, used to build its URL slug on first publish."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ projectId, siteName }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const userId = ctx.getUserId();
    if (!userId)
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const client = supabaseForUser(ctx);
    const { data: project, error: fetchErr } = await client
      .from("projects")
      .select("*")
      .eq("id", projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (fetchErr) return { content: [{ type: "text", text: fetchErr.message }], isError: true };
    if (!project)
      return { content: [{ type: "text", text: "Project not found" }], isError: true };
    if (!project.preview_html)
      return {
        content: [{ type: "text", text: "Nothing to publish yet — build something first." }],
        isError: true,
      };

    // Slug stability (mirrors publishProject in src/lib/projects.functions.ts):
    // a published project's public address never changes on republish.
    let slug: string;
    if (project.published && project.slug) {
      slug = project.slug;
    } else {
      const { data: profile } = await client
        .from("profiles")
        .select("display_name")
        .eq("id", userId)
        .maybeSingle();
      const ownerSlug = slugify(profile?.display_name ?? "cosmic");
      const projectSlug = slugify(siteName);
      const base = projectSlug.startsWith(ownerSlug)
        ? projectSlug
        : `${ownerSlug}-${projectSlug}`.slice(0, 50);

      slug = base;
      let attempt = 0;
      while (attempt < 20) {
        const { data: clash } = await client
          .from("projects")
          .select("id")
          .eq("slug", slug)
          .neq("id", projectId)
          .maybeSingle();
        if (!clash) break;
        attempt += 1;
        slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
      }
    }

    const { data: updated, error } = await client
      .from("projects")
      .update({
        name: siteName,
        slug,
        published: true,
        published_html: project.preview_html,
        status: "published",
      })
      .eq("id", projectId)
      .eq("user_id", userId)
      .select()
      .single();
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    const { recordPublish } = await import("@/lib/publish-log.server");
    await recordPublish(projectId, userId);

    const base = process.env.PUBLIC_APP_URL || "https://blackwhole.online";
    const liveUrl = `${base}/p/${updated.slug}`;
    return {
      content: [{ type: "text", text: `Published "${updated.name}".\nLive URL: ${liveUrl}` }],
      structuredContent: { projectId: updated.id, slug: updated.slug, name: updated.name, liveUrl },
    };
  },
});
