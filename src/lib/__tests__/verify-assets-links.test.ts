import { describe, expect, it } from "vitest";
import { verifyAssetsAndLinks } from "../verify-assets-links.server";

// Regression tests (2026-12-08): the build verifier checked internal links
// by exact path, so a clean href="tutors" (or href="/tutors") was reported
// as "missing local file" — which steered the agent back to .html links
// even though the server serves the clean route. The verifier now resolves
// links the way the server does (clean routes, .html, directory indexes,
// pages/).

describe("verifyAssetsAndLinks — clean links resolve", () => {
  it("accepts clean links to pages under pages/", async () => {
    const res = await verifyAssetsAndLinks([
      {
        path: "index.html",
        content:
          '<a href="tutors">T</a><a href="/pricing">P</a><link rel="stylesheet" href="css/styles.css">',
      },
      { path: "pages/tutors.html", content: "<h1>T</h1>" },
      { path: "pages/pricing.html", content: "<h1>P</h1>" },
      { path: "css/styles.css", content: "body{}" },
    ]);
    expect(res.broken).toEqual([]);
  });

  it("accepts relative asset links resolved against the page's directory", async () => {
    const res = await verifyAssetsAndLinks([
      {
        path: "pages/tutors.html",
        content:
          '<link rel="stylesheet" href="../css/styles.css"><script src="../js/data.js"></script>',
      },
      { path: "css/styles.css", content: "body{}" },
      { path: "js/data.js", content: "window.SITE_DATA={};" },
    ]);
    expect(res.broken).toEqual([]);
  });

  it("still reports a link with no file behind it", async () => {
    const res = await verifyAssetsAndLinks([
      { path: "index.html", content: '<a href="tutors">T</a>' },
    ]);
    expect(res.broken).toEqual([{ url: "tutors", reason: "missing local file" }]);
  });

  it("still reports a missing asset", async () => {
    const res = await verifyAssetsAndLinks([
      { path: "index.html", content: '<img src="assets/missing.png">' },
    ]);
    expect(res.broken).toEqual([{ url: "assets/missing.png", reason: "missing local file" }]);
  });

  it("accepts a clean link with a query string", async () => {
    const res = await verifyAssetsAndLinks([
      { path: "index.html", content: '<a href="tutors?subject=Mathematics">M</a>' },
      { path: "pages/tutors.html", content: "<h1>T</h1>" },
    ]);
    expect(res.broken).toEqual([]);
  });
});
