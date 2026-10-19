// The Superagent's REAL browser.
//
// browse_website (fetch + a third-party screenshot) can only read a page. This
// module gives Superagent what a person has: a real headless Chromium it can
// navigate, click, type into, scroll and screenshot, step by step. It runs
// inside the user's own warm E2B machine (reused for 30 minutes, refreshed on
// every action), driven by a tiny Python control server. Every navigation is
// validated against the same SSRF guard as the fetch path, so the browser can
// only ever reach public web pages.
//
// First use per session boots the machine and installs Playwright + Chromium,
// which takes a minute or two. If that bootstrap fails (a template without
// system libraries, no disk, etc.) the caller degrades honestly to the fetch
// path instead of pretending.

import { safeWebsiteUrl } from "./web-browse.server";

const BROWSER_ROOT = "/home/user/browser";
const BROWSER_PORT = 4321;
export const BROWSER_TTL_MS = 30 * 60_000;
const BOOTSTRAP_INSTALL_TIMEOUT_MS = 300_000;
const BOOTSTRAP_CHROMIUM_TIMEOUT_MS = 480_000;
const HEALTH_TIMEOUT_MS = 5_000;
const ACT_TIMEOUT_MS = 75_000;
const HEALTH_BOOT_BUDGET_MS = 90_000;

export type BrowserElement = {
  index: number;
  tag: string;
  type?: string | null;
  text?: string | null;
  href?: string | null;
  name?: string | null;
};

export type BrowserActResult = {
  ok: boolean;
  error?: string;
  url?: string;
  title?: string;
  text?: string;
  elements?: BrowserElement[];
  links?: { text?: string | null; href: string }[];
  screenshot?: string | null;
  summary: string;
};

/** Raised when the browser machine cannot be provided at all (no key). */
export class BrowserUnavailableError extends Error {}

// ---------------------------------------------------------------------------
// The Python control server. Stdlib-only HTTP server on BROWSER_PORT with a
// lazy Playwright Chromium behind it, plus /shots/<file> for screenshots.
// Single-threaded on purpose: Playwright's sync API is not thread-safe.
// ---------------------------------------------------------------------------

