import { maintenanceRemainingMs } from "./maintenance";

/** Attached by the root HTML route, including when the request comes from a crawler. */
export function maintenanceDocumentHeaders(now = Date.now()): Record<string, string> {
  const remaining = maintenanceRemainingMs(now);
  if (remaining <= 0) return {};
  return { "Retry-After": String(Math.ceil(remaining / 1000)), "Cache-Control": "no-store" };
}

/** Set the final status after SSR, preserving the original stream and its headers. */
export function maintenanceDocumentStatus(response: Response): Response {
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
