import { describe, expect, it } from "vitest";
import { findReferences } from "../project-map.server";

describe("findReferences treats the symbol as plain text", () => {
  it("does not stall on a pattern-shaped symbol and a long line", () => {
    const files = [{ path: "a.js", content: `(.+)+ ${"!".repeat(50_000)}\nconst total = 1;` }];
    const started = Date.now();
    const r = findReferences(files, "(.+)+");
    expect(Date.now() - started).toBeLessThan(1000);
    expect(r.references.every((ref) => ref.path === "a.js")).toBe(true);
  });

  it("still finds a definition and its uses", () => {
    const files = [{ path: "a.js", content: "const total = 1;\nconsole.log(total);" }];
    const r = findReferences(files, "total");
    expect(r.references.map((x) => [x.line, x.definition])).toEqual([
      [1, true],
      [2, false],
    ]);
  });
});
