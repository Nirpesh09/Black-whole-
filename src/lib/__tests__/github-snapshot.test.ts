import { afterEach, describe, expect, it, vi } from "vitest";
import {
  downloadRepoSnapshot,
  githubSourcePath,
  pushGithubSnapshot,
  validateGithubFiles,
} from "../github.server";

const repo = { full_name: "owner/repo", default_branch: "main" };
const files = [
  { path: "src/pages/home.tsx", type: "blob", mode: "100644", sha: "blob1", size: 32 },
  { path: "public/scripts/start.js", type: "blob", mode: "100755", sha: "blob2", size: 20 },
  { path: "public/logo.png", type: "blob", mode: "100644", sha: "binary", size: 100 },
  { path: "src/.env.local", type: "blob", mode: "100644", sha: "secret", size: 10 },
];
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
function api(tree = files, head = "commitA") {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    expect(new URL(url).host).toBe("api.github.com");
    expect(init?.redirect).toBe("error");
    if (url.endsWith("/owner/repo")) return response(repo);
    if (url.endsWith("/git/ref/heads/main")) return response({ object: { sha: head } });
    if (url.endsWith("/git/commits/" + head)) return response({ tree: { sha: "treeA" } });
    if (url.endsWith("/git/trees/treeA?recursive=1")) return response({ tree, truncated: false });
    if (url.endsWith("/git/blobs/blob1"))
      return response({ encoding: "base64", content: btoa("export default function Home() {}") });
    if (url.endsWith("/git/blobs/blob2"))
      return response({ encoding: "base64", content: btoa("console.log('hello')") });
    if (url.endsWith("/git/trees") && method === "POST") {
      const data = JSON.parse(String(init?.body));
      expect(data.base_tree).toBe("treeA");
      expect(data.tree).toEqual([
        { path: "public/scripts/start.js", mode: "100755", type: "blob", content: "updated" },
      ]);
      return response({ sha: "treeB" });
    }
    if (url.endsWith("/git/commits") && method === "POST") {
      expect(JSON.parse(String(init?.body)).parents).toEqual([head]);
      return response({ sha: "commitB" });
    }
    if (url.endsWith("/git/refs/heads/main") && method === "PATCH") {
      expect(JSON.parse(String(init?.body))).toEqual({ sha: "commitB", force: false });
      return response({});
    }
    throw new Error("Unexpected call " + url);
  });
}
afterEach(() => vi.unstubAllGlobals());
describe("Github snapshots", () => {
  it("imports nested source paths, pins immutable blobs and explicitly reports exclusions", async () => {
    const fetch = api();
    vi.stubGlobal("fetch", fetch);
    const result = await downloadRepoSnapshot("fake-key", "owner/repo");
    expect(result.files.map((f) => f.path)).toEqual([
      "src/pages/home.tsx",
      "public/scripts/start.js",
    ]);
    expect(result.skipped).toBe(2);
    expect(result.commit).toBe("commitA");
    expect(fetch.mock.calls.some(([url]) => /secret|binary/.test(String(url)))).toBe(false);
  });
  it("rejects a large tree rather than silently importing only 60 files", async () => {
    const fetch = api(
      Array.from({ length: 251 }, (_, i) => ({
        path: "src/page" + i + ".tsx",
        type: "blob",
        mode: "100644",
        size: 10,
        sha: "id" + i,
      })),
    );
    vi.stubGlobal("fetch", fetch);
    await expect(downloadRepoSnapshot("fake-key", "owner/repo")).rejects.toThrow(
      "No partial project",
    );
    expect(fetch.mock.calls.some(([url]) => String(url).includes("/git/blobs/"))).toBe(false);
  });
  it("rejects secret, workflow, binary, traversal and duplicate paths before a write", () => {
    expect(githubSourcePath("src/.env.local")).toBe(false);
    expect(githubSourcePath(".github/workflows/deploy.yml")).toBe(false);
    expect(githubSourcePath("public/logo.png")).toBe(false);
    for (const path of ["../x.ts", "src/.env.local", ".github/workflows/deploy.yml", "image.png"])
      expect(() => validateGithubFiles([{ path, content: "x" }])).toThrow();
    expect(() =>
      validateGithubFiles([
        { path: "src/a.ts", content: "a" },
        { path: "src/a.ts", content: "b" },
      ]),
    ).toThrow();
  });
  it("atomic push preserves remote-only files and executable mode, never forces ref", async () => {
    const fetch = api();
    vi.stubGlobal("fetch", fetch);
    const result = await pushGithubSnapshot("fake-key", "owner/repo", "commitA", [
      { path: "public/scripts/start.js", content: "updated" },
    ]);
    expect(result.commit).toBe("commitB");
    expect(
      fetch.mock.calls.filter(([, init]) => init?.method && init.method !== "GET"),
    ).toHaveLength(3);
  });
  it("rejects a remote branch change before any write", async () => {
    const fetch = api(files, "commitNew");
    vi.stubGlobal("fetch", fetch);
    await expect(
      pushGithubSnapshot("fake-key", "owner/repo", "commitA", [
        { path: "src/pages/home.tsx", content: "updated" },
      ]),
    ).rejects.toThrow("Pull");
    expect(fetch.mock.calls.some(([, init]) => init?.method && init.method !== "GET")).toBe(false);
  });
});
