import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { normalizeIp, subnetKey, hashEmail } from "../ban-enforcement.server";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("IP normalization", () => {
  it("canonicalizes IPv4 and rejects junk", () => {
    expect(normalizeIp("203.0.113.7")).toBe("203.0.113.7");
    expect(normalizeIp(" 203.0.113.7 ")).toBe("203.0.113.7");
    expect(normalizeIp("010.0.0.1")).toBeNull();
    expect(normalizeIp("999.1.1.1")).toBeNull();
    expect(normalizeIp("not-an-ip")).toBeNull();
    expect(normalizeIp("unknown")).toBeNull();
    expect(normalizeIp(null)).toBeNull();
  });
  it("handles IPv6 forms", () => {
    expect(normalizeIp("[2001:DB8::1]")).toBe("2001:db8::1");
    expect(normalizeIp("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(normalizeIp("fe80::1%eth0")).toBe("fe80::1");
    expect(normalizeIp("2001:0db8:0000:0000:0000:0000:0000:0001")).toBe("2001:db8::1");
    expect(normalizeIp("::ffff:cb00:7107")).toBe("203.0.113.7");
  });
  it("subnet keys: /24 and /64", () => {
    expect(subnetKey("203.0.113.7")).toBe("203.0.113.0/24");
    expect(subnetKey("203.0.113.200")).toBe("203.0.113.0/24");
    expect(subnetKey("2001:db8:abcd:12::1")).toBe("2001:0db8:abcd:0012::/64");
    expect(subnetKey("junk")).toBeNull();
  });
  it("email hash is case/space insensitive", () => {
    expect(hashEmail(" Me@Example.com ")).toBe(hashEmail("me@example.com"));
  });
});

describe("enforcement is wired at every entry point", () => {
  it("sign-up and sign-in check bans", () => {
    const s = read("src/lib/security.functions.ts");
    expect(s.match(/checkBan\(/g)?.length).toBeGreaterThanOrEqual(3);
    expect(s).toContain("recordUserIp");
  });
  it("OTP verify checks bans", () => {
    expect(read("src/lib/email-verification.functions.ts")).toContain("checkBan(");
  });
  it("Google and GitHub bridge completion check bans", () => {
    expect(read("src/lib/google-login.functions.ts")).toContain("checkBan(");
    expect(read("src/lib/github-login.functions.ts")).toContain("checkBan(");
  });
  it("authenticated server-function middleware checks bans (hosted OAuth net)", () => {
    expect(read("src/integrations/supabase/auth-middleware.ts")).toContain("checkBan(");
  });
  it("AccountGate fails closed on ban error", () => {
    const s = read("src/components/agent/AccountGate.tsx");
    expect(s).toContain("restricted for this account or network");
    expect(s).toContain('status: "banned"');
  });
});

describe("ban actions are unified and never silently succeed", () => {
  it("admin banUser delegates to banAccountEverywhere with staff guard", () => {
    const s = read("src/lib/admin.functions.ts");
    expect(s).toContain("banAccountEverywhere");
    expect(s).toContain("Cannot ban a staff account");
    expect(s).toContain("You cannot ban your own account");
    expect(s).not.toContain('status: "banned",\n        reason: data.reason ?? "Banned by admin"');
  });
  it("watcher network unban never removes a separate account restriction", () => {
    const s = read("src/lib/watcher.functions.ts");
    expect(s).toContain("banIpEverywhere");
    expect(s).toContain("unbanIpEverywhere");
    const networkUnban = s.slice(
      s.indexOf("export const unbanVisitor"),
      s.indexOf("// ─── Admin: AI activity analysis"),
    );
    expect(networkUnban).not.toContain("unbanAccountEverywhere");
    expect(s).toContain("writeBanAudit");
  });
  it("banAccountEverywhere writes moderation, email ban, session kill, audit", () => {
    const s = read("src/lib/ban-enforcement.server.ts");
    expect(s).toContain('from("account_moderation")');
    expect(s).toContain('from("banned_emails")');
    expect(s).toContain('from("ip_bans")');
    expect(s).toContain("ban_duration");
    expect(s).toContain("writeBanAudit");
    expect(s).toContain("throw new Error(`Account ban failed");
    expect(s).toContain("throw new Error(`IP ban failed");
  });
  it("checkBan covers account, email, IP, subnet, legacy watcher rows", () => {
    const s = read("src/lib/ban-enforcement.server.ts");
    for (const t of ["account_moderation", "banned_emails", "watcher_bans", "ip_bans"]) {
      expect(s).toContain(`from("${t}")`);
    }
  });
  it("admin UI has IP Ban, Ban acct + IP, bans tab, audit tab", () => {
    const s = read("src/routes/_authenticated/admin/users.tsx");
    for (const t of ["IP Ban", "Ban acct + IP", "Manual IP ban", "Audit log", "adminListAllBans"]) {
      expect(s).toContain(t);
    }
    expect(read("src/components/admin/AdminConsole.tsx")).toContain("Ban + IP");
  });
  it("migration is additive, idempotent, service-role locked", () => {
    const s = read("supabase/migrations/20261224190000_ban_ip_ban_system.sql");
    expect(s).toContain("CREATE TABLE IF NOT EXISTS public.ip_bans");
    expect(s).toContain("CREATE TABLE IF NOT EXISTS public.banned_emails");
    expect(s).toContain("CREATE TABLE IF NOT EXISTS public.user_ip_history");
    expect(s).toContain("REVOKE ALL");
    expect(s).toContain("TO service_role");
    expect(s).not.toMatch(/^DROP TABLE|^TRUNCATE/im);
  });
});
