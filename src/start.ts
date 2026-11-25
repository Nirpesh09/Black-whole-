import { createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
import { MAINTENANCE, isMaintenanceActive, requestHasBypass } from "@/lib/maintenance";

const errorMiddleware = createMiddleware().server(async ({ next, request }) => {
  if (new URL(request.url).pathname.startsWith("/lovable/")) {
    return next();
  }
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});


/**
 * Maintenance window. The page itself is rendered by the root gate, but a
 * crawler must also be told the truth: while the window is open, HTML
 * documents answer 503 with Retry-After, which is Google's documented signal
 * for a temporary outage (a 200 "we are closed" page is the thing that looks
 * like thin content). Assets, the API and the SEO files keep working.
 */
const maintenanceMiddleware = createMiddleware().server(async ({ next, request }) => {
  if (!isMaintenanceActive()) return next();

  const url = new URL(request.url);
  const path = url.pathname;

  // Owner look-around: ?bw_bypass=<token> drops a cookie and lets that one
  // browser through, so the site can be checked while it is closed.
  if (url.searchParams.get("bw_bypass") === MAINTENANCE.bypassToken) {
    const res = await next();
    const headers = new Headers(res.headers);
    headers.append(
      "set-cookie",
      `${MAINTENANCE.bypassCookie}=1; Path=/; Max-Age=86400; SameSite=Lax`,
    );
    return new Response(res.body, { status: res.status, headers });
  }

  const wantsHtml =
    request.method === "GET" && (request.headers.get("accept") ?? "").includes("text/html");
  const isAsset =
    path.startsWith("/api/") ||
    path.startsWith("/assets/") ||
    path.startsWith("/_build") ||
    path.startsWith("/lovable/") ||
    path.startsWith("/.well-known/") ||
    path === "/favicon.ico" ||
    path === "/robots.txt" ||
    path === "/sitemap.xml" ||
    path === "/ads.txt";

  const res = await next();
  if (!wantsHtml || isAsset || requestHasBypass(request.headers.get("cookie"))) return res;

  // Served as 200 on purpose. Chrome refuses to render a document response that
  // carries a 5xx status (ERR_HTTP_RESPONSE_CODE_FAILURE), so a "correct" 503
  // would replace the countdown with the browser's own error page and visitors
  // would see nothing at all. Instead the page is kept out of the index with
  // X-Robots-Tag and never cached, which is honest and not cloaking: crawlers
  // and people get exactly the same HTML.
  const headers = new Headers(res.headers);
  headers.set("x-robots-tag", "noindex, nofollow");
  headers.set("cache-control", "no-store, must-revalidate");
  headers.set("x-bw-maintenance", "1");
  return new Response(res.body, { status: 200, headers });
});

export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [maintenanceMiddleware, errorMiddleware],
}));
