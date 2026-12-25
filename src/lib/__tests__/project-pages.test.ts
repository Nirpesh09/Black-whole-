import { describe, expect, it } from "vitest";
import {
  projectPages,
  projectPageRoute,
  previewRouteUrl,
  usesFrameworkProject,
} from "../project-pages";
import { cleanPreviewPage, rewritePreviewLinks } from "../preview-links";
import { sitePlan, missingPages } from "../site-page-plan";
import { pickFile } from "../site-platform.server";
import { syncWorkspace, projectRoot } from "../agent-sandbox.server";

describe("real route inventory", () => {
  const source = [
    { path: "index.html", content: "<title>Home</title>" },
    { path: "pages/home.html", content: "<title>Home area</title>" },
    { path: "pages/auth.html", content: "<title>Sign in</title>" },
    { path: "pages/docs/start/index.html", content: "<title>Start</title>" },
    { path: "pages/not-built.html", content: "" },
    { path: "404.html", content: "<title>Error</title>" },
    { path: "site.json", content: '{"routes":[{"path":"/fake"}]}' },
    { path: "css/styles.css", content: "body{}" },
  ];
  it("lists only real populated HTML routes including nested directory indexes", () => {
    expect(projectPages(source).map(({ route }) => route)).toEqual([
      "/",
      "/auth",
      "/docs/start",
      "/home",
    ]);
    expect(projectPageRoute("pages/docs/start/index.html")).toBe("/docs/start");
    expect(cleanPreviewPage("/pages/docs/start/index.html")).toBe("docs/start");
    expect(projectPageRoute("../outside.html")).toBeNull();
  });
  it("resolves these routes against the actual serving candidate lookup", () => {
    const files = Object.fromEntries(source.map((f) => ["/" + f.path, f.content]));
    for (const p of projectPages(source))
      expect(pickFile(files, p.route)).toBe(files["/" + p.file]);
    expect(
      rewritePreviewLinks('<a href="/pages/docs/start/index.html">Start</a>', {
        projectId: "sample",
        userId: "user",
        token: "fixture",
        currentPage: "/index.html",
      }),
    ).toContain("page=docs%2Fstart");
  });
  it("keeps the same selected signed preview URL and xray flag across page changes", () => {
    const src = "/api/preview/project?u=user&t=fixture&xray=1&page=old";
    const next = previewRouteUrl(src, "/docs/start");
    expect(next).toBe("/api/preview/project?u=user&t=fixture&xray=1&page=docs%2Fstart");
    expect(previewRouteUrl(next, "/")).toBe("/api/preview/project?u=user&t=fixture&xray=1");
  });
  it("counts a duplicated alias once, preferring the real server's root page", () => {
    const pages = projectPages([
      ...source,
      { path: "auth.html", content: "<title>Root auth</title>" },
    ]);
    expect(pages.filter((p) => p.route === "/auth")).toEqual([
      { route: "/auth", file: "auth.html", title: "Root auth" },
    ]);
  });
  it("enforces explicit slash routes and accepts actual directory indexes as equivalents", () => {
    const plan = sitePlan("Create routes /, /home, /auth and /docs/start pages");
    expect(plan.paths).toEqual([
      "index.html",
      "pages/home.html",
      "pages/auth.html",
      "pages/docs/start.html",
    ]);
    expect(missingPages(plan, source)).toBeNull();
    expect(
      missingPages(
        plan,
        source.filter((f) => !f.path.includes("auth")),
      ),
    ).toContain("pages/auth.html");
    expect(sitePlan("Add /auth page").minimum).toBe(1);
  });
});
describe("nested project workspace", () => {
  it("creates all parent directories before writing source, once per sync", async () => {
    const dirs = new Set<string>();
    const written: string[] = [];
    const sandbox = {
      files: {
        makeDir: async (dir: string) => {
          if (dirs.has(dir)) throw new Error("exists");
          dirs.add(dir);
        },
        exists: async (dir: string) => dirs.has(dir),
        write: async (file: string) => {
          expect(dirs.has(file.substring(0, file.lastIndexOf("/")))).toBe(true);
          written.push(file);
        },
      },
    };
    await syncWorkspace(sandbox as never, [
      { path: "pages/auth/index.html", content: "one" },
      { path: "pages/auth/style.css", content: "two" },
    ]);
    expect(written).toEqual([
      projectRoot() + "/pages/auth/index.html",
      projectRoot() + "/pages/auth/style.css",
    ]);
  });
});

it("does not treat a framework or imported SPA as a static HTML project", () => {
  expect(
    usesFrameworkProject([
      { path: "package.json", content: '{"dependencies":{"react":"19","react-router":"7"}}' },
    ]),
  ).toBe(true);
  expect(
    usesFrameworkProject([
      { path: "package.json", content: '{"devDependencies":{"typescript":"5"}}' },
    ]),
  ).toBe(false);
});
