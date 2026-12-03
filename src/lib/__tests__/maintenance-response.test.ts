import { describe, expect, it } from "vitest";
import { maintenanceDocumentHeaders, maintenanceDocumentStatus } from "../maintenance-response";

describe("scheduled maintenance documents", () => {
  const start = Date.parse("2026-12-08T18:30:00Z"); // Wednesday at midnight in India
  const end = start + 6 * 3_600_000;

  it("advertises the actual retry time only while the window is open", () => {
    expect(maintenanceDocumentHeaders(start - 1)).toEqual({});
    expect(maintenanceDocumentHeaders(start)).toEqual({
      "Retry-After": "21600",
      "Cache-Control": "no-store",
    });
    expect(maintenanceDocumentHeaders(end - 1)["Retry-After"]).toBe("1");
    expect(maintenanceDocumentHeaders(end)).toEqual({});
  });

  it("serves the original countdown stream and headers with a temporary failure status", async () => {
    const response = new Response("<main>Scheduled maintenance</main>", {
      headers: {
        ...maintenanceDocumentHeaders(start),
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "default-src 'self'",
      },
    });
    const marked = maintenanceDocumentStatus(response);
    expect(marked.status).toBe(503);
    expect(marked.body).toBe(response.body);
    expect(marked.headers.get("Retry-After")).toBe("21600");
    expect(marked.headers.get("Content-Security-Policy")).toBe("default-src 'self'");
    expect(await marked.text()).toBe("<main>Scheduled maintenance</main>");
  });

  it("passes normal pages, assets and existing errors through unchanged", () => {
    const cases = [
      new Response("content", { headers: { "Content-Type": "text/html" } }),
      new Response("{}", { headers: { "Content-Type": "application/json", "Retry-After": "2" } }),
      new Response("missing", {
        status: 404,
        headers: { "Content-Type": "text/html", "Retry-After": "2" },
      }),
    ];
    for (const response of cases) expect(maintenanceDocumentStatus(response)).toBe(response);
  });
});
