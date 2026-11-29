import { describe, expect, it } from "vitest";
import { isOmniRouteModel, omniRouteConfig, omniRouteOnly } from "../omniroute-config.server";

const valid = {
  NORMAL_AGENT_INFERENCE: "omniroute",
  OMNIROUTE_BASE_URL: "https://gateway.example.com/v1/",
  OMNIROUTE_GATEWAY_KEY: "test-placeholder",
  OMNIROUTE_FREE_COMBO: "blackwhole-free",
};

describe("OmniRoute Normal Agent configuration", () => {
  it("is opt-in, not automatically active on deployment", () => {
    expect(omniRouteOnly({})).toBe(false);
    expect(omniRouteOnly(valid)).toBe(true);
    expect(isOmniRouteModel("omniroute-normal")).toBe(true);
    expect(isOmniRouteModel("power")).toBe(false);
  });
  it("uses only the gateway URL, auth and explicit combo", () => {
    expect(omniRouteConfig(valid)).toEqual({
      baseURL: "https://gateway.example.com/v1",
      key: "test-placeholder",
      model: "blackwhole-free",
    });
  });
  it("rejects missing credentials and unrestricted auto routing", () => {
    expect(() => omniRouteConfig({ ...valid, OMNIROUTE_GATEWAY_KEY: "" })).toThrow();
    expect(() => omniRouteConfig({ ...valid, OMNIROUTE_FREE_COMBO: "auto" })).toThrow();
  });
  it("rejects insecure or malformed endpoints", () => {
    for (const url of [
      "http://gateway.example.com/v1",
      "https://u:p@gateway.example.com/v1",
      "https://gateway.example.com/v1?secret=x",
      "https://gateway.example.com/api",
    ]) {
      expect(() => omniRouteConfig({ ...valid, OMNIROUTE_BASE_URL: url })).toThrow();
    }
    expect(
      omniRouteConfig({ ...valid, OMNIROUTE_BASE_URL: "http://127.0.0.1:20128/v1" }).baseURL,
    ).toBe("http://127.0.0.1:20128/v1");
  });
});
