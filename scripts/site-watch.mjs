#!/usr/bin/env node
// black whole: 24/7 site watcher.
// Runs on GitHub Actions on a schedule. No AI, no credits, no dependencies.
// Crawls every page in the sitemap (plus key routes and API endpoints), and
// emails the owner through Resend if anything is broken.
//
// Env:
//   SITE_URL          default https://blackwhole.online
//   WATCH_SECRET      shared secret for POST /api/site-alert (the site sends the email)
//   RESEND_API_KEY    optional: lets this script email directly if the site itself is down
//   ALERT_TO          default parulnirpesh@gmail.com
//   ALERT_FROM        default black whole <alerts@error.blackwhole.online>

const SITE = (process.env.SITE_URL || "https://blackwhole.online").replace(/\/$/, "");
const SECRET = process.env.WATCH_SECRET || "";
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const ALERT_TO = process.env.ALERT_TO || "parulnirpesh@gmail.com";
const ALERT_FROM = process.env.ALERT_FROM || "black whole <alerts@error.blackwhole.online>";

const SLOW_MS = 6000; // page slower than this is flagged
const TIMEOUT_MS = 20000;
const CONCURRENCY = 5;

// Text that means the page rendered an error screen even with a 200 status.
const ERROR_MARKERS = [
  "Something went wrong",
  "Application error",
  "Internal Server Error",
  "This page could not be found",
  "Unhandled Runtime Error",
  "500: ",
  "Bad Gateway",
  "Service Unavailable",
];

// Always checked, even if missing from the sitemap.
const EXTRA_PATHS = [
  "/",
  "/auth",
  "/pricing",
  "/docs",
  "/about",
  "/contact",
  "/faq",
  "/privacy",
  "/terms",
  "/robots.txt",
  "/sitemap.xml",
  "/api/health",
];

// Paths that are intentionally not public (do not alert on these).
const EXPECTED_NON_200 = new Map([
  ["/showcase", [200, 301, 302, 403, 404]],
]);

async function timedFetch(url, opts = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: ctl.signal,
      headers: { "user-agent": "blackwhole-site-watcher/1.0 (+https://blackwhole.online)" },
      ...opts,
    });
    const body = await res.text().catch(() => "");
    return { ok: true, status: res.status, ms: Date.now() - t0, body, finalUrl: res.url };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      ms: Date.now() - t0,
      body: "",
      error: err?.name === "AbortError" ? `timeout after ${TIMEOUT_MS}ms` : String(err?.message || err),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function loadSitemapPaths() {
  const r = await timedFetch(`${SITE}/sitemap.xml`);
  if (!r.ok || r.status !== 200) return { paths: [], error: `sitemap.xml unreachable (${r.status || r.error})` };
  const paths = [...r.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)]
    .map((m) => {
      try {
        const u = new URL(m[1]);
        return u.pathname + u.search;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  return { paths, error: null };
}

async function checkPath(path) {
  const url = SITE + path;
  const r = await timedFetch(url);
  const problems = [];
  const allowed = EXPECTED_NON_200.get(path);

  if (!r.ok) {
    problems.push(`unreachable: ${r.error}`);
  } else {
    const statusOk = allowed ? allowed.includes(r.status) : r.status >= 200 && r.status < 400;
    if (!statusOk) problems.push(`HTTP ${r.status}`);
    const isHtml = r.status === 200 && (/<html|<!doctype html/i.test(r.body.slice(0, 600)));
    if (isHtml) {
      for (const marker of ERROR_MARKERS) {
        if (r.body.includes(marker)) {
          problems.push(`error text on page: "${marker}"`);
          break;
        }
      }
      if (r.body.length < 500) problems.push(`suspiciously empty page (${r.body.length} bytes)`);
    }
    if (r.ms > SLOW_MS) problems.push(`slow: ${r.ms}ms`);
  }
  return { path, url, status: r.status, ms: r.ms, problems };
}

async function pool(items, worker, size) {
  const results = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        results[idx] = await worker(items[idx]);
      }
    }),
  );
  return results;
}

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function buildHtml(failures, total, sitemapError) {
  const rows = failures
    .map(
      (f) => `<tr>
        <td style="padding:8px;border-bottom:1px solid #eee;font-family:monospace;font-size:12px;"><a href="${esc(f.url)}">${esc(f.path)}</a></td>
        <td style="padding:8px;border-bottom:1px solid #eee;font-size:12px;">${f.status || "-"}</td>
        <td style="padding:8px;border-bottom:1px solid #eee;font-size:12px;">${esc(f.problems.join("; "))}</td>
      </tr>`,
    )
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#f6f5f2;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="max-width:640px;margin:0 auto;padding:28px 20px;">
    <h2 style="margin:0 0 6px;">🚨 black whole: ${failures.length} page problem(s)</h2>
    <p style="color:#6b6357;font-size:13px;margin:0 0 16px;">Checked ${total} URLs on ${esc(SITE)} at ${new Date().toISOString()} (UTC) by the 24/7 watcher.</p>
    ${sitemapError ? `<p style="background:#fdecea;border-radius:8px;padding:10px 14px;font-size:13px;">${esc(sitemapError)}</p>` : ""}
    <table style="width:100%;border-collapse:collapse;background:#fff;border-radius:12px;">
      <tr><th align="left" style="padding:8px;font-size:11px;color:#6b6357;">PAGE</th><th align="left" style="padding:8px;font-size:11px;color:#6b6357;">STATUS</th><th align="left" style="padding:8px;font-size:11px;color:#6b6357;">PROBLEM</th></tr>
      ${rows}
    </table>
    <p style="color:#6b6357;font-size:12px;margin-top:16px;">Forward this email to your assistant to get it fixed. The watcher re-checks every 10 minutes and only re-alerts when the set of problems changes or after 6 hours.</p>
  </div></body></html>`;
}

async function sendViaSite(subject, html, fingerprint, kind) {
  if (!SECRET) return false;
  try {
    const res = await fetch(`${SITE}/api/site-alert`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-watch-secret": SECRET },
      body: JSON.stringify({ subject, html, fingerprint, kind }),
      signal: AbortSignal.timeout(20000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Fallback: if the site itself is down it can't send mail, so email Resend directly.
async function sendDirect(subject, html) {
  if (!RESEND_API_KEY) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${RESEND_API_KEY}` },
      body: JSON.stringify({ from: ALERT_FROM, to: [ALERT_TO], subject, html }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) console.error("Resend direct failed:", res.status, await res.text().catch(() => ""));
    return res.ok;
  } catch (e) {
    console.error("Resend direct error:", e);
    return false;
  }
}

