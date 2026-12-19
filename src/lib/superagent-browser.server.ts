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

import { safeWebsiteUrlForSandbox } from "./web-browse.server";
import { supabaseAdmin } from "../integrations/supabase/client.server";
import { validateImageBytes } from "./upload-validation.server";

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
  /** HyperBrowser live view URL — embed for the user to watch/take control. */
  liveUrl?: string;
  summary: string;
};

/** Raised when the browser machine cannot be provided at all (no key). */
export class BrowserUnavailableError extends Error {}

// HyperBrowser-backed browser (replaces E2B). The E2B helpers below remain
// for runSkillScript; browserAct now delegates to HyperBrowser.
import {
  hbBrowserAct,
  HyperBrowserUnavailableError,
  setBrowserTakeover as hbSetTakeover,
  isBrowserTakeover as hbIsTakeover,
} from "./hyperbrowser.server";

export const setBrowserTakeover = hbSetTakeover;
export const isBrowserTakeover = hbIsTakeover;

// ---------------------------------------------------------------------------
// The Python control server. Stdlib-only HTTP server on BROWSER_PORT with a
// lazy Playwright Chromium behind it, plus /shots/<file> for screenshots.
// Single-threaded on purpose: Playwright's sync API is not thread-safe.
// ---------------------------------------------------------------------------

