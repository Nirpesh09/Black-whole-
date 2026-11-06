import { strict as assert } from "node:assert";
import { auditProjectFiles, maskSecrets } from "./agent-security-audit";

const stripeKey = ["sk", "live", "51HxYzAbCdEfGhIjKlMnOp"].join("_");

const { findings, filesScanned } = auditProjectFiles([
  { path: "index.html", content: `<a href="https://x.dev" target="_blank">x</a>\n<script>el.innerHTML = userText;</script>` },
  { path: "src/pay.js", content: `const key = "${stripeKey}";\nfetch("/charge")` },
  { path: "src/safe.js", content: `el.textContent = text;\n<a target="_blank" rel="noopener">ok</a>` },
  { path: "src/clean.js", content: `el.innerHTML = DOMPurify.sanitize(html);` },
  { path: "src/db.server.ts", content: `const admin = process.env.SUPABASE_SERVICE_ROLE_KEY;` },
  { path: "logo.png", content: "binary" },
]);

assert.equal(filesScanned, 5, "images are skipped");
const rules = findings.map((f) => `${f.rule}@${f.file}:${f.line}`);
assert.ok(rules.includes("secret-key@src/pay.js:1"), "a hardcoded live key is found");
assert.ok(rules.includes("html-injection@index.html:2"), "raw innerHTML is found");
assert.ok(rules.includes("blank-target@index.html:1"), "unsafe new-tab link is found");
assert.ok(!rules.some((r) => r.includes("src/safe.js")), "safe code produces no findings");
assert.ok(!rules.some((r) => r.includes("src/clean.js")), "sanitized HTML is not flagged");
assert.ok(!rules.some((r) => r.includes("db.server.ts")), "server-only admin access is allowed");
assert.equal(findings[0].severity, "high", "high severity comes first");

// Secrets never appear in the report.
const leaked = findings.find((f) => f.rule === "secret-key");
assert.ok(leaked && !leaked.excerpt.includes("51HxYzAbCdEfGhIjKlMnOp"));
assert.equal(maskSecrets(`k=${stripeKey}`), "k=sk_live_••••");

console.log("agent-security-audit: real findings with file:line, safe code clean, secrets masked");
