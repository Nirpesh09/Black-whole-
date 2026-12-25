import { describe, expect, it, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  mail: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (spec: unknown) => ({ options: spec }),
}));
vi.mock("@/lib/site-alert.server", () => ({ sendUserErrorEmail: mocks.mail }));
vi.mock("@/lib/rate-limit-shared.server", () => ({
  checkRateLimitShared: async () => ({ ok: true, shared: true }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => mocks } }));
import { Route } from "@/routes/api/report-error";
const handler = (
  Route.options as unknown as {
    server: { handlers: { POST: (args: { request: Request }) => Promise<Response> } };
  }
).server.handlers.POST;
const report = () =>
  handler({
    request: new Request("https://blackwhole.online/api/report-error", {
      method: "POST",
      body: JSON.stringify({
        message: "TypeError: PRIVATE_TEXT",
        pageUrl: "https://blackwhole.online/workspace/private?code=PRIVATE_TEXT",
      }),
    }),
  });

describe("Untrusted browser reports", () => {
  beforeEach(() => vi.resetAllMocks());
  it("sends a single redacted alert when two requests claim the same report", async () => {
    mocks.insert
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: { code: "23505" } });
    mocks.mail.mockResolvedValue(true);
    mocks.update.mockReturnValue({ eq: vi.fn().mockReturnThis(), is: vi.fn() });
    const responses = await Promise.all([report(), report()]);
    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    expect(mocks.insert.mock.calls[0][0].fingerprint).toEqual(
      mocks.insert.mock.calls[1][0].fingerprint,
    );
    expect(JSON.stringify(mocks.insert.mock.calls)).not.toContain("PRIVATE_TEXT");
    expect(mocks.mail).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(mocks.mail.mock.calls)).not.toContain("PRIVATE_TEXT");
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(Object.keys(mocks.update.mock.calls[0][0])).toEqual(["last_emailed"]);
  });
  it("never emails or changes a previously saved event on a duplicate", async () => {
    mocks.insert.mockResolvedValue({ error: { code: "23505" } });
    expect((await report()).status).toBe(200);
    expect(mocks.mail).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
