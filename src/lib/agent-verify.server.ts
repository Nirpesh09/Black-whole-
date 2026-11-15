// Replit Agent-style deep self-verification ("shift-left testing").
//
// Replit's Agent 3 engineering blog (Dec 2025) describes the failure mode that
// kills autonomous builders: "Potemkin interfaces" — features that LOOK done on
// first glance (buttons render, dashboards show numbers) but are not actually
// wired: event handlers missing, forms with no action, links that go nowhere.
// Their answer was REPL-based verification — the agent programmatically checks
// what it built BEFORE calling it done.
//
// This module is that principle for our agent: instead of only "does the page
// load", the agent declares the real user flows it just built and gets an
// evidence-based pass/fail per flow. Regex-based on purpose (no new deps), with
// every judgment carrying the evidence that produced it.

import { safeWebsiteUrl } from "@/lib/web-browse.server";

export type FlowCheck = {
  /** What the user is trying to do, e.g. "sign up for the newsletter". */
  name: string;
  /** Page path to open, relative to the live base, e.g. "/" or "/pricing". */
  path: string;
  /** Visible text that must appear on the page (case-insensitive). */
  mustContain?: string[];
  /** Visible text that must NOT appear (e.g. error/placeholder copy). */
  mustNotContain?: string[];
  /** Raw-HTML fragments that must exist, e.g. '<form', 'id="signup"', 'type="email"'. */
  mustSeeHtml?: string[];
  /** Audit every form on the page for real wiring (action or a submit handler). */
  wiredForms?: boolean;
  /** Audit links on the page for dead ends (href="#", javascript:, empty). */
  auditLinks?: boolean;
};

export type FlowResult = {
  name: string;
  path: string;
  status: number;
  passed: boolean;
  issues: string[];
  evidence: string;
};

function stripToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Extract <a href> targets for dead-link auditing. */
function extractLinks(html: string): { href: string; label: string }[] {
  const out: { href: string; label: string }[] = [];
  const re = /<a\s[^>]*href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]{0,120}?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && out.length < 40) {
    out.push({ href: m[1].trim(), label: stripToText(m[2]).slice(0, 40) });
  }
  return out;
}

