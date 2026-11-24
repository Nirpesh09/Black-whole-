import { describe, expect, it } from "vitest";
import {
  MAX_NO_PROGRESS_ROUNDS,
  categorizeRunFailure,
  roundMadeProgress,
  sanitizeDetail,
  shouldStopForNoProgress,
} from "@/lib/run-health";

/**
 * These are unit tests over the real rules the drain uses. They are mocked at
 * the module boundary (no provider, no database), so they prove the decision
 * logic, not live agent behaviour.
 */
describe("categorizeRunFailure", () => {
  it("names an expired session instead of a generic failure", () => {
    const r = categorizeRunFailure("Agent request failed (401): Unauthorized");
    expect(r.category).toBe("auth_expired");
    expect(r.message).toMatch(/sign in again/i);
  });

  it("detects an invalid or revoked token", () => {
    expect(categorizeRunFailure("jwt expired").category).toBe("auth_expired");
  });

  it("maps rate limits", () => {
    expect(categorizeRunFailure("429 Too Many Requests").category).toBe("rate_limit");
  });

  it("maps provider outages", () => {
    expect(categorizeRunFailure("502 Bad Gateway from provider").category).toBe(
      "provider_unavailable",
    );
  });

  it("maps a no-action run to an actionable message", () => {
    const r = categorizeRunFailure("no actions: the agent produced no commands");
    expect(r.category).toBe("no_actions");
    expect(r.message).toMatch(/no commands/i);
  });

  it("maps tool failures", () => {
    expect(categorizeRunFailure("write_file failed with exit code 1").category).toBe("tool_failed");
  });

  it("maps network interruptions", () => {
    expect(categorizeRunFailure("Could not reach the agent: fetch failed").category).toBe(
      "network_interrupted",
    );
  });

  it("stays honest when the cause is unknown", () => {
    expect(categorizeRunFailure("something odd").category).toBe("recovery_unsuccessful");
  });
});

describe("roundMadeProgress", () => {
  it("treats prose with no tool call as no progress", () => {
    expect(roundMadeProgress({ actions: 0, files: 0, commands: 0 })).toBe(false);
  });

  it("counts a single action as progress", () => {
    expect(roundMadeProgress({ actions: 1, files: 0, commands: 0 })).toBe(true);
  });

  it("counts a file write as progress even without a counted action", () => {
    expect(roundMadeProgress({ actions: 0, files: 1, commands: 0 })).toBe(true);
  });
});

describe("shouldStopForNoProgress", () => {
  it("keeps going after one silent round", () => {
    expect(shouldStopForNoProgress(1)).toBe(false);
  });

  it("stops at the bounded limit, never looping", () => {
    expect(shouldStopForNoProgress(MAX_NO_PROGRESS_ROUNDS)).toBe(true);
    expect(shouldStopForNoProgress(99)).toBe(true);
  });
});

describe("sanitizeDetail", () => {
  it("redacts bearer tokens, JWTs and keys", () => {
    const out = sanitizeDetail(
      "Authorization: Bearer abc.def.ghi eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig sk_live_abcdefgh12345678",
    );
    expect(out).not.toContain("abc.def.ghi");
    expect(out).not.toContain("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9");
    expect(out).not.toContain("sk_live_abcdefgh12345678");
    expect(out).toContain("[redacted]");
  });

  it("truncates long detail", () => {
    expect(sanitizeDetail("x".repeat(1000)).length).toBe(300);
  });
});
