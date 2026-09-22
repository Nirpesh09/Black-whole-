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
    "area","base","br","col","embed","hr","img","input","link","meta","source","track","wbr",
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
      if (!open) issues.push({ path, line, message: `Closing </${tag}> has no opening tag.`, severity: "error" });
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
    issues.push({ path, line: open.line, message: `<${open.tag}> is never closed.`, severity: "error" });

  // Real inline <script> bodies get the same real parser treatment.
  const scriptRe = /<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let s: RegExpExecArray | null;
  while ((s = scriptRe.exec(html))) {
    const body = s[1];
    if (body.trim()) issues.push(...checkScript(`${path} (inline script)`, body));
  }

  if (!/<title\b/i.test(html))
    issues.push({ path, line: null, message: "No <title> — bad for search results.", severity: "warning" });
  if (!/name=["']viewport["']/i.test(html))
    issues.push({ path, line: null, message: "No viewport meta tag — the page will not scale on phones.", severity: "warning" });

  return issues;
}

/** Runs the real checks over the real generated files. */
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

  return {
    ok: issues.every((i) => i.severity !== "error") && rejected.length === 0,
    filesChecked: files.length,
    durationMs: Date.now() - started,
    issues,
    rejected,
  };
}
