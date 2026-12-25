import { describe, expect, it } from "vitest";
import {
  ensureOrganisedLayout,
  orderBuildPaths,
  PREMIUM_BUILD_RULES,
  splitSingleFile,
} from "../agent-brain.server";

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

// Regression tests for the 2026-12-08 round-2 finding: a fresh Low build
// shipped exactly two files — a single self-contained index.html plus
// og-card.svg — because the agent bypassed build_website with a direct
// write_file, and the split that should have caught it (splitSingleFile)
// was dead code with a guard that refused any set bigger than one file.
// The layout is now enforced on the finished set, wherever it came from.
describe("splitSingleFile", () => {
  const single = [
    {
      path: "index.html",
      content: `<!DOCTYPE html><html><head><title>Scooters</title><style>h1{color:red}</style></head><body><h1>Hi</h1><script>console.log("x")</script></body></html>`,
    },
  ];

  it("splits a single self-contained page into css/styles.css + js/app.js", () => {
    const out = splitSingleFile(single);
    expect(out.map((f) => f.path).sort()).toEqual(["css/styles.css", "index.html", "js/app.js"]);
    const index = out.find((f) => f.path === "index.html")?.content ?? "";
    expect(index).toContain('<link rel="stylesheet" href="css/styles.css"');
    expect(index).toContain('<script src="js/app.js"></script>');
    expect(index).not.toContain("<style>");
    expect(index).not.toContain('console.log("x")');
    expect(out.find((f) => f.path === "css/styles.css")?.content).toContain("h1{color:red}");
    expect(out.find((f) => f.path === "js/app.js")?.content).toContain('console.log("x")');
  });

  it("splits even when a generated asset ships alongside the page (og-card.svg)", () => {
    const files = [...single, { path: "og-card.svg", content: "<svg></svg>" }];
    const out = splitSingleFile(files);
    expect(out.map((f) => f.path)).toContain("css/styles.css");
    expect(out.map((f) => f.path)).toContain("js/app.js");
    expect(out.map((f) => f.path)).toContain("og-card.svg");
  });

  it("leaves a multi-page set alone", () => {
    const files = [
      { path: "index.html", content: "<html></html>" },
      { path: "pages/tutors.html", content: "<html></html>" },
    ];
    expect(splitSingleFile(files)).toBe(files);
  });

  it("leaves an already-split page alone", () => {
    const files = [
      {
        path: "index.html",
        content:
          '<html><head><link rel="stylesheet" href="css/styles.css"></head><body>x</body></html>',
      },
      { path: "css/styles.css", content: "h1{}" },
      { path: "js/app.js", content: "1;" },
    ];
    expect(splitSingleFile(files)).toBe(files);
  });
});

