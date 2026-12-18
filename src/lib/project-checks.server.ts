import {THREE_VENDOR_PATH} from "./game-mode";
import { parse } from "@babel/parser";

/**
 * Honest in-app checks. This is NOT a shell and never pretends to be one:
 * the app runs on an edge runtime with no operating system, so no command can
 * be executed. What runs here is real static analysis of the real generated
 * files — a real parser, real errors, real line numbers.
 */

export type CheckIssue = {
  path: string;
  line: number | null;
  message: string;
  severity: "error" | "warning";
};

export type CheckReport = {
  ok: boolean;
  filesChecked: number;
  durationMs: number;
  issues: CheckIssue[];
  /** Commands that were requested but cannot run here. */
  rejected: { command: string; reason: string }[];
};

/** Commands refused outright — rejected before anything else happens. */
const DENY = [
  /\brm\s+-rf?\b/i,
  /\bmkfs\b/i,
  /\bdd\s+if=/i,
  /\bshutdown\b|\breboot\b/i,
  /\bcurl\b[^|]*\|\s*(ba)?sh/i,
  /\bwget\b[^|]*\|\s*(ba)?sh/i,
  /\bchmod\s+777\b/i,
  /\bsudo\b/i,
  /\bssh\b|\bscp\b/i,
  /\bgit\s+push\s+--force\b/i,
  /:\(\)\{.*\};:/,
  /\benv\b|\bprintenv\b/i,
  /process\.env/i,
];

export function denyReason(command: string): string | null {
  for (const rule of DENY) {
    if (rule.test(command)) return `Refused: "${command.slice(0, 80)}" matches a blocked pattern.`;
  }
  return null;
}

const JS_EXT = /\.(m?[jt]sx?)$/i;

function checkScript(path: string, code: string): CheckIssue[] {
  try {
    parse(code, {
      sourceType: "module",
      errorRecovery: false,
      plugins: ["jsx", "typescript"],
    });
    return [];
  } catch (err) {
    const e = err as { message?: string; loc?: { line?: number } };
    return [
      {
        path,
        line: e.loc?.line ?? null,
        message: e.message ?? "Could not parse this file.",
        severity: "error",
      },
    ];
  }
}

