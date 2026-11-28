// Compare lint diagnostics on changed source files with the same file at BASE.
// ESLint already includes eslint-plugin-prettier, so formatting is included.
// Never exempt an entire legacy file; new files have an empty baseline.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { ESLint } from "eslint";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
let base = process.env.CI_BASE || "HEAD~1";
try {
  git("rev-parse", "--verify", base + "^{commit}");
} catch {
  base = "HEAD~1";
}
const files = git("diff", "--name-only", "--diff-filter=ACMRT", "-z", base, "HEAD")
  .split("\0")
  .filter((file) => /^src\/.*\.(?:ts|tsx)$/.test(file));
const eslint = new ESLint();
const fingerprint = (m) => JSON.stringify([m.ruleId, m.severity, m.message, !!m.fatal]);
let violations = 0;
for (const file of files) {
  let previous = null;
  try {
    previous = git("show", base + ":" + file);
  } catch {
    // New file (or renamed file): no inherited debt.
  }
  const counts = new Map();
  if (previous !== null) {
    const [old] = await eslint.lintText(previous, { filePath: file });
    for (const m of old?.messages ?? []) {
      const key = fingerprint(m);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  const [current] = await eslint.lintText(readFileSync(file, "utf8"), { filePath: file });
  for (const m of current?.messages ?? []) {
    const key = fingerprint(m);
    const remaining = counts.get(key) ?? 0;
    if (remaining > 0 && !m.fatal) {
      counts.set(key, remaining - 1);
    } else {
      console.error(file + ":" + m.line + ":" + m.column + " " + (m.ruleId ?? "parse") + " " + m.message);
      violations++;
    }
  }
}
console.log("Compared " + files.length + " changed source files; " + violations + " new diagnostics.");
if (violations) process.exitCode = 1;