describe("ensureOrganisedLayout", () => {
  const singleFileSet = () => [
    {
      path: "index.html",
      content: `<!DOCTYPE html><html><head><title>Top Scooters</title><style>h1{color:red}</style></head><body><h1>Hi</h1><script>console.log("x")</script></body></html>`,
    },
    { path: "og-card.svg", content: "<svg></svg>" },
  ];

  it("turns the Low single-file outcome into the organised layout + manifest", () => {
    const { files, added, split } = ensureOrganisedLayout(singleFileSet());
    expect(split).toBe(true);
    expect(files.map((f) => f.path).sort()).toEqual([
      "css/styles.css",
      "index.html",
      "js/app.js",
      "og-card.svg",
      "site.json",
    ]);
    expect(added.sort()).toEqual(["css/styles.css", "js/app.js", "site.json"]);
    const manifest = JSON.parse(files.find((f) => f.path === "site.json")?.content ?? "{}");
    expect(manifest.routes).toEqual([{ path: "/", file: "index.html", title: "Top Scooters" }]);
    expect(manifest.data).toBeUndefined();
  });

  it("adds a manifest with every route to a multi-page set that lacks one", () => {
    const { files, added, split } = ensureOrganisedLayout([
      { path: "index.html", content: "<html><head><title>Home</title></head><body></body></html>" },
      {
        path: "pages/tutors.html",
        content: "<html><head><title>Find tutors</title></head><body></body></html>",
      },
      {
        path: "pages/pricing.html",
        content: "<html><head><title>Pricing</title></head><body></body></html>",
      },
      { path: "js/data.js", content: "window.SITE_DATA={};" },
      { path: "css/styles.css", content: "h1{}" },
      { path: "js/app.js", content: "1;" },
    ]);
    expect(split).toBe(false);
    expect(added).toEqual(["site.json"]);
    const manifest = JSON.parse(files.find((f) => f.path === "site.json")?.content ?? "{}");
    expect(manifest.routes).toEqual([
      { path: "/", file: "index.html", title: "Home" },
      { path: "/tutors", file: "pages/tutors.html", title: "Find tutors" },
      { path: "/pricing", file: "pages/pricing.html", title: "Pricing" },
    ]);
    expect(manifest.data).toBe("js/data.js");
  });

  it("returns an organised set unchanged (same reference)", () => {
    const files = [
      {
        path: "site.json",
        content: '{"routes":[{"path":"/","file":"index.html","title":"Home"}]}',
      },
      { path: "index.html", content: "<html></html>" },
      { path: "css/styles.css", content: "h1{}" },
      { path: "js/data.js", content: "window.SITE_DATA={};" },
      { path: "js/app.js", content: "1;" },
    ];
    const result = ensureOrganisedLayout(files);
    expect(result.files).toBe(files);
    expect(result.added).toEqual([]);
    expect(result.split).toBe(false);
  });

  it("never drops a file", () => {
    const files = singleFileSet();
    const { files: out } = ensureOrganisedLayout(files);
    for (const f of files) {
      expect(out.some((o) => o.path === f.path)).toBe(true);
    }
  });
});

