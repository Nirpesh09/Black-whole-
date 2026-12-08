import { describe, expect, it } from "vitest";
import { orderBuildPaths, PREMIUM_BUILD_RULES } from "../agent-brain.server";

// Regression tests for the "agent writes every file separately, flat at the
// root, with no shared context" complaint (2026-12-08): pages disagreed
// with each other (one file's seed data named a tutor no other file knew),
// links exposed raw file names, and there was no folder organisation at
// all. The build rules now require the organised layout, and the
// generation order writes the manifest and shared data before any page.

describe("PREMIUM_BUILD_RULES — organised multi-page builds", () => {
  it("requires folders, a manifest and one shared data file", () => {
    expect(PREMIUM_BUILD_RULES).toContain("pages/");
    expect(PREMIUM_BUILD_RULES).toContain("site.json");
    expect(PREMIUM_BUILD_RULES).toContain("js/data.js");
    expect(PREMIUM_BUILD_RULES).toContain("MANIFEST FIRST");
    expect(PREMIUM_BUILD_RULES).toContain("SHARED DATA, NEVER COPIES");
    expect(PREMIUM_BUILD_RULES).toContain("css/styles.css");
    expect(PREMIUM_BUILD_RULES).toContain("js/app.js");
  });

  it("requires clean route links, never file names", () => {
    expect(PREMIUM_BUILD_RULES).toContain("CLEAN LINKS ONLY");
    expect(PREMIUM_BUILD_RULES).toContain('href="/tutors"');
    expect(PREMIUM_BUILD_RULES).toContain('NEVER href="tutors.html"');
  });

  it("forbids inventing data outside the shared data file", () => {
    expect(PREMIUM_BUILD_RULES).toContain("NEVER hardcode");
    expect(PREMIUM_BUILD_RULES).toContain("js/data.js is a bug");
  });

  it("requires the identical header and footer on every page", () => {
    expect(PREMIUM_BUILD_RULES).toContain("SHARED CHROME");
  });
});

describe("orderBuildPaths", () => {
  it("orders manifest and shared data before pages", () => {
    const { orderedPaths, indexPath, entryPath } = orderBuildPaths([
      "pages/tutors.html",
      "pages/pricing.html",
      "index.html",
    ]);
    expect(orderedPaths[0]).toBe("site.json");
    expect(orderedPaths.indexOf("index.html")).toBeLessThan(
      orderedPaths.indexOf("pages/tutors.html"),
    );
    expect(orderedPaths.indexOf("js/data.js")).toBeLessThan(
      orderedPaths.indexOf("pages/tutors.html"),
    );
    expect(indexPath).toBe("index.html");
    expect(entryPath).toBe("index.html");
  });

  it("normalises legacy flat asset names to the organised layout", () => {
    const { orderedPaths } = orderBuildPaths(["index.html", "styles.css", "script.js"]);
    expect(orderedPaths).toContain("css/styles.css");
    expect(orderedPaths).toContain("js/app.js");
    expect(orderedPaths).not.toContain("styles.css");
    expect(orderedPaths).not.toContain("script.js");
  });

  it("dedupes and keeps the analysis order for pages", () => {
    const { orderedPaths } = orderBuildPaths([
      "pages/tutors.html",
      "pages/tutors.html",
      "pages/pricing.html",
    ]);
    expect(orderedPaths.filter((p) => p === "pages/tutors.html")).toHaveLength(1);
    expect(orderedPaths.indexOf("pages/tutors.html")).toBeLessThan(
      orderedPaths.indexOf("pages/pricing.html"),
    );
  });

  it("falls back to the organised layout when there is no analysis", () => {
    const { orderedPaths } = orderBuildPaths([]);
    expect(orderedPaths).toEqual([
      "site.json",
      "index.html",
      "css/styles.css",
      "js/data.js",
      "js/app.js",
    ]);
  });
});
