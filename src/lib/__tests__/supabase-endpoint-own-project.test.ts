/**
 * Own-project Supabase resolution — BW_ secrets outrank Lovable's injected
 * env, and the known-project fallback never runs when BW_SUPABASE_URL is set
 * (that fallback is the "Lovable switches us back" behavior being removed).
 * With BW_SUPABASE_URL unset, legacy Lovable-env resolution is unchanged.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ENV_KEYS = [
  "BW_SUPABASE_URL",
  "BW_SUPABASE_PUBLISHABLE_KEY",
  "BW_SUPABASE_ANON_KEY",
  "BW_SUPABASE_SECRET_KEY",
  "BW_SUPABASE_SERVICE_ROLE_KEY",
  "BW_SERVICE_ROLE_KEY",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

const OWN_URL = "https://ownprojectref.supabase.co";
const MANAGED_URL = "https://jmzinowvcsffqcqycsuw.supabase.co";
const OLD_URL = "https://eaeluuiwakbgtcdlytia.supabase.co";

const saved: Record<string, string | undefined> = {};
let fetchMock: ReturnType<typeof vi.fn>;

const load = async () => {
  vi.resetModules();
  return import("../supabase-endpoint.server");
};

function setLegacyEnv() {
  process.env.SUPABASE_URL = MANAGED_URL;
  process.env.SUPABASE_PUBLISHABLE_KEY = "managed-publishable";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "managed-service";
}

function setOwnEnv() {
  process.env.BW_SUPABASE_URL = OWN_URL;
  process.env.BW_SUPABASE_PUBLISHABLE_KEY = "own-publishable";
  process.env.BW_SUPABASE_SERVICE_ROLE_KEY = "own-service";
}

beforeEach(() => {
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.unstubAllGlobals();
});

describe("configuredSupabasePair", () => {
  it("prefers the BW_ own project over Lovable's injected env", async () => {
    setLegacyEnv();
    setOwnEnv();
    const { configuredSupabasePair } = await load();
    expect(configuredSupabasePair()).toEqual({
      url: OWN_URL,
      key: "own-publishable",
      own: true,
    });
  });

  it("accepts BW_SUPABASE_ANON_KEY as the publishable-key alias", async () => {
    setLegacyEnv();
    process.env.BW_SUPABASE_URL = OWN_URL;
    process.env.BW_SUPABASE_ANON_KEY = "own-anon";
    const { configuredSupabasePair } = await load();
    expect(configuredSupabasePair()).toEqual({
      url: OWN_URL,
      key: "own-anon",
      own: true,
    });
  });

  it("never mixes the own URL with a Lovable-injected key", async () => {
    setLegacyEnv();
    process.env.BW_SUPABASE_URL = OWN_URL;
    const { configuredSupabasePair } = await load();
    expect(configuredSupabasePair()).toEqual({
      url: OWN_URL,
      key: "",
      own: true,
    });
  });

  it("is exactly the legacy env when BW_SUPABASE_URL is unset", async () => {
    setLegacyEnv();
    const { configuredSupabasePair } = await load();
    expect(configuredSupabasePair()).toEqual({
      url: MANAGED_URL,
      key: "managed-publishable",
      own: false,
    });
  });
});

describe("resolveSupabaseEndpoint", () => {
  it("returns the own pair verified when its probe passes, probing nothing else", async () => {
    setLegacyEnv();
    setOwnEnv();
    const { resolveSupabaseEndpoint } = await load();
    await expect(resolveSupabaseEndpoint()).resolves.toEqual({
      url: OWN_URL,
      key: "own-publishable",
      verified: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain(OWN_URL);
  });

  it("never falls back to a known Lovable project when the own probe fails", async () => {
    setLegacyEnv();
    setOwnEnv();
    fetchMock.mockImplementation(async (input: unknown) =>
      String(input).includes(OWN_URL)
        ? new Response("no", { status: 401 })
        : new Response("{}", { status: 200 }),
    );
    const { resolveSupabaseEndpoint } = await load();
    await expect(resolveSupabaseEndpoint()).resolves.toEqual({
      url: OWN_URL,
      key: "own-publishable",
      verified: false,
    });
    for (const call of fetchMock.mock.calls) {
      expect(String(call[0])).not.toContain("jmzinowvcsffqcqycsuw");
      expect(String(call[0])).not.toContain("eaeluuiwakbgtcdlytia");
    }
  });

  it("reports unverified without probing when the BW_ key is missing", async () => {
    setLegacyEnv();
    process.env.BW_SUPABASE_URL = OWN_URL;
    const { resolveSupabaseEndpoint } = await load();
    await expect(resolveSupabaseEndpoint()).resolves.toEqual({
      url: OWN_URL,
      key: "",
      verified: false,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the legacy drift fallback when BW_SUPABASE_URL is unset", async () => {
    process.env.SUPABASE_URL = OLD_URL;
    process.env.SUPABASE_PUBLISHABLE_KEY = "managed-publishable";
    fetchMock.mockImplementation(async (input: unknown) =>
      String(input).includes(MANAGED_URL)
        ? new Response("{}", { status: 200 })
        : new Response("no", { status: 401 }),
    );
    const { resolveSupabaseEndpoint } = await load();
    await expect(resolveSupabaseEndpoint()).resolves.toEqual({
      url: MANAGED_URL,
      key: "managed-publishable",
      verified: true,
    });
  });
});

describe("resolveSupabaseEndpointSync", () => {
  it("ignores a cached legacy fallback once the own project is configured", async () => {
    process.env.SUPABASE_URL = OLD_URL;
    process.env.SUPABASE_PUBLISHABLE_KEY = "managed-publishable";
    fetchMock.mockImplementation(async (input: unknown) =>
      String(input).includes(MANAGED_URL)
        ? new Response("{}", { status: 200 })
        : new Response("no", { status: 401 }),
    );
    const mod = await load();
    await mod.resolveSupabaseEndpoint();
    expect(mod.resolveSupabaseEndpointSync().url).toBe(MANAGED_URL);
    setOwnEnv();
    expect(mod.resolveSupabaseEndpointSync()).toEqual({
      url: OWN_URL,
      key: "own-publishable",
    });
  });
});

describe("service-role key", () => {
  it("prefers a verified dedicated modern key and preserves the existing aliases", async () => {
    setLegacyEnv();
    setOwnEnv();
    process.env.BW_SUPABASE_SECRET_KEY = "sb_secret_new";
    const { configuredServiceRoleKey, resolveServiceKey } = await load();
    expect(configuredServiceRoleKey()).toBe("sb_secret_new");
    await expect(resolveServiceKey(OWN_URL)).resolves.toBe("sb_secret_new");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reprobes when the dedicated key is added after caching the legacy credential", async () => {
    setOwnEnv();
    const { resolveServiceKey } = await load();
    await expect(resolveServiceKey(OWN_URL)).resolves.toBe("own-service");
    process.env.BW_SUPABASE_SECRET_KEY = "sb_secret_new";
    await expect(resolveServiceKey(OWN_URL)).resolves.toBe("sb_secret_new");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("uses the existing own-project service key when the modern key is rejected", async () => {
    setLegacyEnv();
    setOwnEnv();
    process.env.BW_SUPABASE_SECRET_KEY = "sb_secret_new";
    fetchMock.mockImplementation(
      async (_url: unknown, init: RequestInit) =>
        new Response(null, {
          status: new Headers(init.headers).get("apikey") === "own-service" ? 200 : 401,
        }),
    );
    const { resolveServiceKey } = await load();
    await expect(resolveServiceKey(OWN_URL)).resolves.toBe("own-service");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not accept a nonmodern credential in the dedicated slot", async () => {
    setOwnEnv();
    process.env.BW_SUPABASE_SECRET_KEY = "sb_publishable_wrong";
    const { configuredServiceRoleKey } = await load();
    expect(configuredServiceRoleKey()).toBe("own-service");
  });

  it("does not use the dedicated owner key without the own-project URL", async () => {
    setLegacyEnv();
    process.env.BW_SUPABASE_SECRET_KEY = "sb_secret_new";
    const { configuredServiceRoleKey } = await load();
    expect(configuredServiceRoleKey()).toBe("managed-service");
  });

  it("prefers BW_SUPABASE_SERVICE_ROLE_KEY, then the BW_ legacy alias, never Lovable's", async () => {
    setLegacyEnv();
    setOwnEnv();
    process.env.BW_SERVICE_ROLE_KEY = "own-legacy-alias";
    const { configuredServiceRoleKey } = await load();
    expect(configuredServiceRoleKey()).toBe("own-service");
    delete process.env.BW_SUPABASE_SERVICE_ROLE_KEY;
    expect(configuredServiceRoleKey()).toBe("own-legacy-alias");
    delete process.env.BW_SERVICE_ROLE_KEY;
    expect(configuredServiceRoleKey()).toBe("");
  });

  it("keeps the legacy managed-first order when BW_SUPABASE_URL is unset", async () => {
    setLegacyEnv();
    process.env.BW_SERVICE_ROLE_KEY = "own-legacy-alias";
    const { configuredServiceRoleKey } = await load();
    expect(configuredServiceRoleKey()).toBe("managed-service");
  });

  it("uses a verified opaque alias without a Bearer header and never tries the managed key", async () => {
    setLegacyEnv();
    setOwnEnv();
    process.env.BW_SUPABASE_SERVICE_ROLE_KEY = "sb_secret_stale";
    process.env.BW_SERVICE_ROLE_KEY = "sb_secret_active";
    fetchMock.mockImplementation(async (url: unknown, init: RequestInit) => {
      const headers = new Headers(init.headers);
      expect(String(url)).toContain(OWN_URL);
      expect(init.method).toBe("HEAD");
      expect(headers.has("authorization")).toBe(false);
      return new Response(null, {
        status: headers.get("apikey") === "sb_secret_active" ? 200 : 401,
      });
    });
    const { resolveServiceKey, resolveServiceKeySync } = await load();
    await expect(resolveServiceKey(OWN_URL)).resolves.toBe("sb_secret_active");
    expect(resolveServiceKeySync(OWN_URL)).toBe("sb_secret_active");
    await expect(resolveServiceKey(OWN_URL)).resolves.toBe("sb_secret_active");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not probe an old client URL after an owned project cutover", async () => {
    setLegacyEnv();
    setOwnEnv();
    const { resolveServiceKey } = await load();
    await expect(resolveServiceKey(MANAGED_URL)).resolves.toBe("");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not treat a browser publishable key as an admin credential", async () => {
    setLegacyEnv();
    setOwnEnv();
    process.env.BW_SUPABASE_SERVICE_ROLE_KEY = "sb_publishable_wrong";
    const { configuredServiceRoleKey, resolveServiceKey } = await load();
    expect(configuredServiceRoleKey()).toBe("");
    await expect(resolveServiceKey(OWN_URL)).resolves.toBe("");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("probes only BW_ candidates when the own project is configured", async () => {
    setLegacyEnv();
    setOwnEnv();
    fetchMock.mockImplementation(async () => new Response("no", { status: 401 }));
    const { resolveServiceKey } = await load();
    await expect(resolveServiceKey(OWN_URL)).resolves.toBe("own-service");
    for (const call of fetchMock.mock.calls) {
      const headers = (call[1] as { headers: Record<string, string> }).headers;
      expect(headers.apikey).not.toBe("managed-service");
    }
  });
});

it("coalesces a burst of cold endpoint checks and reuses the verified pair", async () => {
  setOwnEnv();
  const { resolveSupabaseEndpoint } = await load();
  const results = await Promise.all(Array.from({ length: 12 }, () => resolveSupabaseEndpoint()));
  expect(results.every((r) => r.verified && r.url === OWN_URL)).toBe(true);
  expect((await resolveSupabaseEndpoint()).url).toBe(OWN_URL);
  expect(fetchMock).toHaveBeenCalledOnce();
});

it("shares one service check across concurrent clients on the same project", async () => {
  setOwnEnv();
  const { resolveServiceKey } = await load();
  const keys = await Promise.all(Array.from({ length: 12 }, () => resolveServiceKey(OWN_URL)));
  expect(new Set(keys)).toEqual(new Set(["own-service"]));
  expect(fetchMock).toHaveBeenCalledOnce();
});
