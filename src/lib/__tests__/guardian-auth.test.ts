/**
 * Guardian auth boundary — the security-relevant half of mid-run recovery.
 *
 * Mocked unit tests: they prove the decision rules (who may act as the app's
 * own server, and what a drain attaches), not that a real drain recovers.
 */
import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";

const ENV_KEYS = ["AGENT_GUARDIAN_SECRET", "SUPABASE_SERVICE_ROLE_KEY"] as const;
const saved: Record<string, string | undefined> = {};

const load = async () => {
  vi.resetModules();
  return import("../guardian-auth.server");
};

const req = (headers: Record<string, string>) =>
  new Request("https://example.test/api/build-chat", { method: "POST", headers });

beforeEach(() => {
  for (const k of ENV_KEYS) saved[k] = process.env[k];
});

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe("guardianSecretOk", () => {
  it("rejects a request with no secret at all", async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    const { guardianSecretOk } = await load();
    expect(await guardianSecretOk(req({}))).toBe(false);
  });

  it("rejects a wrong secret", async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    const { guardianSecretOk } = await load();
    expect(await guardianSecretOk(req({ "x-guardian-secret": "not-the-secret" }))).toBe(false);
  });

  it("accepts the configured AGENT_GUARDIAN_SECRET", async () => {
    process.env.AGENT_GUARDIAN_SECRET = "explicit-secret";
    const { guardianSecretOk } = await load();
    expect(await guardianSecretOk(req({ "x-guardian-secret": "explicit-secret" }))).toBe(true);
  });

  it("accepts the derived secret when only a service-role key exists", async () => {
    delete process.env.AGENT_GUARDIAN_SECRET;
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    const { guardianSecretOk, drainGuardianSecret } = await load();
    const secret = await drainGuardianSecret();
    expect(typeof secret).toBe("string");
    expect(await guardianSecretOk(req({ "x-guardian-secret": secret as string }))).toBe(true);
  });
});

describe("drainGuardianSecret", () => {
  it("is stable across calls so an in-flight drain keeps authorising", async () => {
    delete process.env.AGENT_GUARDIAN_SECRET;
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    const { drainGuardianSecret } = await load();
    const a = await drainGuardianSecret();
    const b = await drainGuardianSecret();
    expect(a).toBe(b);
  });

  it("returns undefined when the server holds no key to derive from", async () => {
    delete process.env.AGENT_GUARDIAN_SECRET;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const { drainGuardianSecret } = await load();
    expect(await drainGuardianSecret()).toBeUndefined();
  });

  it("prefers the explicit secret over the derived one", async () => {
    process.env.AGENT_GUARDIAN_SECRET = "explicit-secret";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    const { drainGuardianSecret } = await load();
    expect(await drainGuardianSecret()).toBe("explicit-secret");
  });
});

describe("guardianInternalOrigin", () => {
  it("uses a configured server origin and normalizes the trailing slash", async () => {
    vi.stubEnv("AGENT_INTERNAL_ORIGIN", "https://staging.example.test/");
    try {
      const { guardianInternalOrigin } = await load();
      expect(guardianInternalOrigin()).toBe("https://staging.example.test");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("rejects insecure remote origins and URLs with credentials", async () => {
    try {
      const { guardianInternalOrigin } = await load();
      for (const value of [
        "http://remote.example.test",
        "https://user@example.test",
        "https://example.test/path",
      ]) {
        vi.stubEnv("AGENT_INTERNAL_ORIGIN", value);
        expect(() => guardianInternalOrigin()).toThrow("Invalid AGENT_INTERNAL_ORIGIN");
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
