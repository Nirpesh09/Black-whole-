import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  tables: {} as Record<string, Array<Record<string, unknown>>>,
  user: { id: "customer", email: "qa@fixture.invalid" },
  send: vi.fn(),
  provider: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      inputValidator: () => builder,
      handler: (f: unknown) => f,
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("../admin.server", () => ({ assertAdmin: vi.fn() }));
vi.mock("../watcher.server", () => ({ hashIp: (v: string) => "hash:" + v, maskIp: vi.fn() }));
vi.mock("../ban-email.server", () => ({ sendBanNoticeEmail: m.send }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    auth: {
      admin: {
        getUserById: async (id: string) => ({
          data: { user: id === m.user.id ? m.user : null },
          error: null,
        }),
        updateUserById: m.provider,
      },
    },
    from(table: string) {
      const rows = () => m.tables[table] ?? (m.tables[table] = []);
      const filters: ((r: Record<string, unknown>) => boolean)[] = [];
      let operation = "select";
      let values: Record<string, unknown> = {};
      let applied = false;
      let data: Record<string, unknown>[] = [];
      const finish = () => {
        if (applied) return data;
        applied = true;
        const selected = rows().filter((r) => filters.every((f) => f(r)));
        if (operation === "delete") m.tables[table] = rows().filter((r) => !selected.includes(r));
        if (operation === "update") selected.forEach((r) => Object.assign(r, values));
        if (operation === "upsert") {
          const existing = rows().find((r) => r.user_id === values.user_id);
          if (existing) Object.assign(existing, values);
          else rows().push(values);
        }
        if (operation === "insert") rows().push(values);
        data = selected;
        return data;
      };
      const chain = {
        select: () => chain,
        order: () => chain,
        eq: (k: string, v: unknown) => {
          filters.push((r) => r[k] === v);
          return chain;
        },
        in: (k: string, vs: unknown[]) => {
          filters.push((r) => vs.includes(r[k]));
          return chain;
        },
        delete: () => {
          operation = "delete";
          return chain;
        },
        update: (v: Record<string, unknown>) => {
          operation = "update";
          values = v;
          return chain;
        },
        upsert: (v: Record<string, unknown>) => {
          operation = "upsert";
          values = v;
          return chain;
        },
        insert: (v: Record<string, unknown>) => {
          operation = "insert";
          values = v;
          return chain;
        },
        maybeSingle: async () => ({ data: finish()[0] ?? null, error: null }),
        then: (resolve: (v: { data: Record<string, unknown>[]; error: null }) => unknown) =>
          resolve({ data: finish(), error: null }),
      };
      return chain;
    },
  },
}));
import {
  checkBan,
  unbanAccountEverywhere,
  unbanIpEverywhere,
  visitorBanFlags,
} from "../ban-enforcement.server";