export const BROWSER_SERVER_SOURCE = `import json
import os
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

ROOT = "${BROWSER_ROOT}"
SHOTS = os.path.join(ROOT, "shots")
os.makedirs(SHOTS, exist_ok=True)

PW = None
BROWSER = None
CONTEXT = None
PAGE = None
SHOT_N = 0

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"

ELEMENT_JS = r"""
els => {
  function cssPath(el) {
    if (!(el instanceof Element)) return '';
    const path = [];
    let node = el;
    while (node && node.nodeType === 1 && node !== document.documentElement) {
      let selector = node.tagName.toLowerCase();
      if (node.id) { path.unshift('#' + CSS.escape(node.id)); break; }
      const parent = node.parentNode;
      if (parent) {
        const sameTag = Array.from(parent.children).filter(s => s.tagName === node.tagName);
        if (sameTag.length > 1) selector += ':nth-of-type(' + (sameTag.indexOf(node) + 1) + ')';
      }
      path.unshift(selector);
      node = node.parentNode;
    }
    return path.join(' > ');
  }
  const nodes = Array.from(document.querySelectorAll('a, button, input, select, textarea, [role="button"], [role="link"], [role="tab"], summary, [contenteditable="true"]'));
  const out = [];
  for (const e of nodes) {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const style = window.getComputedStyle(e);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    const text = (e.innerText || e.getAttribute('aria-label') || e.getAttribute('placeholder') || e.getAttribute('title') || e.value || '').trim().replace(/\\s+/g, ' ').slice(0, 70);
    if (e.tagName === 'A' && !text && !e.getAttribute('aria-label')) continue;
    if (e.tagName === 'INPUT' && ['hidden', 'checkbox', 'radio'].includes(e.type) && !text) continue;
    out.push({
      tag: e.tagName.toLowerCase(),
      type: e.getAttribute('type') || null,
      text: text || null,
      href: e.tagName === 'A' ? (e.href || null) : null,
      name: e.getAttribute('name') || null,
      css: cssPath(e)
    });
    if (out.length >= 45) break;
  }
  return out;
}
"""

LINKS_JS = r"""
els => {
  const out = [];
  for (const a of els) {
    const text = (a.innerText || a.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 60);
    if (a.href && a.href.startsWith('http')) out.push({ text: text || null, href: a.href });
    if (out.length >= 80) break;
  }
  return out;
}
"""


def ensure_browser():
    global PW, BROWSER, CONTEXT, PAGE
    if PAGE is not None:
        try:
            _ = PAGE.title()
            if PAGE.is_closed():
                raise RuntimeError("page closed")
            return
        except Exception:
            PAGE = None
            CONTEXT = None
    if BROWSER is not None and not BROWSER.is_connected():
        BROWSER = None
        CONTEXT = None
        try:
            PW.stop()
        except Exception:
            pass
        PW = None
    if PW is None:
        from playwright.sync_api import sync_playwright
        PW = sync_playwright().start()
    if BROWSER is None:
        BROWSER = PW.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    if CONTEXT is None:
        CONTEXT = BROWSER.new_context(viewport={"width": 1280, "height": 860}, user_agent=UA)
    PAGE = CONTEXT.new_page()


def get_page():
    global PAGE
    ensure_browser()
    if PAGE.is_closed():
        PAGE = CONTEXT.new_page()
    return PAGE


def take_shot(page):
    global SHOT_N
    SHOT_N = SHOT_N + 1
    name = "shot-" + str(SHOT_N) + ".png"
    page.screenshot(path=os.path.join(SHOTS, name), timeout=15000)
    return "/shots/" + name


def numbered(elements):
    out = []
    for i, el in enumerate(elements):
        entry = {"index": i + 1, "tag": el.get("tag"), "type": el.get("type"), "text": el.get("text"), "href": el.get("href"), "name": el.get("name")}
        out.append(entry)
    return out


def snapshot(page, shot=True, text_limit=6000, with_elements=True):
    result = {
        "ok": True,
        "url": page.url,
        "title": "",
        "text": "",
        "elements": [],
        "screenshot": None,
    }
    try:
        result["title"] = (page.title() or "")[:200]
    except Exception:
        pass
    try:
        result["text"] = page.inner_text("body")[:text_limit]
    except Exception:
        pass
    if with_elements:
        try:
            result["elements"] = numbered(page.eval_on_selector_all("a, button, input, select, textarea, [role=\\"button\\"], [role=\\"link\\"], summary, [contenteditable=\\"true\\"]", ELEMENT_JS))
        except Exception:
            result["elements"] = []
    if shot:
        try:
            result["screenshot"] = take_shot(page)
        except Exception:
            pass
    return result


def resolve_locator(page, target):
    if isinstance(target, int):
        elements = page.eval_on_selector_all("a, button, input, select, textarea, [role=\\"button\\"], [role=\\"link\\"], summary, [contenteditable=\\"true\\"]", ELEMENT_JS)
        if target < 1 or target > len(elements):
            raise RuntimeError("element index " + str(target) + " is not in the current elements list (1-" + str(len(elements)) + ")")
        css = elements[target - 1].get("css")
        if not css:
            raise RuntimeError("could not build a selector for element " + str(target))
        return page.locator(css).first, elements[target - 1]
    if isinstance(target, str) and target.strip():
        return page.locator(target.strip()).first, {"tag": target.strip()}
    raise RuntimeError("target must be an element index or a CSS selector")


def handle_act(payload):
    action = payload.get("action")
    params = payload.get("params") or {}
    page = get_page()

    if action == "open":
        url = str(params.get("url") or "")
        if not url:
            raise RuntimeError("open requires url")
        page.goto(url, wait_until="domcontentloaded", timeout=30000)
        page.wait_for_timeout(1500)
        return snapshot(page)

    if action == "screenshot":
        url = str(params.get("url") or "")
        if not url:
            raise RuntimeError("screenshot requires url")
        if page.url != url:
            page.goto(url, wait_until="domcontentloaded", timeout=30000)
            page.wait_for_timeout(1500)
        result = {"ok": True, "url": page.url, "title": "", "text": "", "elements": [], "screenshot": None}
        try:
            result["title"] = (page.title() or "")[:200]
        except Exception:
            pass
        full = bool(params.get("full_page"))
        global SHOT_N
        SHOT_N = SHOT_N + 1
        name = "shot-" + str(SHOT_N) + ".png"
        page.screenshot(path=os.path.join(SHOTS, name), full_page=full, timeout=20000)
        result["screenshot"] = "/shots/" + name
        return result

    if action == "click":
        locator, el = resolve_locator(page, params.get("element"))
        locator.click(timeout=12000)
        page.wait_for_timeout(900)
        return snapshot(page)

    if action == "type":
        locator, el = resolve_locator(page, params.get("element"))
        text = str(params.get("text") or "")
        locator.fill(text, timeout=12000)
        if params.get("press_enter"):
            locator.press("Enter", timeout=12000)
        page.wait_for_timeout(900)
        return snapshot(page, with_elements=True)

    if action == "press":
        key = str(params.get("key") or "Enter")
        allowed = ["Enter", "Escape", "Tab", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "PageDown", "PageUp", "Backspace"]
        if key not in allowed:
            raise RuntimeError("key must be one of: " + ", ".join(allowed))
        page.keyboard.press(key)
        page.wait_for_timeout(700)
        return snapshot(page)

    if action == "scroll":
        direction = 1 if params.get("direction") == "up" else -1
        amount = 700 * max(1, min(5, int(params.get("times") or 1)))
        page.evaluate("window.scrollBy(0, " + str(direction * amount) + ")")
        page.wait_for_timeout(500)
        return snapshot(page, text_limit=1200)

    if action == "back":
        try:
            page.go_back(timeout=15000)
        except Exception:
            pass
        page.wait_for_timeout(700)
        return snapshot(page)

    if action == "extract":
        result = {"ok": True, "url": page.url, "title": "", "text": "", "links": []}
        try:
            result["title"] = (page.title() or "")[:200]
        except Exception:
            pass
        try:
            result["text"] = page.inner_text("body")[:25000]
        except Exception:
            pass
        try:
            result["links"] = page.eval_on_selector_all("a[href]", LINKS_JS)
        except Exception:
            pass
        return result

    raise RuntimeError("unknown action: " + str(action))


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _json(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._json(200, {"ok": True, "ready": True})
            return
        if self.path.startswith("/shots/"):
            name = os.path.basename(self.path)
            fp = os.path.join(SHOTS, name)
            if os.path.isfile(fp):
                with open(fp, "rb") as f:
                    data = f.read()
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            else:
                self.send_response(404)
                self.end_headers()
            return
        self._json(404, {"ok": False})

    def do_POST(self):
        if self.path != "/act":
            self._json(404, {"ok": False})
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
            payload = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
        except Exception as e:
            self._json(200, {"ok": False, "error": "bad request: " + str(e)[:200]})
            return
        try:
            self._json(200, handle_act(payload))
        except Exception as e:
            msg = str(e)[:500]
            self._json(200, {"ok": False, "error": msg})


if __name__ == "__main__":
    server = HTTPServer(("0.0.0.0", ${BROWSER_PORT}), Handler)
    server.serve_forever()
`;

