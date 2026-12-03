import { describe, expect, it } from "vitest";
import {
  WORKSHOP_FILES,
  addSundayClass,
  renameWorkshop,
  workshopDocument,
} from "../workshop-example";

function readPage(source: string) {
  return new DOMParser().parseFromString(source, "text/html");
}

describe("public studio export", () => {
  it("ships both schedules before the filter runs and embeds the editable assets for offline use", () => {
    const page = readPage(workshopDocument(WORKSHOP_FILES));
    expect(page.querySelectorAll("main section:not([hidden]) li")).toHaveLength(4);
    expect(page.querySelector("#filters")?.hasAttribute("hidden")).toBe(true);
    expect(page.querySelector("script[src], link[rel=stylesheet]")).toBeNull();
    expect(page.querySelector("script")?.textContent).toContain(WORKSHOP_FILES["app.js"].trim());
    expect(page.querySelector("style")?.textContent).toContain(WORKSHOP_FILES["styles.css"].trim());
  });

  it("preserves edits and applies a Sunday class only once", () => {
    const name = "Summer <clay> & $&";
    const renamed = renameWorkshop(WORKSHOP_FILES["index.html"], name);
    const once = addSundayClass(renamed);
    expect(addSundayClass(once)).toBe(once);
    const files = { ...WORKSHOP_FILES, "index.html": once, "styles.css": "h1 { color: coral; }" };
    const page = readPage(workshopDocument(files));
    expect(page.title).toBe(name);
    expect(page.querySelector("h1")?.textContent).toBe(name);
    expect(page.querySelector("clay")).toBeNull();
    expect(page.querySelectorAll("#saturday li")).toHaveLength(2);
    expect(page.querySelectorAll("#sunday li")).toHaveLength(3);
    expect(page.querySelector("#sunday-evening")?.textContent).toContain("Surface decoration");
    expect(page.querySelector("style")?.textContent).toBe(files["styles.css"]);
  });

  it("leaves hand-written markup alone when a guided edit no longer has a target", () => {
    const other = "<!doctype html><title>Other</title><main>New project</main>";
    expect(addSundayClass(other)).toBe(other);
    expect(renameWorkshop(other, "Changed")).toBe(other);
    expect(workshopDocument({ ...WORKSHOP_FILES, "index.html": other })).toBe(other);
  });
});
