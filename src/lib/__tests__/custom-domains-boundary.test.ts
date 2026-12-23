import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  config: [] as { key: string; value: string }[],
}));
vi.mock("@/lib/supabase-endpoint.server", () => ({
  configuredServiceRoleKey: () => "synthetic",
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: { id: "project" } }),
        in: async () => ({
          data: table === "project_configs" ? mocks.config : [],
        }),
        delete: () => q,
      };
      return q;
    },
  },
}));
import {
  signDomainBinding,
  verifyDomainBinding,
} from "../custom-domain-binding.server";
import { disconnectDomain, getDomainStatus } from "../custom-domains.server";
const binding = {
  projectId: "project",
  userId: "user",
  domain: "example.test",
  cfId: "synthetic-id",
};
const valid = signDomainBinding("synthetic", binding);
beforeEach(() => {
  vi.stubEnv("LOVABLE_API_KEY", "mock");
  vi.stubEnv("CLOUDFLARE_API_KEY", "mock");
  vi.stubEnv("CLOUDFLARE_ZONE_ID", "mock");
  vi.stubEnv("CLOUDFLARE_SAAS_TARGET", "mock.example");
  vi.stubEnv("CUSTOM_DOMAIN_BINDING_SECRET", "");
  mocks.config = [
    { key: "CUSTOM_DOMAIN", value: binding.domain },
    { key: "CUSTOM_DOMAIN_CF_ID", value: binding.cfId },
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ success: true, result: {} }), {
          status: 200,
        }),
    ),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("privileged custom hostname ownership binding", () => {
  it("refuses unsigned legacy ID before any external operation", async () => {
    await expect(disconnectDomain("project", "user")).rejects.toThrow(
      "verification",
    );
    expect(fetch).not.toHaveBeenCalled();
  });
  it("does not read provider verification records for an unbound ID", async () => {
    expect((await getDomainStatus("project", "user")).state).toBe("error");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("refuses copied binding or changed hostname ID", async () => {
    mocks.config.push({ key: "CUSTOM_DOMAIN_BINDING", value: valid });
    mocks.config[1].value = "another";
    await expect(disconnectDomain("project", "user")).rejects.toThrow(
      "verification",
    );
    expect(fetch).not.toHaveBeenCalled();
    for (const changes of [
      { projectId: "other" },
      { userId: "other" },
      { domain: "other.test" },
      { cfId: "other" },
    ])
      expect(
        verifyDomainBinding("synthetic", { ...binding, ...changes }, valid),
      ).toBe(false);
  });
  it("only reaches provider for the exact server-signed binding with redirects disabled", async () => {
    mocks.config.push({ key: "CUSTOM_DOMAIN_BINDING", value: valid });
    expect(await disconnectDomain("project", "user")).toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/custom_hostnames/synthetic-id"),
      expect.objectContaining({ method: "DELETE", redirect: "error" }),
    );
  });
});