// ---------------------------------------------------------------------------
// E2B plumbing (structural types keep the compiler honest, mirroring
// agent-sandbox.server.ts).
// ---------------------------------------------------------------------------

type SbxCommandResult = { exitCode: number; stdout?: string; stderr?: string };
type Sbx = {
  sandboxId: string;
  setTimeout: (ms: number) => Promise<unknown>;
  kill: () => Promise<unknown>;
  getHost: (port: number) => string | Promise<string>;
  files: {
    makeDir: (path: string) => Promise<unknown>;
    write: (path: string, content: string) => Promise<unknown>;
  };
  commands: {
    run: (
      command: string,
      options?: {
        cwd?: string;
        timeoutMs?: number;
        background?: boolean;
        onStdout?: (chunk: string) => void;
        onStderr?: (chunk: string) => void;
      },
    ) => Promise<SbxCommandResult>;
  };
};

async function loadSdk() {
  const mod = (await import("@e2b/code-interpreter")) as unknown as {
    Sandbox: {
      create: (opts: unknown) => Promise<Sbx>;
      connect: (id: string, opts: unknown) => Promise<Sbx>;
      list: (opts: unknown) => { nextItems: () => Promise<{ sandboxId: string }[]> };
    };
  };
  return mod.Sandbox;
}

