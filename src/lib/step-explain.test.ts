import { describe, expect, it } from "vitest";
import { explainStep } from "./step-explain";

describe("explainStep", () => {
  it("explains editing a file", () => {
    expect(explainStep("Editing src/App.tsx")).toBe("Changing src/App.tsx — only the lines that need it.");
  });
  it("explains a command with timeline arrow prefix", () => {
    expect(explainStep("→ Run: npm test")).toBe("Running `npm test` to check the result for real.");
  });
  it("returns null for unknown labels", () => {
    expect(explainStep("Zebra")).toBeNull();
  });
});
