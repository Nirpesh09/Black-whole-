import { describe, expect, it } from "vitest";
import { canListBadge } from "../badge-visibility";
describe("owner badge visibility", () => {
  it("does not list the owner badge for a non-owner", () => {
    expect(canListBadge({tier: "owner", requirement_type: "owner"}, false)).toBe(false);
    expect(canListBadge({tier: "diamond", requirement_type: "owner"}, false)).toBe(false);
  });
  it("lists the owner badge only for the owner", () => {
    expect(canListBadge({tier: "owner", requirement_type: "owner"}, true)).toBe(true);
  });
  it("keeps regular achievements visible for non-owners", () => {
    expect(canListBadge({tier: "bronze", requirement_type: "sites_generated"}, false)).toBe(true);
  });
});
