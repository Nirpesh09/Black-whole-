import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  composeBanEmail,
  safeBanReason,
  sendBanNoticeEmail,
  SUPPORT_EMAIL,
} from "../ban-email.server";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("ban email composition", () => {
  it("account ban: accurate access restriction, reason, support appeal", () => {
    const e = composeBanEmail({
      kind: "account",
      reason: "Spam bots",
      accountEmail: "u@realmail.com",
    });
    expect(e.subject).toContain("banned");
    expect(e.text).toContain("account has been restricted");
    expect(e.text).not.toContain("destroyed");
    expect(e.text).toContain("Spam bots");
    expect(e.text).toContain(SUPPORT_EMAIL);
    expect(e.text).toContain("mistake");
    expect(e.text).toContain("lift the applicable restriction");
    expect(e.html).toContain("Spam bots");
    expect(e.html).toContain(`mailto:${SUPPORT_EMAIL}`);
  });
  it("IP ban explains new accounts from IP blocked; combined covers both", () => {
    const ip = composeBanEmail({ kind: "ip", reason: "Abuse" });
    expect(ip.text).toContain("IP address");
    expect(ip.text).toContain("creating a new account");
    expect(ip.text).not.toContain("cannot sign in or use its workspace");
    const both = composeBanEmail({
      kind: "account_ip",
      reason: "Abuse",
      expiresAt: "2027-01-01T00:00:00Z",
    });
    expect(both.text).toContain("account has been restricted");
    expect(both.text).toContain("IP address");
    expect(both.text).toContain("2027");
  });
  it("restriction-lift notices never promise that a separate restriction was lifted", () => {
    const account = composeBanEmail({ kind: "account_restriction_lifted" });
    const ip = composeBanEmail({ kind: "ip_restriction_lifted" });
    expect(account.subject).toContain("Account restriction lifted");
    expect(ip.subject).toContain("Network restriction lifted");
    for (const notice of [account, ip]) {
      expect(notice.text).toContain("Separate account or network restrictions may still apply");
      expect(notice.text).not.toContain("You can sign in again");
    }
  });
  it("reason sanitized: links/markup stripped, html escaped", () => {
    expect(safeBanReason("go https://evil.com <b>x</b>")).not.toContain("evil.com");
    const e = composeBanEmail({ kind: "account", reason: "<script>alert(1)</script>" });
    expect(e.html).not.toContain("<script>");
  });
  it("send failure is reported, never throws (no recipient / dead domain)", async () => {
    expect((await sendBanNoticeEmail(null, { kind: "account" })).sent).toBe(false);
    const r = await sendBanNoticeEmail("x@example.com", { kind: "account" });
    expect(r.sent).toBe(false);
    expect(r.error).toBeTruthy();
  });
});

describe("ban email wired everywhere, failures surfaced", () => {
  it("enforcement sends + audits email on ban/unban", () => {
    const s = read("src/lib/ban-enforcement.server.ts");
    expect(s).toContain("sendBanNoticeEmail");
    expect(s).toContain("ban_email_sent");
    expect(s).toContain("ban_email_failed");
    expect(s).toContain('kind: opts.alsoIpBan && ipsBanned.length ? "account_ip" : "account"');
    expect(s).toContain('kind: "account_restriction_lifted"');
    expect(s).toContain('kind: "ip_restriction_lifted"');
  });
  it("admin functions return email status; resend is admin-only", () => {
    const s = read("src/lib/admin-ban.functions.ts");
    expect(s).toContain("email: r.email");
    expect(s).toContain("adminResendBanEmail");
    expect(s).toContain("assertAdmin");
  });
  it("watcher ban sends one combined email, no double-send", () => {
    const s = read("src/lib/watcher.functions.ts");
    expect(s).toContain("sendBanNoticeEmail");
    expect(s.match(/notifyEmail: false/g)?.length).toBeGreaterThanOrEqual(2);
  });
  it("website ban screens: clear restriction and support appeal", () => {
    for (const f of [
      "src/components/watcher/BannedScreen.tsx",
      "src/components/agent/AccountGate.tsx",
    ]) {
      const s = read(f);
      expect(s).not.toContain("banned and destroyed");
      expect(s).toContain("support@blackwhole.online");
      expect(s).toContain("mistake");
      expect(s).toContain("review");
    }
  });
  it("admin UI warns when email not sent", () => {
    expect(read("src/routes/_authenticated/admin/users.tsx")).toContain("email NOT sent");
    expect(read("src/components/admin/AdminConsole.tsx")).toContain("Ban email NOT sent");
  });
});
