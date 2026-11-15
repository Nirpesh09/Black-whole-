// ---------------------------------------------------------------------------
// scan-secrets — pre-commit secret scan (dependency-free Node).
//
// Run before every push:
//
//   npm run scan-secrets
//
// It scans the files git would commit (tracked + untracked, honouring
// .gitignore) for common secret shapes and fails (exit 1) on any hit, so a
// real key can never slip into a commit the way .env once did (see AUDIT.md
// 1.2 — the .env blob sat in history because nothing checked it). Findings
// print as file:line with the match masked to its first 4 characters —
// never paste a full secret into a terminal log.
//
// What it looks for:
//   - private keys (PEM / OpenSSH)
//   - Supabase service-role JWTs (a JWT whose payload says role=service_role;
//     plain anon/publishable JWTs are NOT flagged — they are public by design)
//   - provider keys: OpenAI/Anthropic/Stripe/Razorpay/GitHub/Slack/AWS shapes
//   - long token-like values assigned to a secret-named variable
//
// What it deliberately does NOT do:
//   - scan gitignored files (.env, node_modules) or lockfiles — they cannot
//     be committed, and lockfile hashes would only add noise
//   - rewrite git history: if it finds a secret that is already committed,
//     rotate the secret and remove the file in a new commit; history rewrites
//     are a separate, deliberate operation
//
// To scan a specific path instead of the whole tree:
//   node scripts/scan-secrets.mjs src/lib/foo.ts
// ---------------------------------------------------------------------------
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const ROOT = process.cwd();

// Files that can never be committed (or only add noise) are skipped.
const EXCLUDED_DIRS = new Set([".git", "node_modules", "dist", "build", "coverage", ".next"]);
const EXCLUDED_FILES = new Set([
  "package-lock.json",
  "bun.lock",
  "yarn.lock",
  "pnpm-lock.yaml",
  "scripts/scan-secrets.mjs", // this file holds the patterns, not secrets
]);
const EXCLUDED_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".ico", ".pdf", ".zip",
  ".gz", ".woff", ".woff2", ".ttf", ".otf", ".mp3", ".mp4", ".mov", ".webm",
]);

// A PEM private-key header, including the RSA/EC/OpenSSH/PGP variants.
// (This file is excluded from its own scan, so the literal below is safe.)
const CHECKS = [
  {
    name: "private-key",
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/,
  },
  {
    name: "openai-key",
    pattern: /sk-(?:ant|proj|live)-[A-Za-z0-9_-]{10,}|sk-[A-Za-z0-9]{20,}/,
  },
  { name: "stripe-live-key", pattern: /sk_live_[A-Za-z0-9]{16,}|rk_live_[A-Za-z0-9]{16,}/ },
  { name: "razorpay-live-key", pattern: /rzp_live_[A-Za-z0-9]{14}/ },
  {
    name: "github-token",
    pattern: /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/,
  },
  { name: "aws-access-key", pattern: /AKIA[0-9A-Z]{16}/ },
  { name: "slack-token", pattern: /xox[baprs]-[A-Za-z0-9-]{10,}/ },
  {
    name: "assigned-secret",
    // api_key / secret / token / password assigned a long token-like value.
    pattern: /(?:api[_-]?key|secret|token|password|passwd)\s*[:=]\s*['"][A-Za-z0-9\-_/+=]{20,}['"]/i,
  },
];

// A JWT is only a finding when its payload claims the service role — anon
// keys and session tokens are public / short-lived by design.
const JWT_RE = /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;

function isServiceRoleJwt(token) {
  try {
    const payload = token.split(".")[1] ?? "";
    const json = Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    return json.includes('"role":"service_role"') || json.includes('"role": "service_role"');
  } catch {
    return false;
  }
}

function listFiles() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  if (args.length > 0) return args.flatMap((p) => expandPath(resolve(p)));
  try {
    const out = execSync("git ls-files --cached --others --exclude-standard", {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out.split("\n").filter(Boolean).map((p) => resolve(p));
  } catch {
    return expandPath(ROOT); // not a git checkout: walk the tree instead
  }
}

function expandPath(p) {
  let st;
  try {
    st = statSync(p);
  } catch {
    return [];
  }
  if (st.isFile()) return [p];
  if (!st.isDirectory()) return [];
  const out = [];
  for (const entry of readdirSync(p)) {
    if (EXCLUDED_DIRS.has(entry)) continue;
    out.push(...expandPath(join(p, entry)));
  }
  return out;
}

function scannable(file) {
  const base = file.split(/[\\/]/).pop() ?? "";
  if (EXCLUDED_FILES.has(base)) return false;
  if (base.startsWith(".env") && base !== ".env.example") return false;
  const dot = base.lastIndexOf(".");
  if (dot >= 0 && EXCLUDED_EXTS.has(base.slice(dot).toLowerCase())) return false;
  return true;
}

function mask(match) {
  return `${match.slice(0, 4)}…`;
}

let findings = 0;
for (const file of listFiles()) {
  if (!scannable(file)) continue;
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue; // unreadable / binary — not a text secret carrier
  }
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    for (const { name, pattern } of CHECKS) {
      const m = line.match(pattern);
      if (m) {
        findings += 1;
        console.error(`${relative(ROOT, file)}:${i + 1}: ${name} ${mask(m[0])}`);
      }
    }
    for (const m of line.matchAll(JWT_RE)) {
      if (isServiceRoleJwt(m[0])) {
        findings += 1;
        console.error(`${relative(ROOT, file)}:${i + 1}: supabase-service-role-jwt ${mask(m[0])}`);
      }
    }
  });
}

if (findings > 0) {
  console.error(
    `\nscan-secrets: ${findings} possible secret(s) found. Rotate any real secret, ` +
      `remove it from the file, and re-run before pushing.`,
  );
  process.exit(1);
}
console.log("scan-secrets: clean");
