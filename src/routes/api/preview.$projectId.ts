// ---------------------------------------------------------------------------
// GET /api/preview/:projectId — the Node.js preview server.
//
// Serves the project's generated site as a real HTTP response: correct
// `text/html; charset=utf-8` content type, byte-for-byte the HTML the agent
// wrote. Access is granted only with a short-lived signed token minted for
// the project's owner (the sandboxed preview iframe cannot send cookies),
// and only this app may frame the response.
//
// Multi-page sites: the home page is the stored preview_html, and inner
// pages are served from the draft file set with ?page=<path> (see
// preview-links.ts). Every in-page link is rewritten to a preview URL that
// keeps the token and names the target page — a relative link would
// otherwise drop the token and navigate the iframe to /api/preview/<page>,
// which is not a project id and answers 400 "Bad request".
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
import { savedSiteFiles } from "@/lib/saved-site-files";
import { contentTypeFor, normalizeSitePath, pickFile } from "@/lib/site-platform.server";
import { cleanPreviewPage, inlinePreviewAssets, previewResponseHeaders, rewriteCssUrls, rewritePreviewLinks } from "@/lib/preview-links";
import { injectNavShim } from "@/lib/site-nav-shim";
import { canUseNativeDraftFiles, isolateNativeDraftHeaders } from "@/lib/native-draft-preview";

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
        // Inner page of the draft site (?page=tutors.html). Empty on the
        // first load, which serves the home page below.
        const pageParam = (url.searchParams.get("page") ?? "").trim();

        if (!/^[0-9a-f-]{36}$/i.test(projectId) || !userId) {
          return new Response("Bad request", { status: 400 });
        }
        if (!verifyPreviewToken(projectId, userId, token)) {
          return new Response("Preview link expired — reopen the workspace.", { status: 403 });
        }

        const { data: project, error } = await supabaseAdmin
          .from("projects")
          .select("id, user_id, preview_html, published")
          .eq("id", projectId)
          .maybeSingle();
        if (error) return new Response("Preview unavailable", { status: 500 });
        if (!project || project.user_id !== userId) {
          return new Response("Preview unavailable", { status: 404 });
        }

        // Every preview response is framed only by the workspace and is
        // never cached: the draft changes on every edit. The headers live
        // in preview-links.ts so they are unit-tested; the
        // Access-Control-Allow-Origin there is what lets the nav shim's
        // fetch read the next page from the opaque-origin preview iframe.
        const previewHeaders = previewResponseHeaders;
        const withPreviewChrome = (body: string) =>
          xray ? injectXray(injectPreviewErrorBridge(body)) : injectPreviewErrorBridge(body);
        const linkOpts = { projectId, userId, token: token ?? "", xray };

        // The draft file set — the same source the publish path reads, so
        // the preview shows exactly what publishing would ship.
        const loadDraftFiles = async (): Promise<{
          files: Record<string, string>;
          nativeDraft: boolean;
        }> => {
          const { data: rows } = await supabaseAdmin
            .from("messages")
            .select("parts")
            .eq("project_id", projectId)
            .in("role", ["file", "assistant"])
            .order("created_at", { ascending: false })
            .limit(200);
          const files: Record<string, string> = {};
          for (const f of savedSiteFiles(rows ?? [])) {
            files[normalizeSitePath(f.path)] = f.content;
          }
          if (!canUseNativeDraftFiles(project, Object.keys(files).length > 0)) {
            return { files, nativeDraft: false };
          }
          const { data: nativeFiles } = await supabaseAdmin
            .from("site_files")
            .select("path, content")
            .eq("project_id", projectId)
            .order("path")
            .limit(200);
          for (const file of nativeFiles ?? []) {
            files[normalizeSitePath(file.path)] = file.content;
          }
          return { files, nativeDraft: true };
        };
        const headersFor = (contentType: string, nativeDraft: boolean) => {
          const headers = previewHeaders(contentType);
          return nativeDraft ? isolateNativeDraftHeaders(headers) : headers;
        };

        if (pageParam) {
          const { files, nativeDraft } = await loadDraftFiles();
          // Canonical clean ?page=: ?page=tutors.html (or pages/tutors.html)
          // redirects to ?page=tutors, so a pasted or bookmarked .html
          // address lands on the clean name. Only when the clean target
          // resolves to a real file — otherwise the 404 below applies.
          const cleanPage = cleanPreviewPage(`/${pageParam}`);
          const pageKey = pageParam.replace(/^\//, "");
          if (cleanPage !== pageKey && pickFile(files, `/${cleanPage || "index.html"}`) !== null) {
            const redirect = new URL(url);
            if (cleanPage) redirect.searchParams.set("page", cleanPage);
            else redirect.searchParams.delete("page");
            return new Response(null, {
              status: 302,
              headers: { location: redirect.toString(), "cache-control": "no-store" },
            });
          }
          const content = pickFile(files, `/${pageParam}`);
          if (content === null) {
            const notFound = pickFile(files, "/404.html");
            if (notFound) {
              return new Response(
                withPreviewChrome(
                  injectNavShim(
                    rewritePreviewLinks(notFound, { ...linkOpts, currentPage: "/404.html" }),
                    `/api/preview/${projectId}`,
                  ),
                ),
                { status: 404, headers: headersFor("text/html; charset=utf-8", nativeDraft) },
              );
            }
            return new Response("Preview page not found", { status: 404 });
          }
          const resolvedPath =
            Object.keys(files).find((p) => files[p] === content) ?? `/${pageParam}`;
          const type = contentTypeFor(resolvedPath);
          if (!type.startsWith("text/html")) {
            // Assets are served raw; a stylesheet's own url(...) references
            // are rewritten to preview URLs the same way page links are.
            // (contentTypeFor returns "text/css; charset=utf-8", hence the
            // prefix check, not an equality check.)
            const body =
              type.startsWith("text/css")
                ? rewriteCssUrls(content, { ...linkOpts, currentPage: resolvedPath })
                : content;
            return new Response(body, { status: 200, headers: headersFor(type, nativeDraft) });
          }
          // Inline the page's stylesheet and scripts BEFORE rewriting
          // links: the preview home page is the merged document
          // assembleHtml already inlined, so it never fetches a
          // stylesheet — but a raw inner page relied on a <link> fetch,
          // and a shim-swapped inner page rendered unstyled in the live
          // workspace even though the <link> href was correct. Inlining
          // makes every preview page carry its styling with it, exactly
          // like the home page. References that cannot be inlined are
          // left for rewritePreviewLinks to point at the preview route.
          return new Response(
            withPreviewChrome(
              injectNavShim(
                rewritePreviewLinks(
                  inlinePreviewAssets(content, files, resolvedPath),
                  { ...linkOpts, currentPage: resolvedPath },
                ),
                `/api/preview/${projectId}`,
              ),
            ),
            { status: 200, headers: headersFor("text/html; charset=utf-8", nativeDraft) },
          );
        }

        let rawHtml = project.preview_html;
        let nativeDraft = false;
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
          const draft = await loadDraftFiles();
          if (draft.nativeDraft) {
            const home = pickFile(draft.files, "/index.html");
            if (home) {
              rawHtml = inlinePreviewAssets(home, draft.files, "/index.html");
              nativeDraft = true;
            }
          }
        }
        if (!rawHtml) {
          return new Response("Preview unavailable", { status: 404 });
        }

        // The error bridge is preview-only: it reports runtime errors back to
        // the workspace so the agent can fix them. Published sites never get it.
        // Links are rewritten first so inner navigation keeps the token and
        // names the target page (?page=...) instead of dropping both and
        // landing the iframe on a bare "Bad request". The nav shim is
        // injected after the rewrite, so preview clicks swap pages without
        // a full reload exactly like published sites.
        const rewritten = rewritePreviewLinks(rawHtml, { ...linkOpts, currentPage: "/index.html" });
        const html = withPreviewChrome(injectNavShim(rewritten, `/api/preview/${projectId}`));

        return new Response(html, {
          status: 200,
          headers: headersFor("text/html; charset=utf-8", nativeDraft),
        });
      },
    },
  },
});
