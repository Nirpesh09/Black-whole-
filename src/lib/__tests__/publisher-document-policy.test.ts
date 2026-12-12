import { describe, expect, it } from "vitest";
import { markPrivateDocument } from "../publisher-document-policy";

const html = (status = 200) =>
  new Response("<main>Sign in</main>", { status, headers: { "content-type": "text/html" } });

describe("publisher document indexing", () => {
  it("marks signed-out app shells without changing status or body", async () => {
    for (const path of ["/auth", "/dashboard", "/agent/chat", "/workspace/fixture"]) {
      const response = markPrivateDocument("https://blackwhole.online" + path, html());
      expect(response.status).toBe(200);
      expect(response.headers.get("x-robots-tag")).toBe("noindex, follow");
      expect(await response.text()).toBe("<main>Sign in</main>");
    }
  });

  it("leaves public docs, examples, pricing, APIs and maintenance untouched", () => {
    for (const path of ["/", "/pricing", "/examples", "/agent-guide", "/docs/superagent"]) {
      const response = html();
      expect(markPrivateDocument("https://blackwhole.online" + path, response)).toBe(response);
    }
    const paused = html(503);
    expect(markPrivateDocument("https://blackwhole.online/auth", paused)).toBe(paused);
    const json = Response.json({ ok: true });
    expect(markPrivateDocument("https://blackwhole.online/agent/api/health", json)).toBe(json);
  });
});