// Regression tests for the 2026-12-08 round-3 live verification: a fresh
// multi-page Low build shipped every page flat at the root (tutors.html,
// pricing.html, ...) even though PREMIUM_BUILD_RULES says pages/ — the
// analysis plan is the model's own list, and a flat "tutors.html" there
// won over the prose rule. The path is now normalised where the plan is
// ordered (so files are generated at pages/ paths from the start) and
// again on the finished set (covering the monolith path and the build-chat
// write_file choke point), with asset references and the manifest
// corrected to the final paths.
describe("round-3: flat pages are normalised into pages/", () => {
  it("orderBuildPaths rewrites root-level pages to pages/<route>.html", () => {
    const { orderedPaths } = orderBuildPaths([
      "tutors.html",
      "pricing.html",
      "dashboard.html",
      "booking.html",
      "tutor-profile.html",
      "404.html",
      "index.html",
    ]);
    expect(orderedPaths).toContain("pages/tutors.html");
    expect(orderedPaths).toContain("pages/pricing.html");
    expect(orderedPaths).toContain("pages/dashboard.html");
    expect(orderedPaths).toContain("pages/booking.html");
    expect(orderedPaths).toContain("pages/tutor-profile.html");
    expect(orderedPaths).not.toContain("tutors.html");
    expect(orderedPaths).not.toContain("pricing.html");
    // The home and 404 pages stay at the root.
    expect(orderedPaths).toContain("index.html");
    expect(orderedPaths).toContain("404.html");
    expect(orderedPaths).not.toContain("pages/index.html");
    expect(orderedPaths).not.toContain("pages/404.html");
  });

  it("orderBuildPaths leaves pages already in a subfolder alone", () => {
    const { orderedPaths } = orderBuildPaths([
      "pages/tutors.html",
      "guide/intro.html",
      "index.html",
    ]);
    expect(orderedPaths).toContain("pages/tutors.html");
    expect(orderedPaths).toContain("guide/intro.html");
    expect(orderedPaths).not.toContain("pages/guide/intro.html");
  });

  it("ensureOrganisedLayout relocates flat pages, rewrites their asset refs and corrects the manifest", () => {
    const { files } = ensureOrganisedLayout([
      {
        path: "site.json",
        content: JSON.stringify({
          routes: [
            { path: "/", file: "index.html", title: "Home" },
            { path: "/tutors", file: "tutors.html", title: "Find tutors" },
            { path: "/pricing", file: "pricing.html", title: "Pricing" },
          ],
          data: "js/data.js",
        }),
      },
      {
        path: "index.html",
        content:
          '<html><head><link rel="stylesheet" href="css/styles.css"></head><body><script src="js/app.js"></script></body></html>',
      },
      {
        path: "tutors.html",
        content:
          '<html><head><link rel="stylesheet" href="css/styles.css"></head><body><img src="assets/x.svg"><script src="js/data.js"></script><script src="js/app.js"></script></body></html>',
      },
      {
        path: "pricing.html",
        content:
          '<html><head><link rel="stylesheet" href="css/styles.css"></head><body></body></html>',
      },
      { path: "404.html", content: "<html></html>" },
      { path: "css/styles.css", content: "h1{}" },
      { path: "js/data.js", content: "window.SITE_DATA={};" },
      { path: "js/app.js", content: "1;" },
    ]);
    expect(files.map((f) => f.path).sort()).toEqual([
      "404.html",
      "css/styles.css",
      "index.html",
      "js/app.js",
      "js/data.js",
      "pages/pricing.html",
      "pages/tutors.html",
      "site.json",
    ]);
    // A moved page's relative asset references go one level up.
    const tutors = files.find((f) => f.path === "pages/tutors.html")?.content ?? "";
    expect(tutors).toContain('href="../css/styles.css"');
    expect(tutors).toContain('src="../assets/x.svg"');
    expect(tutors).toContain('src="../js/data.js"');
    expect(tutors).toContain('src="../js/app.js"');
    // The home page at the root is untouched.
    const index = files.find((f) => f.path === "index.html")?.content ?? "";
    expect(index).toContain('href="css/styles.css"');
    expect(index).not.toContain("../css/");
    // The manifest points at the final paths.
    const manifest = JSON.parse(files.find((f) => f.path === "site.json")?.content ?? "{}");
    expect(manifest.routes).toEqual([
      { path: "/", file: "index.html", title: "Home" },
      { path: "/tutors", file: "pages/tutors.html", title: "Find tutors" },
      { path: "/pricing", file: "pages/pricing.html", title: "Pricing" },
    ]);
  });

  it("the rules forbid location.href navigation and require plain GET search forms", () => {
    expect(PREMIUM_BUILD_RULES).toContain("NEVER window.location.href");
    expect(PREMIUM_BUILD_RULES).toContain("IN-SITE NAVIGATION IS LINKS AND FORMS ONLY");
    expect(PREMIUM_BUILD_RULES).toContain('<form method="get" action="/tutors">');
  });
});

it("reconciles the route manifest when real pages are added or removed", () => {
  const source = [
    { path: "index.html", content: "<title>Home</title>" },
    { path: "pages/auth/index.html", content: "<title>Sign in</title>" },
    {
      path: "site.json",
      content: JSON.stringify({
        routes: [
          { path: "/", file: "index.html", title: "Home" },
          { path: "/deleted", file: "pages/deleted.html", title: "Removed" },
        ],
        version: 2,
      }),
    },
  ];
  const saved = ensureOrganisedLayout(source).files;
  expect(JSON.parse(saved.find((file) => file.path === "site.json")!.content)).toEqual({
    routes: [
      { path: "/", file: "index.html", title: "Home" },
      { path: "/auth", file: "pages/auth/index.html", title: "Sign in" },
    ],
    version: 2,
  });
});