/** Analyze forms: an unwired form is the classic Potemkin interface. */
function analyzeForms(html: string): { issues: string[]; notes: string[] } {
  const issues: string[] = [];
  const notes: string[] = [];
  const formRe = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  const scripts = (html.match(/<script[\s\S]*?<\/script>/gi) ?? []).join(" ");
  const hasSubmitHandler =
    /addEventListener\s*\(\s*["']submit/i.test(scripts) ||
    /\bonsubmit\s*=/.test(html) ||
    /form\.(submit|requestSubmit)/.test(scripts);
  let idx = 0;
  let m: RegExpExecArray | null;
  while ((m = formRe.exec(html))) {
    idx++;
    const attrs = m[1];
    const body = m[2];
    const action = attrs.match(/action\s*=\s*["']([^"']*)["']/i)?.[1]?.trim() ?? "";
    if (!action && !hasSubmitHandler) {
      issues.push(
        `form #${idx} has no action and no submit handler in any script — submitting it would do nothing`,
      );
    } else if (!action && hasSubmitHandler) {
      notes.push(
        `form #${idx}: no action attribute, but a script submit handler exists — treat as wired`,
      );
    }
    const inputs = body.match(/<(?:input|textarea|select)\b[^>]*>/gi) ?? [];
    if (inputs.length === 0) {
      issues.push(`form #${idx} contains no input fields at all`);
    }
    for (const input of inputs) {
      const name = input.match(/\bname\s*=\s*["']([^"']*)["']/i)?.[1];
      if (!name)
        issues.push(`form #${idx} has an input without a name — its data could never be submitted`);
    }
    const hasSubmit =
      /type\s*=\s*["']submit["']/i.test(body) ||
      /<button\b[^>]*>(?![\s\S]*?type\s*=\s*["']button["'])/i.test(body);
    if (!hasSubmit)
      notes.push(`form #${idx}: no explicit submit button found (verify the UX intent)`);
  }
  return { issues, notes };
}

/** Read at most maxBytes from a response body, on the wire. */
async function readCappedText(res: Response, maxBytes: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      // Keep only the first maxBytes; stop reading so a huge body is
      // never buffered in full.
      const keep = maxBytes - (total - value.byteLength);
      if (keep > 0) chunks.push(value.subarray(0, keep));
      try {
        await reader.cancel();
      } catch {
        /* ignore */
      }
      break;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

async function fetchPage(
  base: string,
  path: string,
): Promise<{ html: string; status: number; error?: string }> {
  const joined = path.startsWith("/")
    ? `${base.replace(/\/+$/, "")}${path}`
    : `${base.replace(/\/+$/, "")}/${path}`;
  let url: URL;
  try {
    url = await safeWebsiteUrl(joined);
  } catch {
    return { html: "", status: 0, error: `blocked URL: ${joined}` };
  }
  try {
    // Manual redirect handling: every hop is re-validated by
    // safeWebsiteUrl, so a 302 to a private/internal address (e.g. cloud
    // metadata) is refused instead of followed blindly. The body is
    // capped on the wire, not after res.text().
    // Residual TOCTOU risk: fetch() re-resolves DNS itself, so the app
    // does not connect to the exact address safeWebsiteUrl checked — a
    // DNS-rebinding host could pass the check and resolve privately at
    // fetch time. Pinning the checked IP (fetch by IP + Host header) was
    // not done here; the check + per-hop re-validation is the mitigation.
    let current = url.toString();
    let res: Response | null = null;
    for (let hop = 0; hop < 5; hop++) {
      const r = await fetch(current, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; WarpAgent/1.0; +https://blackwhole.online)",
        },
        redirect: "manual",
        signal: AbortSignal.timeout(12_000),
      });
      const location = r.headers.get("location");
      if (r.status >= 300 && r.status < 400 && location) {
        await r.arrayBuffer().catch(() => null); // drain
        current = (await safeWebsiteUrl(new URL(location, current).toString())).toString();
        continue;
      }
      res = r;
      break;
    }
    if (!res) return { html: "", status: 0, error: "too many redirects" };
    const html = await readCappedText(res, 400_000);
    return { html, status: res.status };
  } catch (err) {
    return { html: "", status: 0, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Run one declared user flow against already-rendered HTML (no HTTP round-trip). */
export function auditHtml(
  check: FlowCheck,
  html: string,
  status = 200,
): FlowResult {
  const issues: string[] = [];
  if (status !== 200) issues.push(`expected HTTP 200, got ${status}`);
  const text = stripToText(html);
  if (text.length < 40) issues.push("page rendered almost no visible text");
  const lower = text.toLowerCase();
  for (const needle of check.mustContain ?? []) {
    if (!lower.includes(needle.toLowerCase()))
      issues.push(`expected visible text not found: "${needle}"`);
  }
  for (const banned of check.mustNotContain ?? []) {
    if (lower.includes(banned.toLowerCase()))
      issues.push(`forbidden text found on page: "${banned}"`);
  }
  for (const frag of check.mustSeeHtml ?? []) {
    if (!html.toLowerCase().includes(frag.toLowerCase()))
      issues.push(`expected HTML fragment not found: ${frag}`);
  }
  if (check.wiredForms) {
    const { issues: formIssues } = analyzeForms(html);
    issues.push(...formIssues);
  }
  if (check.auditLinks) {
    for (const link of extractLinks(html)) {
      if (link.href === "#" || /^javascript:/i.test(link.href) || link.href === "") {
        issues.push(
          `dead link: "${link.label}" points at "${link.href || "(empty)"}" — it goes nowhere`,
        );
      }
    }
  }
  return {
    name: check.name,
    path: check.path,
    status,
    passed: issues.length === 0,
    issues: issues.slice(0, 10),
    evidence: `HTTP ${status} · ${text.length} chars visible · title "${(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim().slice(0, 80)}"`,
  };
}

/** Run declared user flows against already-rendered HTML (preview verification). */
export function verifyHtmlFlows(html: string, checks: FlowCheck[]): FlowResult[] {
  return checks.slice(0, 8).map((check) => auditHtml(check, html));
}

/** Run declared user flows against a live base URL. Every fail carries evidence. */
export async function verifyFlows(base: string, checks: FlowCheck[]): Promise<FlowResult[]> {
  const results: FlowResult[] = [];
  for (const check of checks.slice(0, 8)) {
    const { html, status, error } = await fetchPage(base, check.path || "/");
    if (error) {
      results.push({
        name: check.name,
        path: check.path,
        status: 0,
        passed: false,
        issues: [`page could not be fetched: ${error}`],
        evidence: "",
      });
      continue;
    }
    results.push(auditHtml(check, html, status));
  }
  return results;
}
