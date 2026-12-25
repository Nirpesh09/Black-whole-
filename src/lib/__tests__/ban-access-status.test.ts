import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  req: new Request("https://blackwhole.online/"),
  ban: vi.fn(),
  claims: vi.fn(),
  tables: {} as Record<string, Array<Record<string, unknown>>>,
  errors: new Set<string>(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const x = { middleware: () => x, inputValidator: () => x, handler: (f: unknown) => f };
    return x;
  },
}));
vi.mock("@tanstack/react-start/server", () => ({ getRequest: () => m.req }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("../auth-guard.server", () => ({
  clientIp: (h: Headers) => h.get("cf-connecting-ip"),
  createPublicAuthClient: async () => ({ auth: { getClaims: m.claims } }),
}));
vi.mock("../admin.server", () => ({ assertAdmin: vi.fn() }));
vi.mock("../watcher.server", () => ({
  watcherDb: vi.fn(),
  hashIp: (ip: string) => "hash:" + ip,
  maskIp: vi.fn(),
  getClientIp: vi.fn(),
  parseUserAgent: vi.fn(),
  sendWatcherAlert: vi.fn(),
  sendBanEmail: vi.fn(),
  escapeHtml: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from(table: string) {
      let rows = [...(m.tables[table] ?? [])];
      const error = m.errors.has(table) ? { code: "42501" } : null;
      const chain = {
        select: () => chain,
        eq: (key: string, value: unknown) => {
          rows = rows.filter((row) => row[key] === value);
          return chain;
        },
        in: (key: string, values: unknown[]) => {
          rows = rows.filter((row) => values.includes(row[key]));
          return chain;
        },
        maybeSingle: async () => ({
          data: rows.length === 1 ? rows[0] : null,
          error: error ?? (rows.length > 1 ? { code: "PGRST116" } : null),
        }),
        then: (resolve: (v: { data: typeof rows; error: typeof error }) => unknown) =>
          resolve({ data: rows, error }),
      };
      return chain;
    },
  },
}));
import { checkBanStatus } from "../watcher.functions";
import { checkBan } from "../ban-enforcement.server";
beforeEach(() => {
  m.req = new Request("https://blackwhole.online/");
  m.tables = {};
  m.errors.clear();
  m.claims.mockReset();
  m.claims.mockResolvedValue({
    data: { claims: { sub: "owner", email: "person@example.test" } },
    error: null,
  });
});
describe("unified account and IP access checks", () => {
  it("denies network access before sign-in and hides private reason", async () => {
    m.req = new Request("https://blackwhole.online/", {
      headers: { "cf-connecting-ip": "203.0.113.7" },
    });
    m.tables.ip_bans = [
      {
        match_hash: "hash:203.0.113.0/24",
        scope: "subnet24",
        reason: "internal",
        expires_at: null,
      },
    ];
    expect(await checkBanStatus()).toEqual({
      banned: true,
      reason: null,
      expiresAt: null,
      userId: null,
    });
    expect(m.claims).not.toHaveBeenCalled();
    expect((await checkBan({ ip: "203.0.114.7" })).banned).toBe(false);
  });
  it("denies an account with an existing verified token until explicitly unbanned", async () => {
    m.req = new Request("https://blackwhole.online/", {
      headers: { authorization: "Bearer synthetic" },
    });
    m.tables.account_moderation = [{ user_id: "owner", status: "banned", reason: "internal" }];
    expect(await checkBanStatus()).toEqual({
      banned: true,
      reason: null,
      expiresAt: null,
      userId: "owner",
    });
    m.tables.account_moderation[0].status = "active";
    expect(await checkBanStatus()).toEqual({
      banned: false,
      reason: null,
      expiresAt: null,
      userId: "owner",
    });
  });
  it("does not treat an unverified token as a signed-in account", async () => {
    m.req = new Request("https://blackwhole.online/", {
      headers: { authorization: "Bearer fake" },
    });
    m.claims.mockResolvedValue({ data: null, error: { message: "invalid" } });
    await expect(checkBanStatus()).rejects.toThrow();
  });
  it("handles multiple legacy rows without ignoring a still-active ban", async () => {
    m.tables.watcher_bans = [
      { user_id: "owner", expires_at: "2000-01-01" },
      { user_id: "owner", expires_at: null },
    ];
    expect((await checkBan({ userId: "owner" })).banned).toBe(true);
  });
  it("distinguishes unavailable database from actual ban, fails closed", async () => {
    m.errors.add("account_moderation");
    m.req = new Request("https://blackwhole.online/", {
      headers: { authorization: "Bearer synthetic" },
    });
    expect(await checkBan({ userId: "owner" })).toMatchObject({ banned: true, unavailable: true });
    await expect(checkBanStatus()).rejects.toThrow("Could not verify access");
  });
  it("never bans anonymous unknown IP or spoofed forwarding header", async () => {
    m.tables.watcher_bans = [{ ip_hash: "hash:unknown", expires_at: null }];
    m.req = new Request("https://blackwhole.online/", {
      headers: { "x-forwarded-for": "203.0.113.7" },
    });
    expect(await checkBanStatus()).toEqual({
      banned: false,
      reason: null,
      expiresAt: null,
      userId: null,
    });
  });
});