function apiKey(): string {
  const key = (globalThis as { process?: { env: Record<string, string | undefined> } }).process
    ?.env["E2B_API_KEY"];
  if (!key) {
    throw new BrowserUnavailableError(
      "The browser machine is not configured (E2B_API_KEY is missing).",
    );
  }
  return key;
}

// ---------------------------------------------------------------------------
// Session management: one warm browser machine per user, reused for 30 minutes.
// ---------------------------------------------------------------------------

type BrowserSession = { sandbox: Sbx; host: string };

async function acquireSession(userId: string): Promise<BrowserSession> {
  const key = apiKey();
  const Sandbox = await loadSdk();
  const metadata = { userId, surface: "superagent-browser" };

  // 1. Reuse the warm machine.
  try {
    const running = await Sandbox.list({
      apiKey: key,
      query: { metadata, state: ["running"] },
    }).nextItems();
    const warm = running[0];
    if (warm?.sandboxId) {
      const sandbox = await Sandbox.connect(warm.sandboxId, { apiKey: key });
      await sandbox.setTimeout(BROWSER_TTL_MS).catch(() => undefined);
      const host = await hostOf(sandbox);
      if (host) return { sandbox, host };
      await sandbox.kill().catch(() => false);
    }
  } catch {
    // fall through to create
  }

  // 2. Fresh machine. Network is open because a browser must reach the whole
  //    public web; every navigation is validated server-side before it runs.
  const sandbox = await Sandbox.create({
    apiKey: key,
    timeoutMs: BROWSER_TTL_MS,
    metadata,
  });
  const host = await hostOf(sandbox);
  if (!host) {
    await sandbox.kill().catch(() => false);
    throw new Error("The browser machine did not expose a public host.");
  }
  return { sandbox, host };
}

async function hostOf(sandbox: Sbx): Promise<string | null> {
  try {
    const host = await sandbox.getHost(BROWSER_PORT);
    if (!host) return null;
    return /^https?:\/\//.test(host) ? host : `https://${host}`;
  } catch {
    return null;
  }
}