export const BROWSER_SERVER_SOURCE = `import json
import base64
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


MANUAL = False
PRIVATE = False

def handle_act(payload):
    global MANUAL, PRIVATE
    action = payload.get("action")
    params = payload.get("params") or {}
    if action == "human":
        op = params.get("op")
        if op == "release":
            MANUAL = False
            return {"ok": True, "takeover": False}
        if op not in ("view", "take") and not MANUAL:
            return {"ok": False, "error": "Take control first."}
        page = get_page()
        if op == "click":
            page.mouse.click(params["x"], params["y"])
        elif op == "key":
            page.keyboard.press(params["key"])
        elif op == "text":
            page.keyboard.insert_text(params["text"])
        elif op == "scroll":
            page.mouse.wheel(0, params["dy"])
        elif op not in ("take", "view"):
            raise RuntimeError("Unknown input")
        page.wait_for_timeout(80)
        jpeg = page.screenshot(type="jpeg", quality=63, timeout=8000)
        if op == "take":
            MANUAL = True
            PRIVATE = True
        return {"ok": True, "takeover": MANUAL, "frame": "data:image/jpeg;base64," + base64.b64encode(jpeg).decode("ascii")}

    if MANUAL:
        return {"ok": False, "error": "User has control. Wait until they release the computer."}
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
        # The browser itself must never drive its own control port.
        if self.headers.get("X-BW-Computer") != "1":
            self._json(403, {"ok": False})
            return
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
            result = handle_act(payload)
            if PRIVATE:
                result.pop("screenshot", None)
            self._json(200, result)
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
  trafficAccessToken?: string;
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

const browserSurface = "superagent-browser-private-v2";

function traffic(session: BrowserSession) {
  const token = session.sandbox.trafficAccessToken;
  if (!token) throw new Error("Private browser access unavailable.");
  return { "e2b-traffic-access-token": token, "X-BW-Computer": "1" };
}

async function warmSession(
  userId: string,
  id?: string,
  surface = browserSurface,
): Promise<BrowserSession | null> {
  const key = apiKey();
  const Sandbox = await loadSdk();
  const running = await Sandbox.list({
    apiKey: key,
    query: { metadata: { userId, surface }, state: ["running"] },
  }).nextItems();
  const warm = id ? running.find((s) => s.sandboxId === id) : running[0];
  if (!warm) return null;
  const sandbox = await Sandbox.connect(warm.sandboxId, { apiKey: key, timeoutMs: BROWSER_TTL_MS });
  const host = await hostOf(sandbox);
  if (!host || !sandbox.trafficAccessToken) throw new Error("Private browser unavailable.");
  return { sandbox, host };
}

async function acquireSession(userId: string, surface = browserSurface): Promise<BrowserSession> {
  const warm = await warmSession(userId, undefined, surface);
  if (warm) return warm;
  const Sandbox = await loadSdk();
  const sandbox = await Sandbox.create({
    apiKey: apiKey(),
    timeoutMs: BROWSER_TTL_MS,
    metadata: { userId, surface },
    network: { allowPublicTraffic: false },
  });
  const host = await hostOf(sandbox);
  if (!host || !sandbox.trafficAccessToken) {
    await sandbox.kill().catch(() => false);
    throw new Error("Private sandbox access unavailable.");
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

async function isHealthy(session: BrowserSession): Promise<boolean> {
  try {
    const res = await fetch(`${session.host}/health`, {
      headers: traffic(session),
      redirect: "error",
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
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
    if (await isHealthy(session)) return { ok: true, detail: "ready" };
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
      headers: traffic(session),
      redirect: "error",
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
    session = await acquireSession(userId, "superagent-skills-private-v2");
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

// ---------------------------------------------------------------------------
// E2B fallback driver (edge-safe: only fetch + the E2B SDK).
//
// The HyperBrowser driver imports playwright-core, which cannot load in the
// Lovable edge server runtime ("No such module 'node:process'"), so the real
// browser never starts there. This dispatcher drives the SAME browser actions
// through the warm E2B sandbox machine instead: its Python control server
// (BROWSER_SERVER_SOURCE, already in this file) runs real Playwright Chromium
// on the sandbox, and we talk to it over plain HTTPS — no Node-only modules.
// Used as a fallback when the HyperBrowser driver cannot start, and when its
// guard refuses a host on the edge runtime's DNS view; the dispatcher applies
// its own sandbox-appropriate guard instead.
// ---------------------------------------------------------------------------

function isDriverFailure(error: string | undefined): boolean {
  if (!error) return false;
  return /No such module|connection failed|CDP|WebSocket|connectOverCDP|\b__dirname is not defined\b/i.test(
    error,
  );
}

function isGuardRefusal(error: string | undefined): boolean {
  // The HyperBrowser path's refusal reflects the edge runtime's DNS view.
  // The E2B path applies its own sandbox-appropriate guard, and genuinely
  // private targets are still refused there — so a guard refusal earns the
  // same fallback chance as a driver failure.
  return error === "Private and local network addresses cannot be opened";
}

const MODEL_ELEMENT_LIMIT = 150;

async function withModelLimits(
  userId: string,
  result: BrowserActResult,
): Promise<BrowserActResult> {
  // The live panel renders result.screenshot through <img>, so a public URL
  // works exactly like a data URL there — but a multi-MB base64 screenshot
  // inside the model-facing tool result silently kills the agent's turn on
  // rich pages (tiny pages answer, Wikipedia-sized pages stall). Store the
  // shot in the same `screenshots` bucket the take_screenshot tool uses and
  // hand both the panel and the model the short public URL instead. The
  // E2B controller suppresses shots after a manual handoff. On upload failure, drop
  // the shot rather than re-injecting megabytes: the agent can still answer
  // from the page text. Elements are capped for the same reason; the panel
  // never reads them, so capping cannot break it.
  let screenshot = result.screenshot ?? null;
  if (screenshot?.startsWith("data:image/")) {
    try {
      const base64 = screenshot.slice(screenshot.indexOf(",") + 1);
      const bytes = new Uint8Array(Buffer.from(base64, "base64"));
      // The sandbox shot is stored like any upload: it must really be a
      // raster image (10 MB cap) before it lands in the public bucket
      // labelled as one. Anything else drops the shot, as before.
      const checked = validateImageBytes(bytes, { maxBytes: 10 * 1024 * 1024 });
      if (!checked.ok) throw new Error("screenshot failed validation");
      const path = `browser/${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${checked.ext}`;
      const { error } = await supabaseAdmin.storage
        .from("screenshots")
        .upload(path, bytes, { contentType: checked.mime });
      if (!error) {
        const { data } = supabaseAdmin.storage.from("screenshots").getPublicUrl(path);
        screenshot = data?.publicUrl ?? null;
      } else {
        screenshot = null;
      }
    } catch {
      screenshot = null;
    }
  }
  const totalElements = result.elements?.length ?? 0;
  const elements = result.elements?.slice(0, MODEL_ELEMENT_LIMIT);
  const missingScreenshot = !!result.screenshot && !screenshot;
  const summary =
    totalElements > MODEL_ELEMENT_LIMIT
      ? `${result.summary ? `${result.summary} ` : ""}(elements list truncated to the first ${MODEL_ELEMENT_LIMIT} of ${totalElements})`
      : result.summary;
  return {
    ...result,
    screenshot,
    elements,
    summary: missingScreenshot
      ? `${summary ?? ""} Screenshot could not be saved to image storage.`.trim()
      : summary,
  };
}
function normalizePressKey(key: string): string {
  const map: Record<string, string> = {
    enter: "Enter",
    escape: "Escape",
    esc: "Escape",
    tab: "Tab",
    arrowdown: "ArrowDown",
    arrowup: "ArrowUp",
    arrowleft: "ArrowLeft",
    arrowright: "ArrowRight",
    pagedown: "PageDown",
    pageup: "PageUp",
    backspace: "Backspace",
  };
  return map[key.toLowerCase()] ?? key;
}

async function postAct(
  session: BrowserSession,
  action: string,
  params: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await fetch(`${session.host}/act`, {
    redirect: "error",
    method: "POST",
    headers: { ...traffic(session), "content-type": "application/json" },
    body: JSON.stringify({ action, params }),
    signal: AbortSignal.timeout(ACT_TIMEOUT_MS),
  });
  return (await res.json().catch(() => ({}))) as Record<string, unknown>;
}

async function computerResult(session: BrowserSession, input: Record<string, unknown>) {
  const result = await postAct(session, "human", input);
  if (!result.ok) throw new Error("Browser did not accept the input. Refresh before retrying.");
  return {
    sessionId: session.sandbox.sandboxId,
    takeover: result.takeover === true,
    frame:
      typeof result.frame === "string" && result.frame.startsWith("data:image/jpeg;base64,")
        ? result.frame
        : null,
  };
}

// Never create an unrelated replacement while joining or sending input.
export async function joinComputer(userId: string, create = false) {
  if (!process.env.E2B_API_KEY) return null;
  const session = create ? await acquireSession(userId) : await warmSession(userId);
  if (!session) return null;
  if (!(await isHealthy(session))) {
    if (!create || !(await bootstrap(session)).ok)
      throw new Error("Browser is starting. Retry shortly.");
  }
  return computerResult(session, { op: "view" });
}

export async function driveComputer(userId: string, id: string, input: Record<string, unknown>) {
  const session = await warmSession(userId, id);
  if (!session) throw new Error("Computer expired. Reconnect.");
  if (input.op === "stop") {
    await session.sandbox.kill();
    return { sessionId: id, takeover: false, frame: null };
  }
  return computerResult(session, input);
}

async function e2bBrowserAct(
  userId: string,
  action: "open" | "screenshot" | "click" | "type" | "press" | "scroll" | "back" | "extract",
  params: Record<string, unknown>,
  warm?: BrowserSession,
): Promise<BrowserActResult> {
  // Sandbox-appropriate guard: the sandbox resolves DNS on its own network,
  // so the edge runtime's DNS answers (which misresolve some public hosts)
  // must not veto the open. Hostname/IP-literal checks still apply.
  if (action === "open") {
    const raw = String(params.url ?? "");
    try {
      params = { ...params, url: safeWebsiteUrlForSandbox(raw).toString() };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: message, summary: `Refused to open ${raw}: ${message}` };
    }
  }

  let session: BrowserSession;
  try {
    session = warm ?? (await acquireSession(userId));
    if (!(await isHealthy(session))) {
      const boot = await bootstrap(session);
      if (!boot.ok) {
        return {
          ok: false,
          error: boot.detail,
          summary: `Browser machine failed to start: ${boot.detail}`,
        };
      }
      if (!(await isHealthy(session))) {
        return {
          ok: false,
          error: "Browser control server did not become ready.",
          summary: "Browser control server did not become ready.",
        };
      }
    }
  } catch (err) {
    if (err instanceof BrowserUnavailableError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message, summary: `Browser unavailable: ${message}` };
  }

  // Translate tool params to the Python server's contract:
  // - element indices are 0-based in tools, 1-based in the Python server;
  // - scroll direction is inverted in the Python server (its "up" scrolls down);
  // - press keys are normalized to the Python allow-list.
  const actParams: Record<string, unknown> = { ...params };
  if (typeof actParams.element === "number") {
    actParams.element = actParams.element + 1;
  }
  if (action === "scroll") {
    actParams.direction = params.direction === "up" ? "down" : "up";
  }
  if (action === "press") {
    actParams.key = normalizePressKey(String(params.key ?? "Enter"));
  }

  // The Python screenshot action requires a url; when the tool did not pass
  // one, learn the current page first via extract.
  if (action === "screenshot" && !actParams.url) {
    const cur = await postAct(session, "extract", {});
    if (!cur.ok || !cur.url) {
      return {
        ok: false,
        error: (cur.error as string | undefined) ?? "Could not determine the current page.",
        summary: "Could not determine the current page for a screenshot.",
      };
    }
    actParams.url = cur.url;
  }

  const raw = await postAct(session, action, actParams);
  if (!raw.ok) {
    const message = (raw.error as string | undefined) ?? "Browser action failed.";
    return { ok: false, error: message, summary: `Browser action failed: ${message}` };
  }

  // Map the Python result onto the shared BrowserActResult shape:
  // 1-based element indices back to 0-based, links derived from elements,
  // and /shots/<file> paths fetched and inlined as data URLs (best-effort).
  const elements: BrowserElement[] | undefined = Array.isArray(raw.elements)
    ? (raw.elements as Array<Record<string, unknown>>).map((e, i) => ({
        index: typeof e.index === "number" ? e.index - 1 : i,
        tag: String(e.tag ?? ""),
        type: (e.type as string | null) ?? null,
        text: (e.text as string | null) ?? null,
        href: (e.href as string | null) ?? null,
        name: (e.name as string | null) ?? null,
      }))
    : undefined;
  const links =
    (raw.links as Array<{ text?: string | null; href: string }> | undefined) ??
    elements
      ?.filter((e) => e.href)
      .slice(0, 40)
      .map((e) => ({ text: e.text, href: e.href as string }));

  let screenshot: string | null = null;
  if (typeof raw.screenshot === "string" && raw.screenshot.startsWith("/shots/")) {
    try {
      const res = await fetch(`${session.host}${raw.screenshot}`, {
        headers: traffic(session),
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        screenshot = `data:image/png;base64,${buf.toString("base64")}`;
      }
    } catch {
      screenshot = null;
    }
  }

  const body: Partial<BrowserActResult> = {
    url: raw.url as string | undefined,
    title: raw.title as string | undefined,
    text: raw.text as string | undefined,
    elements,
    links,
    screenshot,
  };
  return {
    ok: true,
    url: body.url,
    title: body.title,
    text: body.text,
    elements: body.elements,
    links: body.links,
    screenshot: body.screenshot,
    summary: describe(action, params, body),
  };
}

export async function browserAct(
  userId: string,
  action: "open" | "screenshot" | "click" | "type" | "press" | "scroll" | "back" | "extract",
  params: Record<string, unknown>,
): Promise<BrowserActResult> {
  // HyperBrowser first; when its driver cannot even start in this runtime
  // (playwright-core cannot load on the edge server), or when its guard
  // refuses a host on the edge runtime's DNS view, fall back to driving
  // the same actions through the E2B sandbox machine (which applies its own
  // sandbox-appropriate guard). Other failures are reported honestly.
  try {
    // Keep subsequent tools on the handoff browser even when the primary
    // driver has recovered. The single-threaded controller enforces manual mode.
    if (process.env.E2B_API_KEY) {
      const warm = await warmSession(userId).catch((error) => {
        // A disconnected fallback should not disable an otherwise healthy primary.
        if (!process.env.HYPERBROWSER_API_KEY) throw error;
        return null;
      });
      if (warm) return withModelLimits(userId, await e2bBrowserAct(userId, action, params, warm));
    }
    const result = await hbBrowserAct(userId, action, params);
    const mapped: BrowserActResult = {
      ok: result.ok,
      error: result.error,
      url: result.url,
      title: result.title,
      text: result.text,
      elements: result.elements?.map((e) => ({
        index: e.index,
        tag: e.tag,
        type: e.type,
        text: e.text,
        href: e.href,
        name: e.name,
      })),
      links: result.links,
      screenshot: result.screenshot,
      summary: result.summary,
    };
    if (result.ok) return withModelLimits(userId, mapped);
    if (isDriverFailure(result.error) || isGuardRefusal(result.error))
      return withModelLimits(userId, await e2bBrowserAct(userId, action, params));
    return mapped;
  } catch (err) {
    if (
      err instanceof HyperBrowserUnavailableError ||
      isDriverFailure(err instanceof Error ? err.message : undefined)
    ) {
      try {
        return withModelLimits(userId, await e2bBrowserAct(userId, action, params));
      } catch (e2) {
        if (e2 instanceof BrowserUnavailableError) throw e2;
        const message = e2 instanceof Error ? e2.message : String(e2);
        return { ok: false, error: message, summary: `Browser action failed: ${message}` };
      }
    }
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message, summary: `Browser action failed: ${message}` };
  }
}

// ---------------------------------------------------------------------------
// Legacy E2B implementation (kept for runSkillScript). browserAct no longer
// uses it — HyperBrowser is the browser now.
// ---------------------------------------------------------------------------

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
