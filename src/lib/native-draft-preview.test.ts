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

  it("adds a sandbox without changing the signed preview's framing and cache headers", () => {
    const original = previewResponseHeaders("text/html; charset=utf-8");
    const headers = isolateNativeDraftHeaders(original);
    expect(headers["content-security-policy"]).toBe(
      "frame-ancestors 'self'; sandbox allow-scripts allow-forms allow-modals",
    );
    expect(headers["cache-control"]).toBe("no-store");
    expect(headers["access-control-allow-origin"]).toBe("null");
    expect(original["content-security-policy"]).toBe("frame-ancestors 'self'");
  });
});
