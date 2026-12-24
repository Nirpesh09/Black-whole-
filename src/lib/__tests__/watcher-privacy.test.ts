import { describe, expect, it } from "vitest";
import { watcherAction, watcherMessage, watcherReferrer, watcherRoute } from "../watcher-privacy";

const sentinel = "SYNTHETIC-PRIVATE-NEVER-LOG";
describe("Watcher privacy boundaries", () => {
  it.each([
    "/auth#access_token=" + sentinel + "&refresh_token=" + sentinel,
    "https://blackwhole.online/auth?code=" + sentinel + "#access_token=" + sentinel,
    "https://www.blackwhole.online/auth/google/" + sentinel,
    "/auth/" + encodeURIComponent(sentinel),
    "/auth",
  ])("retains only the fixed auth label", (input) => {
    expect(watcherRoute(input)).toBe("/auth");
  });
  it.each(["/workspace/" + sentinel, "/agent/" + sentinel])("removes private path IDs", (input) => {
    expect(watcherRoute(input)).toBe(input.split("/").slice(0, 2).join("/"));
  });
  it.each([
    "/unknown/" + sentinel,
    "https://" + sentinel + ".example/auth",
    "//" + sentinel + ".example/auth",
    "https://blackwhole.online.evil.example/auth",
    "javascript:" + sentinel,
    "/%61uth/" + sentinel,
  ])("drops arbitrary routes", (input) => {
    expect(watcherRoute(input)).toBe("/other");
  });

  it("retains safe diagnostic categories without free text", () => {
    expect(watcherMessage("Minified React error #418; visit /auth#" + sentinel)).toBe(
      "React hydration mismatch (418)",
    );
    expect(watcherMessage("TypeError " + sentinel)).toBe("Client TypeError");
    expect(watcherMessage("Failed to fetch " + sentinel)).toBe("NetworkError");
    expect(watcherMessage("Agent error: no eligible provider " + sentinel)).toBe(
      "Agent provider capacity unavailable",
    );
    expect(watcherMessage(sentinel)).toBe("Client error");
    expect(watcherMessage("Ignored browser noise")).toBe("Ignored browser noise");
  });
  it("safe messages are stable across browser and server validation", () => {
    for (const raw of [
      "React error #418",
      "TypeError",
      "Failed to fetch",
      "no eligible model",
      sentinel,
    ]) {
      const label = watcherMessage(raw);
      expect(watcherMessage(label)).toBe(label);
    }
  });
  it("discards secret-bearing referrers and arbitrary action names", () => {
    expect(watcherReferrer("https://www.google.com/?q=" + sentinel)).toBe("www.google.com");
    expect(watcherReferrer("https://blackwhole.online/auth#" + sentinel)).toBe("internal");
    expect(watcherReferrer("https://" + sentinel + ".example/" + sentinel)).toBe("external");
    expect(watcherAction(sentinel)).toBe("other");
    expect(watcherAction("project_created")).toBe("project_created");
  });
});