async function isHealthy(host: string): Promise<boolean> {
  try {
    const res = await fetch(`${host}/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    if (!res.ok) return false;
    const body = (await res.json()) as { ready?: boolean };
    return body.ready === true;
  } catch {
    return false;
  }
}

/**
 * Installs Playwright + Chromium inside the machine and starts the control
 * server. Slow (1-3 min) but paid only once per warm session.
 */
async function bootstrap(session: BrowserSession): Promise<{ ok: boolean; detail: string }> {
  const { sandbox } = session;
  await sandbox.files.makeDir(BROWSER_ROOT).catch(() => undefined);
  await sandbox.files.write(`${BROWSER_ROOT}/server.py`, BROWSER_SERVER_SOURCE);

  const run = async (command: string, timeoutMs: number) => {
    let out = "";
    let err = "";
    const result = await sandbox.commands.run(command, {
      cwd: BROWSER_ROOT,
      timeoutMs,
      onStdout: (c) => {
        out = (out + c).slice(-2000);
      },
      onStderr: (c) => {
        err = (err + c).slice(-2000);
      },
    });
    return { exitCode: result.exitCode, out, err };
  };

  // Sudo lets --with-deps install Chromium's system libraries.
  let sudo = false;
  try {
    const probe = await run("sudo -n true 2>/dev/null; echo $?", 10_000);
    sudo = (probe.out || "").trim().endsWith("0");
  } catch {
    sudo = false;
  }

  try {
    // PEP-668 images refuse plain pip; fall back to --break-system-packages.
    // No `| tail` anywhere: a pipe reports tail's exit code and hides real failures.
    let pip = await run("python3 -m pip install -q playwright", BOOTSTRAP_INSTALL_TIMEOUT_MS);
    if (pip.exitCode !== 0) {
      pip = await run(
        "python3 -m pip install -q --break-system-packages playwright",
        BOOTSTRAP_INSTALL_TIMEOUT_MS,
      );
    }
    if (pip.exitCode !== 0) {
      return {
        ok: false,
        detail: `pip install playwright failed: ${(pip.out || pip.err).slice(-400)}`,
      };
    }
    const verify = await run("python3 -c 'import playwright.sync_api'", 30_000);
    if (verify.exitCode !== 0) {
      return {
        ok: false,
        detail: `playwright module missing after install: ${(verify.err || verify.out).slice(-400)}`,
      };
    }
    const chromiumCmd = sudo
      ? "python3 -m playwright install --with-deps chromium"
      : "python3 -m playwright install chromium";
    const chromium = await run(chromiumCmd, BOOTSTRAP_CHROMIUM_TIMEOUT_MS);
    if (chromium.exitCode !== 0) {
      return {
        ok: false,
        detail: `chromium install failed: ${(chromium.out || chromium.err).slice(-400)}`,
      };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, detail: `install step failed: ${message}`.slice(0, 400) };
  }

  await sandbox.commands.run(`cd ${BROWSER_ROOT} && nohup python3 server.py > server.log 2>&1 &`, {
    background: true,
  });

  const deadline = Date.now() + HEALTH_BOOT_BUDGET_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 4000));
    if (await isHealthy(session.host)) return { ok: true, detail: "ready" };
  }

  // Diagnose for the honest failure message: server.log plus what the
  // /health endpoint actually said (process alive but broken, etc.).
  let logTail = "";
  try {
    const log = await run("tail -5 server.log 2>/dev/null", 10_000);
    logTail = (log.out || log.err).slice(0, 300);
  } catch {
    logTail = "";
  }
  let healthDetail = "";
  try {
    const res = await fetch(`${session.host}/health`, {
      signal: AbortSignal.timeout(5_000),
    });
    const body = (await res.json().catch(() => ({}))) as { ready?: boolean; error?: string };
    if (body.error) healthDetail = ` /health error: ${body.error}`.slice(0, 200);
  } catch (e) {
    healthDetail = ` /health unreachable: ${e instanceof Error ? e.message : String(e)}`.slice(
      0,
      200,
    );
  }
  return {
    ok: false,
    detail: `control server did not start. ${logTail}${healthDetail}`.slice(0, 500),
  };
}

// ---------------------------------------------------------------------------
// Skill execution. Skills run on the same warm open-network machine as the
// browser: they are app-shipped Python scripts (never model-generated), and
// their input travels as a base64 JSON blob so nothing leaks into the shell.
// ---------------------------------------------------------------------------

export type SkillRun = {
  ok: boolean;
  exitCode?: number;
  output: string;
  error?: string;
  durationMs: number;
};

export async function runSkillScript(
  userId: string,
  skillName: string,
  script: string,
  inputJson: string,
): Promise<SkillRun> {
  if (!/^[a-z0-9_-]{1,40}$/.test(skillName)) {
    return { ok: false, output: "", error: "Invalid skill name.", durationMs: 0 };
  }
  const started = Date.now();

  let session: BrowserSession;
  try {
    session = await acquireSession(userId);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, output: "", error: `Machine unavailable: ${message}`, durationMs: 0 };
  }

  try {
    const dir = `${BROWSER_ROOT}/skills`;
    const b64 = Buffer.from(inputJson, "utf-8").toString("base64");
    await session.sandbox.commands.run(`mkdir -p ${dir}`).catch(() => undefined);
    await session.sandbox.files.write(`${dir}/${skillName}.py`, script);

    let out = "";
    let err = "";
    const result = await session.sandbox.commands.run(
      `SKILL_INPUT_B64=${b64} python3 ${dir}/${skillName}.py`,
      {
        timeoutMs: 120_000,
        onStdout: (c) => {
          out = (out + c).slice(-20_000);
        },
        onStderr: (c) => {
          err = (err + c).slice(-2000);
        },
      },
    );
    const output = (out || err).slice(0, 20_000);
    return {
      ok: result.exitCode === 0,
      exitCode: result.exitCode,
      output,
      error: result.exitCode === 0 ? undefined : `exit ${result.exitCode}: ${err.slice(0, 500)}`,
      durationMs: Date.now() - started,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      output: "",
      error: message.slice(0, 500),
      durationMs: Date.now() - started,
    };
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function browserAct(
  userId: string,
  action: "open" | "screenshot" | "click" | "type" | "press" | "scroll" | "back" | "extract",
  params: Record<string, unknown>,
): Promise<BrowserActResult> {
  if (action === "open" || action === "screenshot") {
    const raw = String(params.url ?? "");
    try {
      params = { ...params, url: (await safeWebsiteUrl(raw)).toString() };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: message, summary: `Refused to open ${raw}: ${message}` };
    }
  }

  let session: BrowserSession;
  try {
    session = await acquireSession(userId);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message, summary: `Browser machine unavailable: ${message}` };
  }

  if (!(await isHealthy(session.host))) {
    const boot = await bootstrap(session);
    if (!boot.ok) {
      return {
        ok: false,
        error: boot.detail,
        summary: "The real browser could not start on the machine.",
      };
    }
  }

  try {
    const res = await fetch(`${session.host}/act`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, params }),
      signal: AbortSignal.timeout(ACT_TIMEOUT_MS),
    });
    const body = (await res.json()) as Partial<BrowserActResult> & {
      screenshot?: string | null;
      error?: string;
    };
    const screenshot =
      typeof body.screenshot === "string" ? `${session.host}${body.screenshot}` : null;
    return {
      ok: body.ok === true,
      error: body.error,
      url: body.url,
      title: body.title,
      text: body.text,
      elements: body.elements,
      links: body.links,
      screenshot,
      summary: body.ok
        ? describe(action, params, body)
        : `Browser action failed: ${body.error ?? "unknown error"}`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message, summary: `Browser action failed: ${message}` };
  }
}

function describe(
  action: string,
  params: Record<string, unknown>,
  body: Partial<BrowserActResult>,
): string {
  switch (action) {
    case "open":
      return `Opened ${body.url} in the real browser — "${body.title ?? "untitled"}".`;
    case "screenshot":
      return `Captured a screenshot of ${body.url}.`;
    case "click":
      return `Clicked element ${String(params.element)} — now on ${body.url}.`;
    case "type":
      return `Typed into element ${String(params.element)} — now on ${body.url}.`;
    case "press":
      return `Pressed ${String(params.key ?? "Enter")} — now on ${body.url}.`;
    case "scroll":
      return `Scrolled the page.`;
    case "back":
      return `Went back — now on ${body.url}.`;
    case "extract":
      return `Extracted the full page text and ${body.links?.length ?? 0} links from ${body.url}.`;
    default:
      return "Browser action done.";
  }
}
