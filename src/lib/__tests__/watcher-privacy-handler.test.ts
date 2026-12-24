import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  inserts: [] as Array<{ table: string; row: Record<string, unknown> }>,
  mail: vi.fn(async (_subject: string, _body: string) => {}),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      inputValidator: () => builder,
      handler: (fn: (...args: never[]) => unknown) => fn,
    };
    return builder;
  },
}));
vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => new Request("https://blackwhole.online/"),
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: () => ({ ok: true }),
  rateLimited: vi.fn(),
  sweepRateLimitBuckets: vi.fn(),
}));
vi.mock("@/lib/rate-limit-shared.server", () => ({
  checkRateLimitShared: async () => ({ ok: true }),
}));
vi.mock("@/lib/agent-auth.server", () => ({
  userClientFromRequest: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "owner" } } }) },
  }),
}));
vi.mock("../admin.server", () => ({ assertAdmin: vi.fn() }));
vi.mock("../watcher.server", () => ({
  watcherDb: () => ({
    from: (table: string) => {
      const chain = {
        insert: (row: Record<string, unknown>) => {
          mock.inserts.push({ table, row });
          return chain;
        },
        update: () => chain,
        select: () => chain,
        eq: () => chain,
        gte: () => chain,
        limit: () => ({ data: [], error: null }),
        single: () => ({ data: { id: "error-id" }, error: null }),
        maybeSingle: () => ({ data: { id: "session", ip_hash: "hash", user_id: "owner" } }),
      };
      return chain;
    },
  }),
  hashIp: () => "hash",
  getClientIp: () => "127.0.0.1",
  maskIp: vi.fn(),
  parseUserAgent: vi.fn(),
  sendWatcherAlert: mock.mail,
  sendBanEmail: vi.fn(),
  escapeHtml: (text: string) => text,
}));

import { reportWatcherError, trackAction, trackPageView } from "../watcher.functions";
const secret = "SYNTHETIC-SECRET-NEVER-PERSIST";
const sessionId = "12345678-1234-1234-1234-123456789abc";
describe("Watcher server sinks", () => {
  beforeEach(() => {
    mock.inserts.length = 0;
    mock.mail.mockClear();
  });
  it("never persists or emails legacy unsanitized callback and stack data", async () => {
    await reportWatcherError({
      data: {
        errorType: "js_error",
        message: "Minified React error #418 " + secret,
        stack: "Error: " + secret,
        url: "https://blackwhole.online/auth#access_token=" + secret,
        sessionId,
      },
    });
    expect(mock.inserts).toHaveLength(2);
    expect(mock.inserts[0].row).toMatchObject({
      url: "/auth",
      stack: null,
      message: "React hydration mismatch (418)",
    });
    expect(mock.inserts[1].row).toMatchObject({ url: "/auth" });
    expect(mock.mail).toHaveBeenCalledTimes(1);
    expect(JSON.stringify([mock.inserts, mock.mail.mock.calls])).not.toContain(secret);
  });
  it("does not retain queries, referrer secrets or action metadata", async () => {
    await trackPageView({
      data: {
        sessionId,
        path: "/workspace/" + secret + "?code=" + secret,
        referrer: "https://www.google.com/?q=" + secret,
      },
    });
    await trackAction({
      data: {
        sessionId,
        action: secret,
        path: "/auth#" + secret,
        meta: JSON.stringify({ access_token: secret }),
      },
    });
    expect(mock.inserts[0].row).toMatchObject({ path: "/workspace", referrer: "www.google.com" });
    expect(mock.inserts[1].row).toMatchObject({ path: "/auth", meta: null, action: "other" });
    expect(JSON.stringify(mock.inserts)).not.toContain(secret);
  });
});
