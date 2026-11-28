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
  // Raw-text content may contain strings such as "<div>" or "<enemy>".
  // It is not HTML markup. Preserve line positions for reported tags.
  const markup = html
    .replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\r\n]/g, " "))
    .replace(
      /(<(script|style|textarea|title)\b[^>]*>)([\s\S]*?)(<\/\2\s*>)/gi,
      (_match, open: string, _tag: string, body: string, close: string) =>
        open + body.replace(/[^\r\n]/g, " ") + close,
    );
  const stack: { tag: string; line: number }[] = [];
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(markup))) {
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

  // Browsers treat import maps and JSON data blocks differently from JS.
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let s: RegExpExecArray | null;
  while ((s = scriptRe.exec(html))) {
    const attributes = s[1];
    const body = s[2];
    if (!body.trim() || /(?:^|\s)src\s*=/i.test(attributes)) continue;
    const typeMatch = /(?:^|\s)type\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attributes);
    const type = (typeMatch?.[1] ?? typeMatch?.[2] ?? typeMatch?.[3] ?? "").trim().toLowerCase();
    if (type === "importmap" || type === "application/ld+json" || type === "application/json") {
      try {
        JSON.parse(body);
      } catch {
        issues.push({
          path,
          line: html.slice(0, s.index).split("\n").length,
          message: `Invalid JSON in ${type} script.`,
          severity: "error",
        });
      }
    } else if (!type || type === "module" || /^(?:text|application)\/(?:java|ecma)script(?:\s*;.*)?$/.test(type)) {
      issues.push(...checkScript(`${path} (inline script)`, body));
    }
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
const SECRET_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /sk-[A-Za-z0-9_-]{20,}/, label: "OpenAI-style API key" },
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

  return {
    ok: issues.every((i) => i.severity !== "error") && rejected.length === 0,
    filesChecked: files.length,
    durationMs: Date.now() - started,
    issues,
    rejected,
  };
}
