import { beforeEach, describe, expect, it, vi } from "vitest";

// Auth acceptance matrix for decideAuthGate:
//   verified cookie | clearance | Turnstile token | low-risk assessment
//   pass; flagged traffic with none of those -> needsVerify (fail closed).

const state = {
  cookie: "",
  verified: false,
  turnstileOk: false,
};

vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => ({
    url: "https://blackwhole.online/auth",
    headers: new Headers({
      cookie: state.cookie,
      "user-agent": "Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile",
      "accept-language": "en-IN,en;q=0.9",
      "cf-connecting-ip": "203.0.113.7",
    }),
  }),
  setCookie: vi.fn(),
}));

vi.mock("../site-gate.server", () => ({
  hasVerifiedSession: async () => ({ verified: state.verified }),
  verifyTurnstileToken: async () => state.turnstileOk,
  markVerifiedSession: vi.fn(),
  verifyAuthChallenge: async () => state.turnstileOk,
}));

vi.mock("../auth-guard.server", () => ({
  clientIp: (headers: Headers) => headers.get("cf-connecting-ip"),
}));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({
      select: () => ({
        eq: () => ({ gte: async () => ({ count: 0 }) }),
      }),
    }),
  },
}));

import { decideAuthGate, mintClearance } from "../bot-gate.server";
import type { BotTelemetry } from "../bot-gate-shared";

const humanTelemetry: BotTelemetry = {
  msSinceLoad: 6500,
  pointerMoves: 40,
  pointerDowns: 3,
  keyDowns: 25,
  touches: 0,
  scrolls: 2,
  webdriver: false,
  languageCount: 3,
  honeypotFilled: false,
};
const botTelemetry: BotTelemetry = {
  msSinceLoad: 100,
  pointerMoves: 0,
  pointerDowns: 0,
  keyDowns: 0,
  touches: 0,
  scrolls: 0,
  webdriver: true,
  languageCount: 0,
  honeypotFilled: false,
};
const UA = "Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile";

beforeEach(() => {
  state.cookie = "";
  state.verified = false;
  state.turnstileOk = false;
  process.env["SITE_GATE_SECRET"] = "test-secret";
});

describe("decideAuthGate acceptance matrix", () => {
  it("passes with a verified cookie, no telemetry needed", async () => {
    state.verified = true;
    expect(await decideAuthGate({ telemetry: null })).toEqual({ ok: true, via: "verified-cookie" });
  });

  it("passes with a valid clearance cookie", async () => {
    const token = mintClearance("low-risk", "203.0.113.7", UA, "test-secret");
    state.cookie = `bh_clearance=${token}`;
    expect(await decideAuthGate({ telemetry: botTelemetry })).toEqual({ ok: true, via: "clearance" });
  });

  it("passes with a valid Turnstile token", async () => {
    state.turnstileOk = true;
    expect(await decideAuthGate({ turnstileToken: "tok", telemetry: botTelemetry })).toEqual({
      ok: true,
      via: "turnstile",
    });
  });

  it("passes a fresh low-risk assessment with no checkbox", async () => {
    expect(await decideAuthGate({ telemetry: humanTelemetry })).toEqual({ ok: true, via: "low-risk" });
  });

  it("sends flagged traffic to /verify (fail closed)", async () => {
    const decision = await decideAuthGate({ telemetry: botTelemetry });
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.needsVerify).toBe(true);
  });

  it("sends flagged traffic with a bad token to /verify", async () => {
    state.turnstileOk = false;
    const decision = await decideAuthGate({ turnstileToken: "bad", telemetry: botTelemetry });
    expect(decision.ok).toBe(false);
  });

  it("fails closed when no gate secret is configured", async () => {
    delete process.env["SITE_GATE_SECRET"];
    delete process.env["TURNSTILE_SECRET_KEY"];
    const decision = await decideAuthGate({ telemetry: humanTelemetry });
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.reasons).toContain("gate-not-configured");
  });
});
