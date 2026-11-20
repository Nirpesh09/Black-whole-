import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { explainStep } from "./step-explain";

describe("explainStep", () => {
  it("explains editing a file", () => {
    assert.equal(explainStep("Editing src/App.tsx"), "Changing src/App.tsx — only the lines that need it.");
  });
  it("explains a command with timeline arrow prefix", () => {
    assert.equal(explainStep("→ Run: npm test"), "Running `npm test` to check the result for real.");
  });
  it("returns null for unknown labels", () => {
    assert.equal(explainStep("Zebra"), null);
  });
});
