// Superagent skills: named, ready-to-run Python scripts the in-app agent can
// execute on its warm cloud machine. Unlike raw run_command (which lives in a
// locked-down compute sandbox), skills run on the same open-network machine as
// the real browser, so they can reach any public website.
//
// Scripts are first-class code shipped with the app (never model-generated),
// use only the Python standard library, and receive their input as a base64
// JSON blob so user data can never leak into shell syntax.

export type Skill = {
  name: string;
  description: string;
  argsHint: string;
  script: string;
};

export const SKILLS: Skill[] = [
  {
    name: "page_speed",
    description:
      "Google PageSpeed Insights report for any URL: performance score, FCP, LCP, CLS, TBT and the top speed opportunities. Great for showing a prospect how slow their site is.",
    argsHint: '{ "url": "https://example.com", "strategy": "mobile|desktop" }',
    script: `import base64, json, os, sys, urllib.request, urllib.parse

def main():
    raw = os.environ.get("SKILL_INPUT_B64", "")
    args = {}
    if raw:
        try:
            args = json.loads(base64.b64decode(raw).decode("utf-8"))
        except Exception:
            args = {}
    url = str(args.get("url") or "").strip()
    if not url:
        print("Error: url is required.")
        return 1
    strategy = "mobile" if str(args.get("strategy") or "mobile").strip().lower() not in ("desktop",) else "desktop"
    params = {"url": url, "strategy": strategy}
    key = str(args.get("key") or "").strip()
    if key:
        params["key"] = key
    api = ("https://www.googleapis.com/pagespeedonline/v5/runPagespeed?"
           + urllib.parse.urlencode(params))
    req = urllib.request.Request(api, headers={"User-Agent": "BlackHole-Superagent/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            data = json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code == 429:
            print("The PageSpeed API is rate-limited right now (HTTP 429).")
            print("Wait a few minutes and try again, or pass a Google Cloud API key in args.")
            return 0
        raise
    except Exception as e:
        print("Could not reach the PageSpeed API: " + str(e)[:120])
        return 1

    lr = data.get("lighthouseResult") or {}
    cats = (lr.get("categories") or {}).get("performance") or {}
    audits = lr.get("audits") or {}
    print("PAGE SPEED REPORT: " + url + " (" + strategy + ")")
    score = cats.get("score")
    if score is not None:
        print("Performance score: " + str(int(round(score * 100))) + "/100")
    for metric in ("first-contentful-paint", "largest-contentful-paint",
                   "total-blocking-time", "cumulative-layout-shift", "speed-index"):
        a = audits.get(metric) or {}
        print("  " + (a.get("title") or metric) + ": " + str(a.get("displayValue") or "n/a"))
    print("")
    print("Top opportunities:")
    opps = []
    for ref in cats.get("auditRefs") or []:
        a = audits.get(ref.get("id")) or {}
        if a.get("details") and a.get("details", {}).get("type") == "opportunity" and a.get("numericValue"):
            opps.append((a.get("numericValue"), a.get("title"), a.get("displayValue")))
    opps.sort(reverse=True)
    for wasted, title, dv in opps[:5]:
        print("  - " + str(title) + (" (~" + str(dv) + " faster)" if dv else ""))
    if not opps:
        print("  (no significant opportunities found)")
    return 0

sys.exit(main())
`,
  },
  {
    name: "site_audit",
    description:
      "Technical audit of any website: HTTP status, redirect chain, SSL certificate expiry, response time, page title, meta description, mobile viewport, missing image alt texts, word count and contact forms. Perfect for proving a site is weak.",
    argsHint: '{ "url": "https://example.com" }',
    script: `import base64, json, os, re, socket, ssl, sys, time, urllib.request, urllib.parse
from datetime import datetime, timezone

def main():
    raw = os.environ.get("SKILL_INPUT_B64", "")
    args = {}
    if raw:
        try:
            args = json.loads(base64.b64decode(raw).decode("utf-8"))
        except Exception:
            args = {}
    url = str(args.get("url") or "").strip()
    if not url:
        print("Error: url is required.")
        return 1
    if not re.match(r"^https?://", url):
        url = "https://" + url

    print("SITE AUDIT: " + url)

    # Redirect chain + status
    chain = []
    current = url
    for _ in range(6):
        req = urllib.request.Request(current, method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
        try:
            start = time.time()
            opener = urllib.request.build_opener(urllib.request.HTTPRedirectHandler())
            res = opener.open(req, timeout=20)
            elapsed = int((time.time() - start) * 1000)
            chain.append((res.status, current, elapsed))
            current_final = current
            break
        except urllib.error.HTTPError as e:
            chain.append((e.code, current, 0))
            if 300 <= e.code < 400 and e.headers.get("Location"):
                current = urllib.parse.urljoin(current, e.headers["Location"])
                continue
            break
        except Exception as e:
            chain.append(("error: " + str(e)[:80], current, 0))
            break
    for status, u, ms in chain:
        print("  " + str(status) + " " + u + (" (" + str(ms) + "ms)" if ms else ""))

    # SSL expiry
    try:
        host = urllib.parse.urlparse(url).hostname
        ctx = ssl.create_default_context()
        with socket.create_connection((host, 443), timeout=10) as sock:
            with ctx.wrap_socket(sock, server_hostname=host) as tls:
                not_after = tls.getpeercert()["notAfter"]
                from email.utils import parsedate_to_datetime
        expires = parsedate_to_datetime(not_after)
        days = (expires - datetime.now(timezone.utc)).days
        print("  SSL certificate expires in " + str(days) + " days")
    except Exception:
        print("  SSL certificate: could not read")

    # Page content
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=20) as res:
            html = res.read(500_000).decode("utf-8", "replace")
    except Exception as e:
        print("  Could not load page content: " + str(e)[:100])
        return 0

    title = re.search(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)
    meta_desc = re.search(r'<meta[^>]+name=["\\']description["\\'][^>]+content=["\\'](.*?)["\\']', html, re.I | re.S)
    h1 = re.findall(r"<h1[^>]*>(.*?)</h1>", html, re.I | re.S)
    print("  Title: " + (re.sub(r"\\s+", " ", title.group(1)).strip()[:100] if title else "(missing)"))
    print("  Meta description: " + (re.sub(r"\\s+", " ", meta_desc.group(1)).strip()[:100] if meta_desc else "(missing)"))
    print("  H1 headings: " + str(len(h1)) + (" (first: " + re.sub(r"\\s+", " ", h1[0]).strip()[:60] + ")" if h1 else " (missing)"))
    print("  Mobile viewport tag: " + ("yes" if re.search(r"<meta[^>]+name=[\\"']viewport", html, re.I) else "MISSING (not mobile friendly)"))
    imgs = re.findall(r"<img\\b[^>]*>", html, re.I)
    missing_alt = sum(1 for i in imgs if not re.search(r"\\balt=", i, re.I))
    print("  Images: " + str(len(imgs)) + ", missing alt text: " + str(missing_alt))
    print("  Contact forms: " + str(len(re.findall(r"<form\\b", html, re.I))))
    words = len(re.sub(r"<[^>]+>", " ", re.sub(r"<(script|style)[^>]*>.*?</\\1>", " ", html, flags=re.I | re.S)).split())
    print("  Visible word count: ~" + str(words))
    return 0

sys.exit(main())
`,
  },
  {
    name: "contact_finder",
    description:
      "Find email addresses and phone numbers on a business website (including its /contact page). Use it to collect outreach contact details for a business.",
    argsHint: '{ "url": "https://example.com" }',
    script: `import base64, json, os, re, sys, urllib.request, urllib.parse

EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}")
PHONE_RE = re.compile(r"(?:\\+?\\d{1,3}[-.\\s]?)?(?:\\(\\d{2,4}\\)|\\d{2,4})[-.\\s]?\\d{3}[-.\\s]?\\d{3,4}")
BAD_EMAIL = ("example.", "domain.", "yourname", "email@", "sentry", "wixpress", "noreply", "no-reply", "abuse@")

def load(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as res:
        return res.read(500_000).decode("utf-8", "replace")

def main():
    raw = os.environ.get("SKILL_INPUT_B64", "")
    args = {}
    if raw:
        try:
            args = json.loads(base64.b64decode(raw).decode("utf-8"))
        except Exception:
            args = {}
    url = str(args.get("url") or "").strip()
    if not url:
        print("Error: url is required.")
        return 1
    if not re.match(r"^https?://", url):
        url = "https://" + url

    emails, phones = set(), set()
    pages = [url]
    try:
        home = load(url)
        emails.update(EMAIL_RE.findall(home))
        phones.update(re.findall(r"tel:([^\\"']+)", home))
        for m in re.finditer(r'href=["\\']([^"\\']*(?:contact|about|team|impressum)[^"\\']*)["\\']', home, re.I):
            pages.append(urllib.parse.urljoin(url, m.group(1)))
    except Exception as e:
        print("(could not load " + url + ": " + str(e)[:80] + ")")
    for sub in pages[1:4]:
        try:
            body = load(sub)
            emails.update(EMAIL_RE.findall(body))
            phones.update(re.findall(r"tel:([^\\"']+)", body))
        except Exception:
            pass

    emails = sorted(e for e in emails if not any(b in e.lower() for b in BAD_EMAIL) and not e.lower().endswith((".png", ".jpg", ".jpeg", ".gif", ".webp")))
    phones = sorted(set(p.strip() for p in phones if len(re.sub(r"\\D", "", p)) >= 9))

    print("CONTACT FINDER: " + url)
    print("Emails found:")
    for e in emails[:15]:
        print("  - " + e)
    if not emails:
        print("  (none found)")
    print("Phone numbers found:")
    for p in phones[:10]:
        print("  - " + p)
    if not phones:
        print("  (none found)")
    return 0

sys.exit(main())
`,
  },
];

export function getSkill(name: string): Skill | undefined {
  return SKILLS.find((s) => s.name === name);
}

export function skillListForPrompt(): string {
  return SKILLS.map((s) => `- ${s.name}: ${s.description} Args: ${s.argsHint}`).join("\n");
}
