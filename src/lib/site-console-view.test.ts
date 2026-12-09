import { describe, expect, it } from "vitest";
import { siteConsoleViewAction, workspaceInitialPane } from "./site-console-view";

describe("site console view action", () => {
  const liveUrl = "https://example.test/s/example/";

  it("opens the authenticated workspace preview for an unpublished draft", () => {
    const draft = siteConsoleViewAction(false, liveUrl);
    expect(draft).toEqual({
      kind: "draft",
      to: "/workspace/$projectId",
      search: { pane: "preview" },
    });
    expect(siteConsoleViewAction(null, liveUrl)).toEqual(draft);
    expect(draft.kind === "draft" && workspaceInitialPane(draft.search.pane)).toBe("preview");
  });

  it("preserves the existing public URL for published sites", () => {
    expect(siteConsoleViewAction(true, liveUrl)).toEqual({ kind: "live", href: liveUrl });
  });

  it("leaves the regular workspace chat-first unless preview was requested", () => {
    expect(workspaceInitialPane(undefined)).toBeUndefined();
    expect(workspaceInitialPane("code")).toBeUndefined();
    expect(workspaceInitialPane(true)).toBeUndefined();
  });
});
