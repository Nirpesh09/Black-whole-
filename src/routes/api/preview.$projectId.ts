// ---------------------------------------------------------------------------
// GET /api/preview/:projectId — the Node.js preview server.
//
// Serves the project's generated site as a real HTTP response: correct
// `text/html; charset=utf-8` content type, byte-for-byte the HTML the agent
// wrote. Access is granted only with a short-lived signed token minted for
// the project's owner (the sandboxed preview iframe cannot send cookies),
// and only this app may frame the response.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod } from "@/lib/api";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyPreviewToken } from "@/lib/preview-token.server";
import { injectXray } from "@/components/workspace/xray";
import { injectPreviewErrorBridge } from "@/lib/preview-error-bridge";
import { assembleHtml, type GeneratedFile } from "@/lib/cosmic-agent.server";

export const Route = createFileRoute("/api/preview/$projectId")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const methodError = assertMethod(request, "GET");
        if (methodError) return methodError;

        // Cheap route, but the token check is CPU-only — keep it bounded.
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 120, windowMs: 60_000, scope: "preview" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const { projectId } = params;
        const url = new URL(request.url);
        const userId = url.searchParams.get("u") ?? "";
        const token = url.searchParams.get("t");
        const xray = url.searchParams.get("xray") === "1";

        if (!/^[0-9a-f-]{36}$/i.test(projectId) || !userId) {
          return new Response("Bad request", { status: 400 });
        }
        if (!verifyPreviewToken(projectId, userId, token)) {
          return new Response("Preview link expired — reopen the workspace.", { status: 403 });
        }

        const { data: project, error } = await supabaseAdmin
          .from("projects")
          .select("id, user_id, preview_html")
          .eq("id", projectId)
          .maybeSingle();
        if (error) return new Response("Preview unavailable", { status: 500 });
        if (!project || project.user_id !== userId) {
          return new Response("Preview unavailable", { status: 404 });
        }

        let rawHtml = project.preview_html;
        if (!rawHtml) {
          // The build has written real files but no completed build_website
          // call has stamped preview_html yet (still building, or a run
          // paused mid-way). Serve the latest file set assembled exactly
          // the way a finished build would, so the Preview tab always
          // shows the site as it currently exists instead of a dead 404.
          const { data: rows } = await supabaseAdmin
            .from("messages")
            .select("parts, created_at")
            .eq("project_id", projectId)
            .eq("role", "file")
            .order("created_at", { ascending: false })
            .limit(200);
          const latestByPath = new Map<string, string>();
          for (const row of rows ?? []) {
            const pf = (row.parts as { project_file?: { path?: string; content?: string } } | null)
              ?.project_file;
            if (pf?.path && typeof pf.content === "string" && !latestByPath.has(pf.path)) {
              latestByPath.set(pf.path, pf.content);
            }
          }
          const files: GeneratedFile[] = [...latestByPath.entries()].map(([path, content]) => ({
            path,
            content,
          }));
          if (files.length) rawHtml = assembleHtml(files);
        }
        if (!rawHtml) {
          return new Response("Preview unavailable", { status: 404 });
        }

        // The error bridge is preview-only: it reports runtime errors back to
        // the workspace so the agent can fix them. Published sites never get it.
        const withBridge = injectPreviewErrorBridge(rawHtml);
        const html = xray ? injectXray(withBridge) : withBridge;

        return new Response(html, {
          status: 200,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-store",
            // Only the workspace may frame this preview.
            "content-security-policy": "frame-ancestors 'self'",
            "referrer-policy": "no-referrer",
          },
        });
      },
    },
  },
});