async function main() {
  const { paths: sitemapPaths, error: sitemapError } = await loadSitemapPaths();
  const all = [...new Set([...EXTRA_PATHS, ...sitemapPaths])];
  console.log(`Checking ${all.length} URLs on ${SITE}`);

  const results = await pool(all, checkPath, CONCURRENCY);
  const failures = results.filter((r) => r.problems.length > 0);
  if (sitemapError) failures.unshift({ path: "/sitemap.xml", url: `${SITE}/sitemap.xml`, status: 0, ms: 0, problems: [sitemapError] });

  for (const r of results) console.log(`${r.problems.length ? "FAIL" : "ok  "} ${r.status} ${String(r.ms).padStart(5)}ms ${r.path}${r.problems.length ? "  <- " + r.problems.join("; ") : ""}`);

  if (failures.length === 0) {
    console.log("All pages healthy.");
    // Tell the site we're healthy so it can send a single "recovered" email after an outage.
    await sendViaSite("recovered", "", "healthy", "recovered");
    return;
  }

  const fingerprint = failures.map((f) => `${f.path}:${f.status}:${f.problems[0]}`).sort().join("|");
  const siteDown = failures.some((f) => f.path === "/" && (f.status === 0 || f.status >= 500));
  const subject = siteDown
    ? "🔴 black whole is DOWN"
    : `🚨 black whole: ${failures.length} page problem(s)`;
  const html = buildHtml(failures, all.length, sitemapError);

  // Prefer the site's own endpoint (dedupes). If the site is down, go direct.
  let sent = siteDown ? false : await sendViaSite(subject, html, fingerprint, "crawl");
  if (!sent) sent = await sendDirect(subject, html);
  console.log(sent ? "Alert email sent." : "WARNING: alert email could NOT be sent (check WATCH_SECRET / RESEND_API_KEY).");

  // Fail the workflow so GitHub also shows a red X and emails the repo owner as a backup channel.
  process.exitCode = 1;
}

main().catch(async (e) => {
  console.error(e);
  await sendDirect("🔴 black whole watcher crashed", `<pre>${esc(String(e?.stack || e))}</pre>`);
  process.exitCode = 1;
});
