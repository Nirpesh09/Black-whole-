// ---------------------------------------------------------------------------
// GET /api/site-view — first-party pageview counter for published sites.
//
// Published sites (/p/<slug>) carry a tiny beacon (injected at serve time in
// getPublishedSite) that loads this URL as an image once per page load:
//   /api/site-view?p=<projectId>&path=<path>&ref=<referrer>
//
// One call records one row in user_behavior_events:
//   event_type  = "site_pageview"
//   user_id     = the project owner's id (the table requires a user; the
//                 owner is who the stats belong to)
//   project_id  = the published project
//   event_target = the page path
//   metadata    = { path, referrer }
//
// The response is ALWAYS a 1x1 transparent GIF — even for unknown projects,
// unpublished sites and bots — so the beacon never breaks a visitor's page
// and never leaks whether a project id exists. Bots are filtered cheaply by
// user-agent substring and are not recorded.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod } from "@/lib/api";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// 1x1 transparent GIF.
const PIXEL = Buffer.from(
  "R0lGODlhAQABAPAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==",
  "base64",
);

function pixel(): Response {
  return new Response(PIXEL, {
    status: 200,
    headers: {
      "content-type": "image/gif",
      "cache-control": "no-store, private",
      "content-length": String(PIXEL.byteLength),
    },
  });
}

const BOT_MARKERS = ["bot", "crawler", "spider", "crawl", "preview", "headless"];

function isBot(userAgent: string | null): boolean {
  if (!userAgent) return false;
  const ua = userAgent.toLowerCase();
  return BOT_MARKERS.some((m) => ua.includes(m));
}

/** Keep only a plain path: leading slash, no scheme/host, bounded length. */
function cleanPath(raw: string | null): string {
  if (!raw) return "/";
  let p = raw.trim();
  if (!p.startsWith("/")) p = `/${p}`;
  // Drop any query string / fragment the caller left on — the beacon sends a
  // bare path, and query strings can carry visitor data we do not want.
  p = p.split(/[?#]/)[0] || "/";
  return p.slice(0, 200);
}

export const Route = createFileRoute("/api/site-view")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const methodError = assertMethod(request, "GET");
        if (methodError) return methodError;

        // Generous but bounded: a busy published site is many IPs, and the
        // bucket is per-IP — this only stops a single client flooding us.
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, {
          limit: 600,
          windowMs: 60_000,
          scope: "site-view",
        });
        if (!verdict.ok) return pixel();

        if (isBot(request.headers.get("user-agent"))) return pixel();

        const url = new URL(request.url);
        const projectId = url.searchParams.get("p") ?? "";
        if (!/^[0-9a-f-]{36}$/i.test(projectId)) return pixel();

        // One visitor can add at most a handful of views per project in a
        // window, so a single client cannot inflate another owner's traffic.
        const perProject = await checkRateLimitShared(request, {
          limit: 10,
          windowMs: 10 * 60_000,
          scope: `site-view:${projectId.toLowerCase()}`,
        });
        if (!perProject.ok) return pixel();

        const path = cleanPath(url.searchParams.get("path"));
        const referrer =
          (url.searchParams.get("ref") || request.headers.get("referer") || "").slice(0, 300) ||
          null;

        // Only count views of projects that exist AND are published.
        const { data: project } = await supabaseAdmin
          .from("projects")
          .select("id, user_id, published")
          .eq("id", projectId)
          .maybeSingle();
        if (!project || !project.published) return pixel();

        // Best-effort: a failed insert must never surface to the visitor.
        try {
          await supabaseAdmin.from("user_behavior_events").insert({
            user_id: project.user_id,
            event_type: "site_pageview",
            event_target: path,
            project_id: project.id,
            metadata: { path, referrer } as never,
          });
        } catch {
          /* swallow — the pixel matters more than one row */
        }

        return pixel();
      },
    },
  },
});
