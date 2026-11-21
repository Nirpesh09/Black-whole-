import assert from "node:assert/strict";
import { explainStep } from "./step-explain";

assert.equal(explainStep("Editing src/App.tsx"), "Changing src/App.tsx — only the lines that need it.");
assert.equal(explainStep("→ Run: npm test"), "Running `npm test` to check the result for real.");
assert.equal(explainStep("Zebra"), null);
console.log("step-explain checks passed");
