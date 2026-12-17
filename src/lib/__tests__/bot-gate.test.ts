import { describe, expect, it } from "vitest";
import {
  BOT_CHALLENGE_THRESHOLD,
  safeReturnPath,
  scoreBotRisk,
  type BotRequestSignals,
  type BotTelemetry,
} from "../bot-gate-shared";
import { mintClearance, verifyClearanceToken } from "../bot-gate.server";

const humanSignals: BotRequestSignals = {
  userAgent:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
  acceptLanguage: "en-IN,en;q=0.9,hi;q=0.8",
  ipAttempts15m: 0,
};

const humanTelemetry: BotTelemetry = {
  msSinceLoad: 6500,
  pointerMoves: 42,
  pointerDowns: 3,
  keyDowns: 28,
  touches: 0,
  scrolls: 2,
  webdriver: false,
  languageCount: 3,
  honeypotFilled: false,
};

describe("scoreBotRisk", () => {
  it("lets a normal human through silently", () => {
    const v = scoreBotRisk(humanSignals, humanTelemetry);
    expect(v.challenge).toBe(false);
    expect(v.score).toBeLessThan(BOT_CHALLENGE_THRESHOLD);
  });

  it("lets a fast mobile user with touch through", () => {
    const v = scoreBotRisk(humanSignals, {
      ...humanTelemetry,
      msSinceLoad: 1600,
      pointerMoves: 0,
      pointerDowns: 2,
      keyDowns: 12,
      touches: 4,
      scrolls: 1,
    });
    expect(v.challenge).toBe(false);
  });

  it("lets a fast autofill user through (instant click, no typing)", () => {
    const v = scoreBotRisk(humanSignals, {
      ...humanTelemetry,
      msSinceLoad: 650,
      pointerMoves: 0,
      pointerDowns: 1,
      keyDowns: 0,
      touches: 0,
      scrolls: 0,
    });
    expect(v.challenge).toBe(false);
  });

  it("does not challenge on missing telemetry alone", () => {
    const v = scoreBotRisk(humanSignals, null);
    expect(v.challenge).toBe(false);
    expect(v.reasons).toContain("no-telemetry");
  });

  it("challenges an instant scripted click with zero interaction", () => {
    const v = scoreBotRisk(humanSignals, {
      ...humanTelemetry,
      msSinceLoad: 120,
      pointerMoves: 0,
      pointerDowns: 0,
      keyDowns: 0,
      touches: 0,
      scrolls: 0,
    });
    expect(v.challenge).toBe(true);
  });

  it("challenges headless/automation user agents even with faked telemetry", () => {
    const v = scoreBotRisk(
      { ...humanSignals, userAgent: "Mozilla/5.0 HeadlessChrome/131.0" },
      humanTelemetry,
    );
    expect(v.challenge).toBe(true);
    expect(v.reasons).toContain("automation-user-agent");
  });

  it("challenges webdriver and honeypot fills outright", () => {
    expect(scoreBotRisk(humanSignals, { ...humanTelemetry, webdriver: true }).challenge).toBe(true);
    expect(
      scoreBotRisk(humanSignals, { ...humanTelemetry, honeypotFilled: true }).challenge,
    ).toBe(true);
  });

  it("challenges scripted posts: no telemetry + velocity", () => {
    const v = scoreBotRisk({ ...humanSignals, ipAttempts15m: 12 }, null);
    expect(v.challenge).toBe(true);
  });

  it("challenges curl-style clients with no telemetry", () => {
    const v = scoreBotRisk(
      { userAgent: "curl/8.5.0", acceptLanguage: null, ipAttempts15m: 0 },
      null,
    );
    expect(v.challenge).toBe(true);
  });
});

describe("clearance tokens", () => {
  const secret = "test-secret";
  const ip = "203.0.113.7";
  const ua = humanSignals.userAgent;

  it("round-trips a low-risk clearance", () => {
    const token = mintClearance("low-risk", ip, ua, secret);
    expect(verifyClearanceToken(token, ip, ua, secret)).toBe("low-risk");
  });

  it("round-trips a challenge-verified clearance", () => {
    const token = mintClearance("challenge-verified", ip, ua, secret);
    expect(verifyClearanceToken(token, ip, ua, secret)).toBe("challenge-verified");
  });

  it("rejects tampered payloads and signatures", () => {
    const token = mintClearance("low-risk", ip, ua, secret);
    const [b64, sig] = token.split(".");
    expect(verifyClearanceToken(`${b64}x.${sig}`, ip, ua, secret)).toBeNull();
    expect(verifyClearanceToken(`${b64}.${"0".repeat(sig.length)}`, ip, ua, secret)).toBeNull();
    expect(verifyClearanceToken(token, ip, ua, "wrong-secret")).toBeNull();
  });

  it("rejects expired clearances", () => {
    const token = mintClearance("low-risk", ip, ua, secret, Date.now() - 16 * 60_000);
    expect(verifyClearanceToken(token, ip, ua, secret)).toBeNull();
  });

  it("binds clearance to IP + user agent", () => {
    const token = mintClearance("low-risk", ip, ua, secret);
    expect(verifyClearanceToken(token, "198.51.100.9", ua, secret)).toBeNull();
    expect(verifyClearanceToken(token, ip, "OtherBrowser/1.0", secret)).toBeNull();
  });

  it("fails closed without a secret or token", () => {
    const token = mintClearance("low-risk", ip, ua, secret);
    expect(verifyClearanceToken(token, ip, ua, null)).toBeNull();
    expect(verifyClearanceToken(null, ip, ua, secret)).toBeNull();
    expect(verifyClearanceToken("garbage", ip, ua, secret)).toBeNull();
  });
});

describe("safeReturnPath", () => {
  it("allows internal paths", () => {
    expect(safeReturnPath("/auth")).toBe("/auth");
    expect(safeReturnPath("/dashboard?x=1")).toBe("/dashboard?x=1");
  });

  it("rejects open-redirect attempts", () => {
    expect(safeReturnPath("https://evil.example")).toBe("/auth");
    expect(safeReturnPath("//evil.example")).toBe("/auth");
    expect(safeReturnPath("/\\evil.example")).toBe("/auth");
    expect(safeReturnPath("/auth\nhttps://evil.example")).toBe("/auth");
    expect(safeReturnPath(null)).toBe("/auth");
    expect(safeReturnPath(undefined)).toBe("/auth");
  });

  it("never loops back to /verify", () => {
    expect(safeReturnPath("/verify?return=/auth")).toBe("/auth");
  });
});
