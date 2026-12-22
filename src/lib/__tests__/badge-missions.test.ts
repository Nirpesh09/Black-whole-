import { describe, expect, it } from "vitest";
import { dailyStreak, missions, progressFor } from "../badge-missions";

const empty = {
  sites: 0,
  publishes: 0,
  streak: 0,
  isOwner: false,
  verified: false,
  profileFields: 0,
  founderRank: 500,
};
describe("badge milestones", () => {
  it("uses a unique key for each new mission and awards none to an empty account", () => {
    expect(new Set(missions.map((m) => m.key)).size).toBe(8);
    for (const mission of missions) {
      expect(progressFor(mission, empty).progress).toBe(0);
      const full = progressFor(mission, {
        ...empty,
        sites: 25,
        publishes: 20,
        profileFields: 3,
        streak: 7,
      });
      expect(full.progress).toBe(full.target);
    }
  });
  it("requires a complete profile and two distinct live projects for In Orbit", () => {
    const m = missions.find((m) => m.key === "portfolio_live")!;
    expect(progressFor(m, { ...empty, publishes: 4, profileFields: 2 }).progress).toBe(2);
    expect(progressFor(m, { ...empty, publishes: 1, profileFields: 3 }).progress).toBe(2);
    expect(progressFor(m, { ...empty, publishes: 2, profileFields: 3 }).progress).toBe(3);
  });
  it("deduplicates visits and resets after a missing UTC date", () => {
    const now = new Date("2027-01-01T00:01:00Z");
    expect(dailyStreak(null, 0, now).streak).toBe(1);
    expect(dailyStreak("2026-12-31", 6, now).streak).toBe(7);
    expect(dailyStreak("2027-01-01", 7, now).streak).toBe(7);
    expect(dailyStreak("2026-12-30", 6, now).streak).toBe(1);
  });
  it("keeps the founder alternative and server-only owner check", () => {
    const founder = { requirement_type: "founder", requirement_value: 100 };
    expect(progressFor(founder, { ...empty, founderRank: 100 })).toEqual({
      progress: 1,
      target: 1,
    });
    expect(progressFor(founder, { ...empty, sites: 499 })).toEqual({ progress: 499, target: 500 });
    expect(
      progressFor({ requirement_type: "owner", requirement_value: 1 }, { ...empty, sites: 999 })
        .progress,
    ).toBe(0);
  });
});
