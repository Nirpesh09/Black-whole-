// ---------------------------------------------------------------------------
// Security audit of the user's generated project files.
//
// Every finding is something actually observed in a file, with the file and
// line. Nothing is reported as "passing" unless it was measured; platform
// protections the scan cannot see are listed as "not tested", never "pass".
// Pure and dependency-free so it runs on the edge server and in checks.
// ---------------------------------------------------------------------------

export type AuditSeverity = "high" | "medium" | "low";

export type AuditFinding = {
  severity: AuditSeverity;
  rule: string;
  title: string;
  file: string;
  line: number;
  /** The offending line with any secret-looking value masked. */
  excerpt: string;
  fix: string;
};

type Rule = {
  id: string;
  severity: AuditSeverity;
  title: string;
  fix: string;
  test: RegExp;
  /** Only scan files whose path matches. */
  files?: RegExp;
  /** Skip a match when the line also matches this. */
  unless?: RegExp;
};

const CODE = /\.(html?|m?[jt]sx?|vue|svelte|astro)$/i;

const RULES: Rule[] = [
  {
    id: "secret-key",
    severity: "high",
    title: "Secret key written into the code",
    fix: "Move the key to a project secret and call the service from a server function; never ship it to the browser.",
    test: /\b(sk_live_[0-9a-zA-Z]{10,}|sk-(?:proj-)?[0-9A-Za-z_-]{20,}|rk_live_[0-9a-zA-Z]{10,}|AKIA[0-9A-Z]{16}|gh[pousr]_[0-9A-Za-z]{30,}|xox[baprs]-[0-9A-Za-z-]{10,}|AIza[0-9A-Za-z_-]{35}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----)/,
  },
  {
    id: "service-role",
    severity: "high",
    title: "Database admin key referenced in browser code",
    fix: "Use the public key in the browser and keep admin access in server-only code.",
    test: /service_role|SERVICE_ROLE_KEY/,
    files: CODE,
    unless: /\.server\.|process\.env/,
  },
  {
    id: "eval",
    severity: "medium",
    title: "Dynamic code execution (eval / new Function)",
    fix: "Replace with a direct function call or JSON.parse; never execute strings.",
    test: /\beval\s*\(|new\s+Function\s*\(/,
    files: CODE,
  },
  {
    id: "html-injection",
    severity: "medium",
    title: "Raw HTML assignment — risk of script injection",
    fix: "Use textContent, or sanitize the HTML first (e.g. DOMPurify) when it can contain user input.",
    test: /\.(innerHTML|outerHTML)\s*\+?=|dangerouslySetInnerHTML|document\.write\s*\(|insertAdjacentHTML\s*\(/,
    files: CODE,
    unless: /DOMPurify|sanitize/i,
  },
  {
    id: "token-storage",
    severity: "medium",
    title: "Password or token kept in browser storage",
    fix: "Never store passwords; keep auth tokens with the auth library instead of hand-written storage.",
    test: /(localStorage|sessionStorage)\.setItem\s*\(\s*["'`][^"'`]*(password|passwd|secret|token|api[_-]?key)/i,
    files: CODE,
  },
  {
    id: "insecure-form",
    severity: "medium",
    title: "Form sends data over plain http",
    fix: "Post forms to an https endpoint.",
    test: /<form[^>]+action\s*=\s*["']http:\/\//i,
    files: CODE,
  },
  {
    id: "mixed-content",
    severity: "low",
    title: "Script or stylesheet loaded over plain http",
    fix: "Load it over https or self-host it.",
    test: /<(script|link)[^>]+(src|href)\s*=\s*["']http:\/\/(?!localhost|127\.0\.0\.1)/i,
    files: CODE,
  },
  {
    id: "blank-target",
    severity: "low",
    title: "New-tab link without rel=\"noopener\"",
    fix: 'Add rel="noopener noreferrer" to links that open in a new tab.',
    test: /target\s*=\s*["']_blank["']/i,
    files: CODE,
    unless: /noopener|noreferrer/i,
  },
];

const SEVERITY_ORDER: Record<AuditSeverity, number> = { high: 0, medium: 1, low: 2 };

/** Mask anything that looks like a credential before it is shown or logged. */
export function maskSecrets(line: string): string {
  return line
    .replace(/(sk_live_|rk_live_|sk-(?:proj-)?|gh[pousr]_|xox[baprs]-|AIza|AKIA)[0-9A-Za-z_-]{4,}/g, "$1••••")
    .replace(/eyJ[0-9A-Za-z_-]{10,}\.[0-9A-Za-z_-]{10,}\.[0-9A-Za-z_-]{5,}/g, "eyJ••••");
}

/** Scan project files. Large or binary-looking files are skipped. */
export function auditProjectFiles(files: { path: string; content: string }[]): {
  findings: AuditFinding[];
  filesScanned: number;
} {
  const findings: AuditFinding[] = [];
  let filesScanned = 0;
  for (const file of files) {
    if (typeof file.content !== "string" || file.content.length > 600_000) continue;
    if (/(^|\/)(node_modules|dist|build|\.git)\//.test(file.path)) continue;
    if (/\.(lock|map|png|jpe?g|gif|webp|ico|svg|woff2?|ttf)$/i.test(file.path)) continue;
    filesScanned++;
    const lines = file.content.split("\n");
    for (const rule of RULES) {
      if (rule.files && !rule.files.test(file.path)) continue;
      if (rule.id === "service-role" && /\.server\./.test(file.path)) continue;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.length > 4000) continue;
        if (!rule.test.test(line)) continue;
        if (rule.unless?.test(line)) continue;
        findings.push({
          severity: rule.severity,
          rule: rule.id,
          title: rule.title,
          file: file.path,
          line: i + 1,
          excerpt: maskSecrets(line.trim()).slice(0, 160),
          fix: rule.fix,
        });
        // One finding per rule per file keeps the report readable.
        break;
      }
    }
  }
  findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  return { findings, filesScanned };
}
