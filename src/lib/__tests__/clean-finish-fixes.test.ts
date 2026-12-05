import { describe, expect, it } from "vitest";
import { allowedToolsAfterVerification } from "../run-health";
import { auditLocalAssets } from "../project-checks.server";

// ─── Post-verification tool bound ──────────────────────────────────────────
// 2026-12-05 Max live test: the run verified at ~5m29s and then did 36 more
// research calls + 22 file re-reads in the same stream and sat in "Thinking"
// for 5 minutes. The capabilityBlock research mandate has no "stop after
// verification" clause, and the "two empty searches" bound never fires when
// searches return results. The server-side bound (prepareStep activeTools)
// arms only after EXPLICIT verification (run_checks / verify_preview).

const ALL_TOOLS = [
  "update_tasks",
  "reflect_on_run",
  "verify_preview",
  "run_checks",
  "web_search",
  "read_file",
  "write_file",
  "build_website",
];

describe("allowedToolsAfterVerification", () => {
  it("returns null when checks have not passed", () => {
    expect(
      allowedToolsAfterVerification({
        checksOk: null,
        filesWritten: true,
        verifyCalled: true,
        reflectCalled: false,
        verifyPreviewCalled: false,
        availableTools: ALL_TOOLS,
      }),
    ).toBeNull();
    expect(
      allowedToolsAfterVerification({
        checksOk: false,
        filesWritten: true,
        verifyCalled: true,
        reflectCalled: false,
        verifyPreviewCalled: false,
        availableTools: ALL_TOOLS,
      }),
    ).toBeNull();
  });

  it("returns null when nothing was written this invocation", () => {
    expect(
      allowedToolsAfterVerification({
        checksOk: true,
        filesWritten: false,
        verifyCalled: true,
        reflectCalled: false,
        verifyPreviewCalled: false,
        availableTools: ALL_TOOLS,
      }),
    ).toBeNull();
  });

  it("returns null when the model never explicitly verified — autoCheck alone must not arm it", () => {
    // autoCheck sets checksOk after every write; arming on that alone would
    // block legitimate post-build work (e.g. run_command to execute an
    // image-generation script the model just wrote).
    expect(
      allowedToolsAfterVerification({
        checksOk: true,
        filesWritten: true,
        verifyCalled: false,
        reflectCalled: false,
        verifyPreviewCalled: false,
        availableTools: ALL_TOOLS,
      }),
    ).toBeNull();
  });

  it("arms to close-out tools only once verified with files written", () => {
    expect(
      allowedToolsAfterVerification({
        checksOk: true,
        filesWritten: true,
        verifyCalled: true,
        reflectCalled: false,
        verifyPreviewCalled: false,
        availableTools: ALL_TOOLS,
      }),
    ).toEqual(["update_tasks", "reflect_on_run", "verify_preview", "run_checks"]);
  });

  it("drops reflect_on_run once it was already called", () => {
    expect(
      allowedToolsAfterVerification({
        checksOk: true,
        filesWritten: true,
        verifyCalled: true,
        reflectCalled: true,
        verifyPreviewCalled: false,
        availableTools: ALL_TOOLS,
      }),
    ).toEqual(["update_tasks", "verify_preview", "run_checks"]);
  });

  it("drops verify_preview once it was already called", () => {
    expect(
      allowedToolsAfterVerification({
        checksOk: true,
        filesWritten: true,
        verifyCalled: true,
        reflectCalled: false,
        verifyPreviewCalled: true,
        availableTools: ALL_TOOLS,
      }),
    ).toEqual(["update_tasks", "reflect_on_run", "run_checks"]);
  });

  it("keeps update_tasks and run_checks when both one-shot tools are done", () => {
    expect(
      allowedToolsAfterVerification({
        checksOk: true,
        filesWritten: true,
        verifyCalled: true,
        reflectCalled: true,
        verifyPreviewCalled: true,
        availableTools: ALL_TOOLS,
      }),
    ).toEqual(["update_tasks", "run_checks"]);
  });

  it("filters to tools actually present in this attempt's set", () => {
    // The essential-tools subset has no verify_preview / reflect_on_run:
    // the bound must never invent a tool the attempt does not have.
    expect(
      allowedToolsAfterVerification({
        checksOk: true,
        filesWritten: true,
        verifyCalled: true,
        reflectCalled: false,
        verifyPreviewCalled: false,
        availableTools: ["update_tasks", "run_checks", "web_search"],
      }),
    ).toEqual(["update_tasks", "run_checks"]);
  });

  it("never allows web_search, read_file, write_file or build_website", () => {
    const allowed = allowedToolsAfterVerification({
      checksOk: true,
      filesWritten: true,
      verifyCalled: true,
      reflectCalled: false,
      verifyPreviewCalled: false,
      availableTools: ALL_TOOLS,
    });
    expect(allowed).not.toContain("web_search");
    expect(allowed).not.toContain("read_file");
    expect(allowed).not.toContain("write_file");
    expect(allowed).not.toContain("build_website");
  });
});

// ─── auditLocalAssets: absolute /paths ─────────────────────────────────────
// 2026-12-05 Max live test: the hero image was missing while the audit
// passed clean, because its reference was absolute (/assets/hero.png) and
// resolveLocalRef returned null for leading "/". The preview server serves
// the file set at root, so /assets/hero.png IS assets/hero.png in the set
// and a missing one 404s on the preview.

describe("auditLocalAssets absolute paths", () => {
  it("flags an absolute /path whose file is missing", () => {
    const issues = auditLocalAssets([
      {
        path: "index.html",
        content: `<html><body><img src="/assets/hero.png" alt="hero"></body></html>`,
      },
    ]);
    expect(issues.some((i) => i.message.includes("assets/hero.png"))).toBe(true);
  });

  it("passes an absolute /path whose file exists", () => {
    const issues = auditLocalAssets([
      {
        path: "index.html",
        content: `<html><body><img src="/assets/hero.png" alt="hero"></body></html>`,
      },
      { path: "assets/hero.png", content: "PNG bytes" },
    ]);
    expect(issues).toEqual([]);
  });

  it("still flags a missing relative reference", () => {
    const issues = auditLocalAssets([
      {
        path: "index.html",
        content: `<html><body><img src="assets/missing.png"></body></html>`,
      },
    ]);
    expect(issues.some((i) => i.message.includes("assets/missing.png"))).toBe(true);
  });

  it("still passes a relative reference whose file exists", () => {
    const issues = auditLocalAssets([
      {
        path: "index.html",
        content: `<html><body><img src="assets/logo.png"></body></html>`,
      },
      { path: "assets/logo.png", content: "PNG bytes" },
    ]);
    expect(issues).toEqual([]);
  });

  it("resolves an absolute /path from the project root, not the referencing file's directory", () => {
    // pages/about.html referencing /assets/hero.png must resolve to
    // assets/hero.png, not pages/assets/hero.png.
    const issues = auditLocalAssets([
      {
        path: "pages/about.html",
        content: `<html><body><img src="/assets/hero.png"></body></html>`,
      },
      { path: "assets/hero.png", content: "PNG bytes" },
    ]);
    expect(issues).toEqual([]);
  });

  it("ignores a bare / root reference and external / data URIs", () => {
    const issues = auditLocalAssets([
      {
        path: "index.html",
        content: `<html><body><a href="/">home</a><img src="https://example.com/x.png"><img src="data:image/png;base64,AAA"></body></html>`,
      },
    ]);
    expect(issues).toEqual([]);
  });
});