const ip = "203.0.113.7";
const account = {
  user_id: "customer",
  status: "banned",
  reason: "synthetic",
  suspended_until: null,
};
const ipRecord = {
  match_hash: "hash:" + ip,
  user_id: "customer",
  scope: "ip",
  expires_at: null,
  reason: "synthetic",
};
beforeEach(() => {
  m.tables = {
    account_moderation: [{ ...account }],
    ip_bans: [{ ...ipRecord }],
    watcher_bans: [],
    banned_emails: [],
  };
  m.send.mockReset();
  m.send.mockResolvedValue({ sent: true });
  m.provider.mockReset();
  m.provider.mockResolvedValue({ error: null });
});
describe("ban notice transitions with fake mail sender", () => {
  it("account first: retained IP restriction and only a scoped account-lift notice", async () => {
    await unbanAccountEverywhere({
      adminId: "staff",
      userId: "customer",
      email: "wrong@fixture.invalid",
    });
    expect(m.send).toHaveBeenCalledWith(m.user.email, { kind: "account_restriction_lifted" });
    expect((await checkBan({ userId: "customer", ip })).kind).toBe("ip");
    await unbanIpEverywhere({ adminId: "staff", ip });
    expect(m.send).toHaveBeenLastCalledWith(m.user.email, { kind: "ip_restriction_lifted" });
    expect((await checkBan({ userId: "customer", ip })).banned).toBe(false);
  });
  it("IP first: retained account restriction, then scope-only account notice", async () => {
    await unbanIpEverywhere({ adminId: "staff", ip });
    expect(m.send).toHaveBeenCalledWith(m.user.email, { kind: "ip_restriction_lifted" });
    expect((await checkBan({ userId: "customer", ip })).kind).toBe("account");
    await unbanAccountEverywhere({ adminId: "staff", userId: "customer" });
    expect(m.send).toHaveBeenLastCalledWith(m.user.email, { kind: "account_restriction_lifted" });
  });
  it("never sends for an already clear or expired restriction", async () => {
    m.tables.account_moderation[0].status = "active";
    m.tables.ip_bans[0].expires_at = "2000-01-01T00:00:00Z";
    await unbanAccountEverywhere({ adminId: "staff", userId: "customer" });
    await unbanIpEverywhere({ adminId: "staff", ip });
    expect(m.send).not.toHaveBeenCalled();
  });
  it("cannot redirect an IP-lift notice to a mismatched account", async () => {
    await expect(unbanIpEverywhere({ adminId: "staff", ip, userId: "other" })).rejects.toThrow(
      "different account",
    );
    expect(m.send).not.toHaveBeenCalled();
    expect(m.tables.ip_bans).toHaveLength(1);
  });
  it("no notice when provider account unban fails", async () => {
    m.provider.mockResolvedValue({ error: { message: "unavailable" } });
    await expect(unbanAccountEverywhere({ adminId: "staff", userId: "customer" })).rejects.toThrow(
      "provider unban",
    );
    expect(m.send).not.toHaveBeenCalled();
    expect((await checkBan({ userId: "customer" })).banned).toBe(true);
  });
  it("reports mail failure without reversing successful scoped removal", async () => {
    m.send.mockResolvedValue({ sent: false, error: "synthetic failure" });
    expect(await unbanIpEverywhere({ adminId: "staff", ip })).toEqual({
      email: { sent: false, error: "synthetic failure" },
    });
    expect((await checkBan({ ip })).banned).toBe(false);
    expect((await checkBan({ userId: "customer" })).banned).toBe(true);
  });
});

describe("authoritative admin visitor display", () => {
  it("distinguishes account and network flags even without legacy overlay", async () => {
    const both = { user_id: "customer", ip_raw: ip };
    const onlyAccount = { user_id: "customer", ip_raw: "203.0.114.7" };
    const onlyNetwork = { user_id: "other", ip_raw: ip };
    const clear = { user_id: "other", ip_raw: "203.0.114.7" };
    const flags = await visitorBanFlags([both, onlyAccount, onlyNetwork, clear]);
    expect(flags(both)).toEqual({ banned: true, accountBanned: true, networkBanned: true });
    expect(flags(onlyAccount)).toEqual({ banned: true, accountBanned: true, networkBanned: false });
    expect(flags(onlyNetwork)).toEqual({ banned: true, accountBanned: false, networkBanned: true });
    expect(flags(clear)).toEqual({ banned: false, accountBanned: false, networkBanned: false });
  });
});

import { adminResendBanEmail } from "../admin-ban.functions";
const resend = adminResendBanEmail as unknown as (opts: {
  data: { userId: string; kind: "account" | "ip" | "account_ip" };
  context: { supabase: object; userId: string };
}) => Promise<unknown>;
const requestResend = (kind: "account" | "ip" | "account_ip") =>
  resend({ data: { userId: "customer", kind }, context: { supabase: {}, userId: "staff" } });

describe("admin rescans active restriction before resending a notice", () => {
  it("will not notify a cleared account that still has an IP restriction", async () => {
    m.tables.account_moderation[0].status = "active";
    await expect(requestResend("account")).rejects.toThrow("No matching active restriction");
    expect(m.send).not.toHaveBeenCalled();
    await requestResend("ip");
    expect(m.send).toHaveBeenCalledWith(m.user.email, {
      kind: "ip",
      reason: "synthetic",
      expiresAt: null,
    });
  });
  it("will not resend an expired network restriction", async () => {
    m.tables.ip_bans[0].expires_at = "2000-01-01T00:00:00Z";
    await expect(requestResend("ip")).rejects.toThrow("No matching active restriction");
    expect(m.send).not.toHaveBeenCalled();
  });
  it("requires separate notices when combined restrictions differ", async () => {
    m.tables.ip_bans[0].reason = "different synthetic reason";
    await expect(requestResend("account_ip")).rejects.toThrow("different details");
    expect(m.send).not.toHaveBeenCalled();
  });
});
