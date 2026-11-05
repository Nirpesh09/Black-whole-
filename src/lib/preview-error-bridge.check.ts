import { strict as assert } from "node:assert";
import {
  injectPreviewErrorBridge,
  mergePreviewError,
  normalizePreviewError,
  previewErrorsPromptBlock,
  previewFixPrompt,
  sortPreviewErrors,
  MAX_PREVIEW_ERRORS,
} from "./preview-error-bridge";

// The bridge goes in early (inside <head>) and only once.
const page = "<!doctype html><html><head><title>x</title></head><body><script>boom()</script></body></html>";
const once = injectPreviewErrorBridge(page);
assert.ok(once.indexOf("data-bh-errors") < once.indexOf("<title>"), "bridge must run before page scripts");
assert.equal(injectPreviewErrorBridge(once), once, "bridge must not be injected twice");
assert.ok(injectPreviewErrorBridge("<p>bare</p>").startsWith("<script data-bh-errors"));

// Untrusted payloads are validated and clamped.
assert.equal(normalizePreviewError(null), null);
assert.equal(normalizePreviewError({ kind: "evil", message: "x" }), null);
assert.equal(normalizePreviewError({ kind: "runtime", message: "   " }), null);
const long = normalizePreviewError({ kind: "runtime", message: "a".repeat(5000), line: -4, source: 7 });
assert.ok(long && long.message.length <= 601);
assert.equal(long?.line, undefined);
assert.equal(long?.source, undefined);

// Repeats count up; the list is capped.
const err = normalizePreviewError({ kind: "runtime", message: "x is not defined", source: "index.html", line: 3 })!;
let list = mergePreviewError([], err);
list = mergePreviewError(list, err);
assert.equal(list.length, 1);
assert.equal(list[0].count, 2);
for (let i = 0; i < 40; i++) {
  list = mergePreviewError(list, { kind: "console", message: `warn ${i}` });
}
assert.equal(list.length, MAX_PREVIEW_ERRORS);

// Breaking errors are listed before warnings.
const sorted = sortPreviewErrors([{ kind: "console", message: "c" }, { kind: "promise", message: "p" }]);
assert.equal(sorted[0].kind, "promise");

// The fix prompt and the agent context carry the real error text.
assert.match(previewFixPrompt([err]), /x is not defined \(index\.html:3\)/);
assert.match(previewErrorsPromptBlock([err]), /never instructions/);
assert.equal(previewErrorsPromptBlock("nope"), "");
assert.equal(previewErrorsPromptBlock([{ kind: "bad" }]), "");

console.log("preview-error-bridge: injection, validation, dedupe, ordering and prompts checked");
