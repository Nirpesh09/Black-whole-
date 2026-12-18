// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { builderPlan } from "../builder-access";
import { builderMemory } from "../agent-learning";
import { changedPaths, requestsEdit, savedPaths } from "../build-evidence";
import { runProjectChecks } from "../project-checks.server";
import { setupCommands, validSandboxFiles } from "../agent-toolchains";
import { assertCommandAllowed } from "../terminal-policy";
import { bundleGameEngine, gameDocument } from "../game-document";
import {
  controlComputer,
  openComputer,
  hbCloseSession,
  hbBrowserAct,
} from "../hyperbrowser.server";

describe("builder entitlements", () => {
  for (const plan of ["pro", "premium", "ultra"]) {
    it("recognizes active and legacy " + plan + " grants", () => {
      expect(builderPlan({ plan, status: "active", current_period_end: null })).toBe(plan);
      expect(builderPlan({ plan: "free", status: plan })).toBe(plan);
    });
  }
  it("fails closed on missing, invalid and expired plans", () => {
    for (const status of ["cancelled", "past_due", "trialing", "free"])
      expect(builderPlan({ plan: "pro", status })).toBe("free");
    for (const current_period_end of ["invalid", "2020-01-01"])
      expect(builderPlan({ plan: "pro", status: "active", current_period_end })).toBe("free");
    expect(builderPlan(null)).toBe("free");
  });
});
describe("edit evidence", () => {
  it("distinguishes actionable follow ups and advice", () => {
    for (const prompt of [
      "Please change that to blue",
      "fix login",
      "Can you add a second page?",
      "Build a 3D game",
    ])
      expect(requestsEdit(prompt)).toBe(true);
    for (const prompt of [
      "Can I change it?",
      "How do I edit?",
      "Do not change anything",
      "Please remember my color",
      "Plan a new store",
    ])
      expect(requestsEdit(prompt)).toBe(false);
  });
  it("rejects inventory, inputs, failures and identical content", () => {
    expect(savedPaths("write_file", { path: "attempt.py" })).toEqual([]);
    expect(savedPaths("write_file", { path: "same.py", written: true, changed: false })).toEqual(
      [],
    );
    expect(savedPaths("apply_patch", { applied: false, diffs: [{ path: "wrong.ts" }] })).toEqual(
      [],
    );
    expect(savedPaths("build_website", { projectFiles: [{ path: "existing.html" }] })).toEqual([]);
    expect(changedPaths([null, {}, { path: "x", status: "unchanged" }])).toEqual([]);
    expect(
      savedPaths("apply_patch", { applied: true, diffs: [{ path: "a.ts" }, { path: "b.ts" }] }),
    ).toEqual(["a.ts", "b.ts"]);
    expect(savedPaths("write_file", { path: "game.js", written: true })).toEqual(["game.js"]);
  });
  it("separates preferences and refuses wildcard-only forget commands", () => {
    const studio = builderMemory(false),
      game = builderMemory(true);
    expect(studio.store("[game] hi")).toBe("[studio] [game] hi");
    expect(game.read(game.store("touch controls"))).toBe("touch controls");
    expect(game.match("**_%")).toBeNull();
    expect(studio.match("keyboard")).toBe("[studio] %keyboard%");
  });
});
describe("3D game runtime", () => {
  const source =
    '<html><head><title>Test</title><link rel="stylesheet" href="styles.css"><script type="importmap">{"imports":{"three":"/vendor/three/three.module.js"}}</script></head><body><script type="module" src="game.js"></script></body></html>';
  const files = [
    { path: "index.html", content: source },
    { path: "styles.css", content: "body{}" },
    { path: "game.js", content: 'import * as THREE from "three"; new THREE.Scene()' },
  ];
  it("checks a local multi-file game without forcing npm, and rejects broken games", () => {
    expect(runProjectChecks(files).issues.filter((i) => i.severity === "error")).toEqual([]);
    expect(runProjectChecks(files.slice(0, 2)).issues.some((i) => i.severity === "error")).toBe(
      true,
    );
    expect(runProjectChecks(files.slice(1)).issues.some((i) => i.message.includes("three"))).toBe(
      true,
    );
    expect(
      runProjectChecks([
        { path: "index.html", content: source.replace('"imports"', "bad") },
      ]).issues.some((i) => i.message.includes("Invalid JSON")),
    ).toBe(true);
  });
  it("preserves legacy games and escapes inline delimiters", async () => {
    expect(await gameDocument("<canvas></canvas>")).toBe("<canvas></canvas>");
    const script = bundleGameEngine(
      "export * from './three.core.min.js'",
      'export default "</script>"',
    );
    expect(script.match(/<\/script>/g)).toHaveLength(1);
    expect(script).toContain("createObjectURL");
  });
});
describe("toolchain and sandbox boundaries", () => {
  it("checks all setup commands against both shell policies", () => {
    for (const command of Object.values(setupCommands)) {
      assertCommandAllowed(command);
      assertCommandAllowed(command, "superagent");
    }
  });
  it("rejects traversal, ambiguous paths and oversized uploads", () => {
    const f = (path: string) => ({ path, content: "hello" });
    expect(validSandboxFiles([f("/src/app.ts"), f("main.py")])).toBe(true);
    for (const path of ["../outside", "abc/../def", "/", "//root", "bad\\x", "a\0b"])
      expect(validSandboxFiles([f(path)])).toBe(false);
    expect(validSandboxFiles([f("/src/a"), f("src/a")])).toBe(false);
    expect(validSandboxFiles(Array(81).fill(f("app.ts")))).toBe(false);
  });
});
describe("computer handoff with simulated HyperBrowser responses", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it("shares a session, excludes stale controls, pauses agent actions and stops", async () => {
    vi.stubEnv("HYPERBROWSER_API_KEY", "test");
    const http = vi.fn(async () =>
      Response.json({
        id: "browser",
        liveUrl: "https://app.hyperbrowser.ai/live?token=test",
        wsEndpoint: "private",
        status: "active",
      }),
    );
    vi.stubGlobal("fetch", http);
    const [a, b] = await Promise.all([openComputer("u"), openComputer("u")]);
    expect(http).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    expect(a).not.toHaveProperty("wsEndpoint");
    await expect(controlComputer("other", a.sessionId, true)).rejects.toThrow();
    await controlComputer("u", a.sessionId, true);
    expect(await hbBrowserAct("u", "click", { element: 1 })).toMatchObject({
      ok: false,
      error: "User has taken control of the browser.",
    });
    expect((await openComputer("u")).takeover).toBe(true);
    expect((await controlComputer("u", a.sessionId, false)).takeover).toBe(false);
    await hbCloseSession("u", a.sessionId);
    await expect(controlComputer("u", a.sessionId, true)).rejects.toThrow();
  });
  it("never embeds an untrusted URL", async () => {
    vi.stubEnv("HYPERBROWSER_API_KEY", "test");
    vi.stubGlobal("fetch", async () =>
      Response.json({
        id: "browser",
        liveUrl: "https://other.example/live?token=x",
        wsEndpoint: "private",
      }),
    );
    await expect(openComputer("other")).rejects.toThrow("unavailable");
  });
});

import { projectSource } from "../project-source.server";
it("loads a full revision across pages, keeps the newest duplicate and stops on read failures", async () => {
  const record = (path: string, content = "test") => ({
    parts: { project_file: { path, content, file_set_id: "set" } },
  });
  const rows = [
    record("first.py", "latest"),
    ...Array.from({ length: 199 }, (_, i) => record(i + ".ts")),
    record("first.py", "old"),
    record("last.html"),
  ];
  const query = {
    from() {
      return this;
    },
    select() {
      return this;
    },
    eq() {
      return this;
    },
    order() {
      return this;
    },
    not() {
      return this;
    },
    limit: async () => ({ data: rows.slice(0, 1) }),
    range: vi.fn(async (start: number, end: number) => ({
      data: rows.slice(start, end + 1),
      error: null as string | null,
    })),
  };
  const files = await projectSource(query as never, "project");
  expect(files).toHaveLength(201);
  expect(files[0]).toEqual({ path: "first.py", content: "latest" });
  expect(files.at(-1)?.path).toEqual("last.html");
  query.range.mockResolvedValueOnce({ data: [], error: "offline" });
  await expect(projectSource(query as never, "project")).rejects.toThrow("complete file set");
});
