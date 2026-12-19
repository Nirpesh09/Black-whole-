import { dashboardBrief, requestedContent } from "../dashboard-brief";
import { expect, it } from "vitest";
import { sitePlan, plannedSiteFiles, missingPages } from "../site-page-plan";
import { applyEdits, diffFileSets } from "../project-map.server";
import { runProjectChecks } from "../project-checks.server";
import { verifySiteLinks, pickFile } from "../site-platform.server";
import { rewritePreviewLinks } from "../preview-links";
import { projectArchive } from "../project-archive";
import { unzipSync, strFromU8 } from "fflate";
import { Blob as BufferBlob } from "node:buffer";
import { vi } from "vitest";
it("includes the page analysis even if the planner only enumerates one file", () => {
  const prompt = "Build a multi-page site with Home, About and Contact";
  const files = plannedSiteFiles(prompt, ["Home", "About", "/docs/start"], ["index.html"]);
  expect(files).toEqual([
    "index.html",
    "pages/about.html",
    "pages/contact.html",
    "docs/start.html",
  ]);
  expect(
    missingPages(sitePlan(prompt), [
      { path: "index.html" },
      { path: "404.html" },
      { path: "pages/about.html", content: " " },
    ]),
  ).toMatch(/contact/);
  expect(
    missingPages(
      sitePlan(prompt),
      files.map((path) => ({ path })),
    ),
  ).toBeNull();
  expect(missingPages(sitePlan("a three-page site"), [{ path: "index.html" }])).toMatch(
    /1 of at least 3/,
  );
  expect(sitePlan("one-page app with Home and About pages").minimum).toBe(0);
  expect(sitePlan("Remove pages/help.html and pages/news.html").minimum).toBe(0);
});
it("writes a nested site, resolves signed navigation, patches one file and exports the revision", async () => {
  const prompt = "Build 3 pages: index.html, pages/docs/start.html and pages/docs/api/auth.html";
  const page = (link: string, label: string) =>
    '<!doctype html><html><head><title>Guide</title></head><body><a href="' +
    link +
    '">' +
    label +
    "</a></body></html>";
  const { files, errors } = applyEdits(
    [],
    [
      { path: "index.html", content: page("pages/docs/start.html", "Start") },
      { path: "pages/docs/start.html", content: page("api/auth.html", "Sign in") },
      { path: "pages/docs/api/auth.html", content: page("../../../index.html", "Home") },
    ],
  );
  expect(errors).toEqual([]);
  expect(missingPages(sitePlan(prompt), files)).toBeNull();
  expect(runProjectChecks(files, []).ok).toBe(true);
  const saved = Object.fromEntries(files.map((f) => ["/" + f.path, f.content]));
  expect(verifySiteLinks(saved)).toEqual([]);
  expect(pickFile(saved, "/docs/api/auth")).toBe(files[2].content);
  expect(
    rewritePreviewLinks(files[1].content, {
      projectId: "demo",
      userId: "test",
      token: "fixture",
      currentPage: "/pages/docs/start.html",
    }),
  ).toContain("page=docs%2Fapi%2Fauth");
  const edit = applyEdits(files, [{ path: files[1].path, find: "Sign in", replace: "Sign in $&" }]);
  expect(diffFileSets(files, edit.files)).toHaveLength(1);
  expect(edit.files[1].content).toContain("Sign in $&");
  vi.stubGlobal("Blob", BufferBlob);
  try {
    const archive = unzipSync(new Uint8Array(await projectArchive(edit.files).arrayBuffer()));
    for (const f of edit.files) expect(strFromU8(archive[f.path])).toBe(f.content);
  } finally {
    vi.unstubAllGlobals();
  }
});
it.each([
  "../bad",
  "a/../../b",
  "a\\..\\bad",
  "C:/outside",
  "a/%2e%2e/out",
  ".git/config",
  "//outside",
])("refuses unsafe patch and ZIP paths %s", (path) => {
  const file = { path, content: "no" };
  expect(applyEdits([], [file]).errors).toHaveLength(1);
  expect(() => projectArchive([file])).toThrow();
});

it.each(["web", "mobile", "landing"])(
  "parses only the requested routes for a dashboard %s brief",
  (type) => {
    const prompt = dashboardBrief(type, "Build a three-page shop with Home, Cart and Checkout");
    const paths = ["index.html", "pages/cart.html", "pages/checkout.html"];
    const plan = sitePlan(prompt);
    expect(plan).toEqual({ minimum: 3, paths });
    expect(plannedSiteFiles(prompt, [], ["index.html"])).toEqual(paths);
    expect(
      missingPages(
        plan,
        paths.map((path) => ({ path })),
      ),
    ).toBeNull();
    expect(sitePlan(dashboardBrief(type, "Build a multi-page website"))).toEqual({
      minimum: 2,
      paths: [],
    });
  },
);
it("keeps freeform text and embedded requests intact", () => {
  const example = "Build a site.\n\nRequest: preserve this text.";
  expect(requestedContent(example)).toBe(example);
  expect(requestedContent(dashboardBrief("web", example))).toBe(example);
});
