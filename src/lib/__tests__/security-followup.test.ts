import { describe, it, expect, vi, beforeEach } from "vitest";
import { newLinkCode, validLinkCode, claimTelegramLink } from "../telegram-links.server";
import { repoName, repoFile } from "../github.server";
import { publicationAccess, verifySitePassword } from "../site-platform.server";

const rate = vi.hoisted(() => vi.fn());
vi.mock("../rate-limit-shared.server", () => ({ checkRateLimitShared: rate }));

describe("Telegram invitations", () => {
  beforeEach(() => {
    rate.mockReset().mockResolvedValue({ ok: true, shared: true });
  });
  it("expires after ten minutes and rejects the old short codes", () => {
    const t = Date.UTC(2026, 11, 24);
    const code = newLinkCode(t);
    expect(validLinkCode(code, t)).toBe(true);
    expect(validLinkCode(code, t - 1)).toBe(false);
    expect(validLinkCode(code, t + 600000)).toBe(false);
    expect(validLinkCode("ABC123", t)).toBe(false);
    expect(newLinkCode(t)).not.toBe(code);
  });
  it("claims the exact unused code once and refuses groups and unavailable counters", async () => {
    const code = newLinkCode();
    let stored = code;
    let replacement = "";
    const query = {
      from: () => query,
      update: (value: { code: string }) => {
        replacement = value.code;
        return query;
      },
      eq: (k: string, v: string) => {
        expect([k, v]).toEqual(["code", code]);
        return query;
      },
      is: (k: string, v: null) => {
        expect([k, v]).toEqual(["telegram_chat_id", null]);
        return query;
      },
      select: () => query,
      maybeSingle: async () => {
        if (stored !== code) return { data: null };
        stored = replacement;
        return { data: { user_id: "example" } };
      },
    };
    const claim = (id: number) =>
      claimTelegramLink(
        query,
        new Request("https://blackwhole.online"),
        code,
        id,
        "example",
        "Example",
      );
    expect(await claim(-1)).toBe(false);
    rate.mockResolvedValueOnce({ ok: true, shared: false });
    expect(await claim(1)).toBe(false);
    expect(await claim(1)).toBe(true);
    expect(await claim(2)).toBe(false);
  });
});

describe("Repository destinations", () => {
  it("validates project repository names and encodes paths by segment", () => {
    expect(repoName("Nirpesh09/Black-whole-")).toBe("Nirpesh09/Black-whole-");
    for (const p of ["me/..", "../repo", "me/repo?x", "me/repo/sub", "team/repo#ref"])
      expect(() => repoName(p)).toThrow();
    expect(repoFile("src/nav #1.tsx")).toBe("src/nav%20%231.tsx");
    for (const f of ["../x", "a/../b", "/nested", "a//b"]) expect(() => repoFile(f)).toThrow();
  });
});
describe("Publication settings", () => {
  it("keeps the most restrictive setting and refuses incomplete unlocks", async () => {
    expect(publicationAccess({ ACCESS: "public", VISIBILITY: "private" })).toBe("password");
    expect(publicationAccess({ ACCESS: "public", SITE_ACCESS: "Password" })).toBe("password");
    expect(publicationAccess({ VISIBILITY: "unlisted" })).toBe("unlisted");
    expect(await verifySitePassword("example", null)).toBe(false);
  });
});
