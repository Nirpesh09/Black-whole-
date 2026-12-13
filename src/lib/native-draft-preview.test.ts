import { describe, expect, it } from "vitest";
import { canUseNativeDraftFiles, isolateNativeDraftHeaders } from "./native-draft-preview";
import { previewResponseHeaders } from "./preview-links";

describe("native Superagent draft preview", () => {
  it("only uses native files for an unpublished project without a builder snapshot", () => {
    const draft = { published: false, preview_html: null };
    expect(canUseNativeDraftFiles(draft, false)).toBe(true);
    expect(canUseNativeDraftFiles(draft, true)).toBe(false);
    const builderDraft = { ...draft, preview_html: "<h1>Builder</h1>" };
    expect(canUseNativeDraftFiles(builderDraft, false)).toBe(false);
    expect(canUseNativeDraftFiles({ ...draft, published: true }, false)).toBe(false);
    expect(canUseNativeDraftFiles(null, false)).toBe(false);
  });

  it("does not stack a second sandbox on preview headers that already carry one", () => {
    // previewResponseHeaders sandboxes every preview response since the
    // 2026-12-13 stored-XSS fix; the native-draft guard is now idempotent.
    const original = previewResponseHeaders("text/html; charset=utf-8");
    const headers = isolateNativeDraftHeaders(original);
    expect(headers["content-security-policy"]).toBe(
      "frame-ancestors 'self'; sandbox allow-scripts allow-forms allow-modals",
    );
    expect(headers["content-security-policy"].match(/sandbox/g)).toHaveLength(1);
    expect(headers["cache-control"]).toBe("no-store");
    expect(headers["access-control-allow-origin"]).toBe("null");
  });

  it("still adds the sandbox to headers built without one", () => {
    const headers = isolateNativeDraftHeaders({
      "content-security-policy": "frame-ancestors 'self'",
    });
    expect(headers["content-security-policy"]).toBe(
      "frame-ancestors 'self'; sandbox allow-scripts allow-forms allow-modals",
    );
  });
});