function checkHtml(path: string, html: string): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const voids = new Set([
    "area",
    "base",
    "br",
    "col",
    "embed",
    "hr",
    "img",
    "input",
    "link",
    "meta",
    "source",
    "track",
    "wbr",
  ]);
  const stack: { tag: string; line: number }[] = [];
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(html))) {
    const tag = m[1].toLowerCase();
    const selfClosing = m[2] === "/" || voids.has(tag);
    if (selfClosing) continue;
    const line = html.slice(0, m.index).split("\n").length;
    if (m[0].startsWith("</")) {
      const open = stack.pop();
      if (!open)
        issues.push({
          path,
          line,
          message: `Closing </${tag}> has no opening tag.`,
          severity: "error",
        });
      else if (open.tag !== tag)
        issues.push({
          path,
          line,
          message: `Expected </${open.tag}> (opened on line ${open.line}) but found </${tag}>.`,
          severity: "error",
        });
    } else {
      stack.push({ tag, line });
    }
  }
  for (const open of stack)
    issues.push({
      path,
      line: open.line,
      message: `<${open.tag}> is never closed.`,
      severity: "error",
    });

  // Real inline <script> bodies get the same real parser treatment.
  const scriptRe = /<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let s: RegExpExecArray | null;
  while ((s = scriptRe.exec(html))) {
    const body = s[1];
    if(/\btype\s*=\s*["'](?:importmap|application\/(?:ld\+)?json)["']/i.test(s[0].split(">")[0])){
      try{JSON.parse(body)}catch{issues.push({path,line:null,severity:"error",message:"Invalid JSON in script block."})}
      continue;
    }
    if (body.trim()) issues.push(...checkScript(`${path} (inline script)`, body));
  }

  if (!/<title\b/i.test(html))
    issues.push({
      path,
      line: null,
      message: "No <title> — bad for search results.",
      severity: "warning",
    });
  if (!/name=["']viewport["']/i.test(html))
    issues.push({
      path,
      line: null,
      message: "No viewport meta tag — the page will not scale on phones.",
      severity: "warning",
    });

  return issues;
}

const NODE_BUILTINS = new Set([
  "assert",
  "buffer",
  "child_process",
  "cluster",
  "console",
  "constants",
  "crypto",
  "dgram",
  "dns",
  "domain",
  "events",
  "fs",
  "http",
  "http2",
  "https",
  "inspector",
  "module",
  "net",
  "os",
  "path",
  "perf_hooks",
  "process",
  "punycode",
  "querystring",
  "readline",
  "repl",
  "stream",
  "string_decoder",
  "timers",
  "tls",
  "trace_events",
  "tty",
  "url",
  "util",
  "v8",
  "vm",
  "worker_threads",
  "zlib",
  "node:test",
]);

/** The first segment of a bare import: "@scope/pkg/sub" -> "@scope/pkg". */
function pkgOf(specifier: string): string {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

/** Flag imports of packages that package.json does not declare. */
function auditDependencies(files: { path: string; content: string }[]): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const pkgFile = files.find((f) => /(^|\/)package\.json$/i.test(f.path));
  const declared = new Set<string>();
  // Game modules resolve the platform engine from the entry import map.
  // A bare import without that map (or a subpath) still needs a dependency.
  const engineMapped = files.some(f=>/^(?:\.\/|\/)?index\.html$/i.test(f.path) &&
    [...f.content.matchAll(/<script\b[^>]*\btype\s*=\s*["']importmap["'][^>]*>([\s\S]*?)<\/script>/gi)].some(m=>{
      try{return JSON.parse(m[1])?.imports?.three===THREE_VENDOR_PATH}catch{return false}
    }));
  if (pkgFile) {
    try {
      const pkg = JSON.parse(pkgFile.content) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        peerDependencies?: Record<string, string>;
      };
      for (const key of ["dependencies", "devDependencies", "peerDependencies"])
        for (const name of Object.keys(pkg[key as keyof typeof pkg] ?? {})) declared.add(name);
    } catch {
      // invalid package.json already reported by the JSON check
    }
  }
  const importRe = /(?:import[^"'`]*from\s*|import\s*\(\s*|require\s*\(\s*)["']([^"'`\s]+)["']/g;
  for (const f of files) {
    if (!JS_EXT.test(f.path)) continue;
    const seen = new Set<string>();
    let m: RegExpExecArray | null;
    while ((m = importRe.exec(f.content))) {
      const spec = m[1];
      if (spec.startsWith(".") || spec.startsWith("/") || /^[a-z]+:/.test(spec)) continue;
      if(engineMapped && spec==="three") continue;
      const pkg = pkgOf(spec);
      if (NODE_BUILTINS.has(pkg) || pkgOf(spec) === "node" || seen.has(pkg)) continue;
      seen.add(pkg);
      if (!declared.has(pkg)) {
        issues.push({
          path: f.path,
          line: null,
          message: `"${pkg}" is imported but not declared in package.json — the build WILL fail. Call install_packages to add it (or, if the import is unused, remove it), then re-run checks.`,
          severity: "error",
        });
      }
    }
  }
  return issues;
}

/** Runs the real checks over the real generated files. */
// Lovable blocks ~1,200 hardcoded API keys a day; so do we. A secret in
// client code is readable by anyone who views source — catch it at check
// time and make the agent move it to server-side storage instead.
const SECRET_PATTERNS: { re: RegExp; label: string }[] = [  { re: /sk-[A-Za-z0-9_-]{20,}/, label: "OpenAI-style API key" },
  { re: /sk-ant-[A-Za-z0-9_-]{20,}/, label: "Anthropic API key" },
  { re: /AIza[0-9A-Za-z_-]{30,}/, label: "Google API key" },
  { re: /gh[pousr]_[A-Za-z0-9]{30,}/, label: "GitHub token" },
  { re: /AKIA[0-9A-Z]{16}/, label: "AWS access key id" },
  { re: /xox[bapr]-[A-Za-z0-9-]{10,}/, label: "Slack token" },
  { re: /ghs_[A-Za-z0-9]{30,}/, label: "GitHub app token" },
  { re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, label: "private key material" },
];

function scanHardcodedSecrets(path: string, content: string): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const lines = content.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const looksLikeAssignment =
      /(api[_-]?key|secret|token|password|credential|private[_-]?key)/i.test(line);
    if (!looksLikeAssignment && !/-----BEGIN/.test(line)) continue;
    for (const { re, label } of SECRET_PATTERNS) {
      const m = line.match(re);
      if (m) {
        const preview = m[0].slice(0, 8) + "…";
        issues.push({
          path,
          line: i + 1,
          message: `Hardcoded ${label} (${preview}) in client code — anyone can read it. Move it to the server side / a secrets store and load it at runtime instead.`,
          severity: "error",
        });
        break;
      }
    }
  }
  return issues;
}

/** A local asset reference that must resolve to a file in the set. */
type AssetRef = { ref: string; line: number | null };

/**
 * Resolve a reference against the referencing file's directory (relative
 * refs) or the project root (absolute /paths). Returns null when the
 * reference is not a checkable local file (external URL, data URI,
 * fragment, or a path that escapes the project root). Query strings and
 * fragments are stripped.
 *
 * Absolute /paths resolve against the project root: the preview server
 * serves the file set at root (resolveWithin joins the URL onto ROOT),
 * so /assets/hero.png IS assets/hero.png in the set — a missing one
 * 404s on the preview and must be flagged, not skipped. (2026-12-05
 * Max live test: the hero image was missing while the audit passed
 * clean, because its reference was absolute.)
 */
function resolveLocalRef(fromPath: string, ref: string): string | null {
  const clean = ref.split("?")[0].split("#")[0].trim();
  if (!clean) return null;
  if (/^(https?:|data:|blob:|mailto:|tel:|\/\/)/i.test(clean)) return null;
  const isAbsolute = clean.startsWith("/");
  const rooted = isAbsolute ? clean.slice(1) : clean;
  if (!rooted) return null;
  const fromDir = isAbsolute ? [] : fromPath.split("/").slice(0, -1);
  const parts: string[] = [];
  for (const seg of [...fromDir, ...rooted.split("/")]) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (!parts.length) return null; // escapes the project root
      parts.pop();
      continue;
    }
    parts.push(seg);
  }
  return parts.length ? parts.join("/") : null;
}

/** Collect src/href references from one HTML file, with line numbers. */
function htmlAssetRefs(path: string, html: string): AssetRef[] {
  const refs: AssetRef[] = [];
  // script src, link href, img src, source src, video/audio src, iframe src
  const attrRe =
    /<(?:script|link|img|source|video|audio|iframe)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(html))) {
    refs.push({ ref: m[1], line: html.slice(0, m.index).split("\n").length });
  }
  // url(...) inside inline <style> blocks and style attributes
  const urlRe = /url\(\s*["']?([^"')]+)["']?\s*\)/gi;
  while ((m = urlRe.exec(html))) {
    refs.push({ ref: m[1], line: html.slice(0, m.index).split("\n").length });
  }
  return refs;
}

/**
 * Flag local assets a page references but the file set does not contain.
 *
 * The static checks used to pass a page that referenced a file the agent
 * never wrote: `<script src="script.js">` with no script.js in the set
 * parses cleanly, so the High/Max final audit reported checksOk and the
 * drain could settle "completed" with the build incomplete (2026-12-05
 * Max live test: index.html + styles.css written, script.js missing,
 * tasks still marked 100%). A missing relative asset is now an error, so
 * the audit fails and the drain repairs instead of finishing.
 *
 * Deliberately narrow: only references that resolve inside the project
 * are checked. Absolute /paths resolve against the project root (the
 * preview serves the file set at root), and external/data URIs are never
 * the agent's files to write.
 */
export function auditLocalAssets(files: { path: string; content: string }[]): CheckIssue[] {
  const present = new Set(files.map((f) => f.path.replace(/^\.\//, "")));
  const issues: CheckIssue[] = [];
  const seen = new Set<string>();
  for (const f of files) {
    const isHtml = /\.html?$/i.test(f.path);
    const isCss = /\.css$/i.test(f.path);
    if (!isHtml && !isCss) continue;
    const refs: AssetRef[] = isHtml
      ? htmlAssetRefs(f.path, f.content)
      : [...f.content.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)].map((m) => ({
          ref: m[1],
          line: f.content.slice(0, m.index ?? 0).split("\n").length,
        }));
    for (const { ref, line } of refs) {
      const resolved = resolveLocalRef(f.path, ref);
      if (!resolved) continue;
      if (present.has(resolved)) continue;
      const key = `${f.path}:${resolved}`;
      if (seen.has(key)) continue;
      seen.add(key);
      issues.push({
        path: f.path,
        line,
        message: `"${ref}" is referenced here but the file does not exist — write it with write_file, or remove the reference.`,
        severity: "error",
      });
    }
  }
  return issues;
}

export function runProjectChecks(
  files: { path: string; content: string }[],
  requestedCommands: string[] = [],
): CheckReport {
  const started = Date.now();
  const issues: CheckIssue[] = [];
  const rejected: { command: string; reason: string }[] = [];

  for (const cmd of requestedCommands) {
    const reason = denyReason(cmd);
    if (reason) rejected.push({ command: cmd, reason });
  }

  for (const f of files) {
    issues.push(...scanHardcodedSecrets(f.path, f.content));
    if (/\.html?$/i.test(f.path)) issues.push(...checkHtml(f.path, f.content));
    else if (JS_EXT.test(f.path)) issues.push(...checkScript(f.path, f.content));
    else if (/\.json$/i.test(f.path)) {
      try {
        JSON.parse(f.content);
      } catch (err) {
        issues.push({
          path: f.path,
          line: null,
          message: err instanceof Error ? err.message : "Invalid JSON.",
          severity: "error",
        });
      }
    }
  }

  // Bolt.new's core loop is "installs dependencies, reads errors, fixes
  // them". The cheapest place to catch a broken install is statically: an
  // import with no matching package.json entry WILL fail at build time.
  issues.push(...auditDependencies(files));

  // A page that references a file the agent never wrote (script.js,
  // styles.css, an image) is broken even when it parses cleanly — catch
  // it here so the final audit fails and the drain repairs instead of
  // settling "completed" with an incomplete build.
  issues.push(...auditLocalAssets(files));

  return {
    ok: issues.every((i) => i.severity !== "error") && rejected.length === 0,
    filesChecked: files.length,
    durationMs: Date.now() - started,
    issues,
    rejected,
  };
}
