import { isMaintenanceExemptPath, maintenanceRemainingMs } from "./maintenance";

export { isMaintenanceExemptPath };

/**
 * Attached by the root HTML route, including when the request comes from a
 * crawler. Pass the request pathname when the caller knows it: public
 * content routes are exempt from the maintenance 503 and get no
 * Retry-After (see isMaintenanceExemptPath in ./maintenance).
 */
export function maintenanceDocumentHeaders(
  now = Date.now(),
  pathname?: string,
): Record<string, string> {
  if (pathname !== undefined && isMaintenanceExemptPath(pathname)) return {};
  const remaining = maintenanceRemainingMs(now);
  if (remaining <= 0) return {};
  return { "Retry-After": String(Math.ceil(remaining / 1000)), "Cache-Control": "no-store" };
}

/**
 * Set the final status after SSR, preserving the original stream and its
 * headers. Pass the request URL/pathname when the caller knows it
 * (src/server.ts has request.url): an exempt public content route keeps
 * its 200 and loses any Retry-After the root route attached without
 * knowing the path, while app/auth/api/tenant paths keep 503+Retry-After.
 * Without a pathname the behaviour is exactly as before.
 */
export function maintenanceDocumentStatus(response: Response, pathnameOrUrl?: string): Response {
  if (pathnameOrUrl !== undefined && isMaintenanceExemptPath(pathnameOrUrl)) {
    if (!response.headers.has("Retry-After")) return response;
    const headers = new Headers(response.headers);
    headers.delete("Retry-After");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  if (
    response.status !== 200 ||
    !response.headers.has("Retry-After") ||
    response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "text/html"
  ) {
    return response;
  }
  return new Response(response.body, {
    status: 503,
    statusText: "Service Unavailable",
    headers: response.headers,
  });
}
