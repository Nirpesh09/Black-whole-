import {
  sharedComputer,
  claimComputer,
  readComputer,
  removeComputer,
  handoffComputer,
} from "./computer-store.server";
// HyperBrowser cloud browser for Black Whole's agents.
//
// Replaces the E2B-based browser. HyperBrowser provides real Chrome sessions
// in the cloud with stealth mode, CAPTCHA solving, and a live view URL.
// All three agents (normal, game builder, superagent) drive it through the
// same browserAct() interface in superagent-browser.server.ts.
//
// Sessions are persistent server-side at HyperBrowser. We connect via
// Playwright (playwright-core, no local browser download) to the session's
// WebSocket endpoint, perform the action, and disconnect — stateless-friendly.
//
// Env: HYPERBROWSER_API_KEY (set in Lovable env vars, never in code).

import { safeWebsiteUrl } from "./web-browse.server";

const API_BASE = "https://api.hyperbrowser.ai/api";
const SESSION_TIMEOUT_MINUTES = 30;

/** Raised when HyperBrowser is not configured or unreachable. */
export class HyperBrowserUnavailableError extends Error {}

function apiKey(): string {
  const key = process.env.HYPERBROWSER_API_KEY;
  if (!key) {
    throw new HyperBrowserUnavailableError(
      "HYPERBROWSER_API_KEY is not configured. Add it in Lovable → Settings → Environment Variables.",
    );
  }
  return key;
}

export type HBSessionInfo = {
  id: string;
  liveUrl: string;
  wsEndpoint: string;
  lastUsed: number;
};

// userId -> session info (the actual browser lives at HyperBrowser)
const sessions = new Map<string, HBSessionInfo>();

// userId -> true while the user has taken manual control of the browser.
// While set, agent browser actions refuse politely so the two don't fight.
const takeoverLocks = new Map<string, number>();

export function setBrowserTakeover(userId: string, active: boolean): void {
  if (active) takeoverLocks.set(userId, Date.now() + SESSION_TIMEOUT_MINUTES * 60000);
  else takeoverLocks.delete(userId);
}

export function isBrowserTakeover(userId: string): boolean {
  if ((takeoverLocks.get(userId) ?? 0) > Date.now()) return true;
  takeoverLocks.delete(userId);
  return false;
}

async function createSession(): Promise<HBSessionInfo> {
  const res = await fetch(`${API_BASE}/session`, {
    method: "POST",
    headers: { "x-api-key": apiKey(), "content-type": "application/json" },
    // Note: solveCaptchas is intentionally OFF — it's a paid HyperBrowser
    // feature and returns HTTP 402 on free-tier keys. Stealth mode alone
    // handles most sites fine.
    body: JSON.stringify({
      useStealth: true,
      viewOnlyLiveView: false,
      liveViewTtlSeconds: SESSION_TIMEOUT_MINUTES * 60,
      timeoutMinutes: SESSION_TIMEOUT_MINUTES,
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new HyperBrowserUnavailableError(
      `HyperBrowser session failed (HTTP ${res.status}): ${text.slice(0, 200)}`,
    );
  }
  const data = (await res.json()) as {
    id: string;
    liveUrl: string;
    wsEndpoint: string;
  };
  if (!data.id || !data.wsEndpoint) {
    throw new HyperBrowserUnavailableError("HyperBrowser returned an invalid session.");
  }
  return {
    id: data.id,
    liveUrl: data.liveUrl ?? "",
    wsEndpoint: data.wsEndpoint,
    lastUsed: Date.now(),
  };
}

async function stopSession(sessionId: string): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE}/session/${sessionId}/stop`, {
      method: "PUT",
      headers: { "x-api-key": apiKey(), "content-type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(15_000),
    });
    return response.ok || response.status === 404;
  } catch {
    return false;
  }
}

const pending = new Map<string, Promise<HBSessionInfo>>();
function acquireSession(userId: string) {
  const creating = pending.get(userId);
  if (creating) return creating;
  const next = loadSession(userId).finally(() => pending.delete(userId));
  pending.set(userId, next);
  return next;
}

export async function openComputer(userId: string) {
  const session = await acquireSession(userId);
  let url: URL;
  try {
    url = new URL(session.liveUrl);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "app.hyperbrowser.ai" ||
      url.pathname !== "/live" ||
      !url.searchParams.get("token")
    )
      throw new Error();
  } catch {
    await hbCloseSession(userId, session.id);
    throw new Error("Interactive browser unavailable.");
  }
  return { liveUrl: url.href, takeover: isBrowserTakeover(userId), sessionId: session.id };
}

export async function controlComputer(userId: string, id: string, active: boolean) {
  if (sharedComputer()) await handoffComputer(userId, id, active);
  else if (sessions.get(userId)?.id !== id)
    throw new Error("Computer session changed. Reconnect before taking control.");
  setBrowserTakeover(userId, active);
  return { takeover: active };
}

async function loadSession(userId: string): Promise<HBSessionInfo> {
  const lease = sharedComputer() ? await readComputer(userId) : null;
  const existing = sharedComputer() ? lease && { id: lease.session_id } : sessions.get(userId);
  if (sharedComputer()) setBrowserTakeover(userId, lease?.manual === true);
  if (existing) {
    // Never replace a running computer on a transient provider error.
    // Verify the session is still alive at HyperBrowser
    try {
      const res = await fetch(`${API_BASE}/session/${existing.id}`, {
        headers: { "x-api-key": apiKey() },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const data = (await res.json()) as Partial<HBSessionInfo> & { status?: string };
        if (data.status === "active") {
          const cached = sessions.get(userId);
          const prior = cached?.id === existing.id ? cached : undefined;
          const wsEndpoint = data.wsEndpoint ?? prior?.wsEndpoint;
          if (!wsEndpoint) throw new Error("Session connection unavailable");
          const current = {
            id: existing.id,
            lastUsed: Date.now(),
            liveUrl: data.liveUrl ?? prior?.liveUrl ?? "",
            wsEndpoint,
          };
          sessions.set(userId, current);
          return current;
        }
      } else if (res.status !== 404) throw new Error();
    } catch {
      throw new Error("Cannot confirm the browser session. Retry shortly.");
    }
    setBrowserTakeover(userId, false);
    sessions.delete(userId);
    if (sharedComputer()) await removeComputer(userId, existing.id);
    void stopSession(existing.id);
  }
  const fresh = await createSession();
  if (sharedComputer()) {
    let claimed = false;
    try {
      claimed = await claimComputer(userId, fresh.id, SESSION_TIMEOUT_MINUTES * 60000);
    } finally {
      if (!claimed) await stopSession(fresh.id);
    }
    if (!claimed) throw new Error("Another worker started the computer. Reconnect to join it.");
  }
  sessions.set(userId, fresh);
  return fresh;
}

export type HBElement = {
  index: number;
  tag: string;
  type?: string | null;
  text?: string | null;
  href?: string | null;
  name?: string | null;
};

export type HBActResult = {
  ok: boolean;
  error?: string;
  url?: string;
  title?: string;
  text?: string;
  elements?: HBElement[];
  links?: { text?: string | null; href: string }[];
  screenshot?: string | null;
  liveUrl?: string;
  summary: string;
};

async function collectElements(page: import("playwright-core").Page): Promise<HBElement[]> {
  try {
    return await page.evaluate(() => {
      const out: HBElement[] = [];
      const els = document.querySelectorAll(
        'a[href], button, input, select, textarea, [role="button"], [role="link"]',
      );
      els.forEach((el, i) => {
        if (i >= 80) return;
        const htmlEl = el as HTMLElement;
        const rect = htmlEl.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;
        out.push({
          index: out.length,
          tag: el.tagName.toLowerCase(),
          type: (el as HTMLInputElement).type ?? null,
          text: (htmlEl.innerText ?? htmlEl.textContent ?? "").trim().slice(0, 60) || null,
          href: (el as HTMLAnchorElement).href ?? null,
          name:
            htmlEl.getAttribute("aria-label") ??
            (el as HTMLInputElement).placeholder ??
            (el as HTMLInputElement).name ??
            null,
        });
      });
      return out;
    });
  } catch {
    return [];
  }
}

async function resolveTarget(
  page: import("playwright-core").Page,
  elements: HBElement[],
  target: number | string,
): Promise<string> {
  if (typeof target === "number") {
    const el = elements[target];
    if (!el) throw new Error(`No element with index ${target}.`);
    // Re-query by a stable selector
    return `__hb_idx_${target}`;
  }
  return target as string;
}

/**
 * Perform one browser action for a user via HyperBrowser.
 * Mirrors the browserAct() interface so all agent tools keep working.
 */
export async function hbBrowserAct(
  userId: string,
  action: "open" | "screenshot" | "click" | "type" | "press" | "scroll" | "back" | "extract",
  params: Record<string, unknown>,
): Promise<HBActResult> {
  if (sharedComputer() ? (await readComputer(userId))?.manual : isBrowserTakeover(userId)) {
    return {
      ok: false,
      error: "User has taken control of the browser.",
      summary:
        "The user has taken manual control of the browser. Do not act until they release it — tell them you're waiting.",
    };
  }

  if (action === "open") {
    const raw = String(params.url ?? "");
    try {
      params = { ...params, url: (await safeWebsiteUrl(raw)).toString() };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: message, summary: `Refused to open ${raw}: ${message}` };
    }
  }

  let session: HBSessionInfo;
  try {
    session = await acquireSession(userId);
  } catch (err) {
    if (err instanceof HyperBrowserUnavailableError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message, summary: `Browser unavailable: ${message}` };
  }

  // The Node browser driver must not initialize while the site's route tree
  // loads. Its filesystem-dependent startup can fail in hosted runtimes and
  // otherwise prevent every page (not only browser actions) from opening.
  let browser: import("playwright-core").Browser;
  try {
    const { chromium } = await import("playwright-core");
    browser = await chromium.connectOverCDP(session.wsEndpoint, { timeout: 30_000 });
  } catch {
    // CDP exceptions can contain the credential-bearing WebSocket URL.
    return {
      ok: false,
      error: "Browser connection failed: could not connect over CDP",
      summary: "Could not connect to the browser. Reconnect and retry.",
    };
  }
  try {
    const context = browser.contexts()[0] ?? (await browser.newContext());
    const page = context.pages()[0] ?? (await context.newPage());

    let elements: HBElement[] = [];

    const lease = sharedComputer() ? await readComputer(userId) : null;
    if (
      sharedComputer()
        ? lease?.session_id !== session.id || lease.manual
        : isBrowserTakeover(userId) || sessions.get(userId)?.id !== session.id
    )
      return {
        ok: false,
        error: "Browser handed off.",
        summary: "Wait for the user to release the computer.",
      };
    switch (action) {
      case "open": {
        const url = String(params.url ?? "");
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
        await page.waitForTimeout(1500);
        break;
      }
      case "click": {
        elements = await collectElements(page);
        const target = params.element as number | string;
        if (typeof target === "number") {
          const el = elements[target];
          if (!el) throw new Error(`No element with index ${target}.`);
          // Click via evaluate using the live DOM order
          await page.evaluate((idx: number) => {
            const els = Array.from(
              document.querySelectorAll(
                'a[href], button, input, select, textarea, [role="button"], [role="link"]',
              ),
            ).filter((e) => {
              const r = (e as HTMLElement).getBoundingClientRect();
              return r.width !== 0 || r.height !== 0;
            });
            (els[idx] as HTMLElement)?.click();
          }, target);
        } else {
          await page.click(target as string, { timeout: 15_000 });
        }
        await page.waitForTimeout(1500);
        break;
      }
      case "type": {
        const target = params.element as number | string;
        const text = String(params.text ?? "");
        if (typeof target === "number") {
          await page.evaluate(
            ({ idx, val }: { idx: number; val: string }) => {
              const els = Array.from(
                document.querySelectorAll(
                  'a[href], button, input, select, textarea, [role="button"], [role="link"]',
                ),
              ).filter((e) => {
                const r = (e as HTMLElement).getBoundingClientRect();
                return r.width !== 0 || r.height !== 0;
              });
              const el = els[idx] as HTMLInputElement | HTMLTextAreaElement | null;
              if (el) {
                el.focus();
                el.value = val;
                el.dispatchEvent(new Event("input", { bubbles: true }));
                el.dispatchEvent(new Event("change", { bubbles: true }));
              }
            },
            { idx: target, val: text },
          );
          if (params.press_enter) {
            await page.keyboard.press("Enter");
          }
        } else {
          await page.fill(target as string, text, { timeout: 15_000 });
          if (params.press_enter) await page.press(target as string, "Enter");
        }
        await page.waitForTimeout(1000);
        break;
      }
      case "press": {
        const key = String(params.key ?? "Enter");
        await page.keyboard.press(key);
        await page.waitForTimeout(1000);
        break;
      }
      case "scroll": {
        const direction = params.direction === "up" ? "up" : "down";
        const times = Math.min(5, Math.max(1, Number(params.times ?? 1)));
        for (let i = 0; i < times; i++) {
          await page.mouse.wheel(0, direction === "down" ? 600 : -600);
          await page.waitForTimeout(400);
        }
        break;
      }
      case "back": {
        await page.goBack({ timeout: 15_000 }).catch(() => undefined);
        await page.waitForTimeout(1000);
        break;
      }
      case "extract":
      case "screenshot": {
        // No navigation — just capture current state below
        break;
      }
    }

    // Fresh state after the action
    elements = await collectElements(page);
    const url = page.url();
    const title = await page.title().catch(() => "");
    const text = await page
      .evaluate(() => document.body?.innerText?.slice(0, 8000) ?? "")
      .catch(() => "");
    const links = elements
      .filter((e) => e.href)
      .slice(0, 40)
      .map((e) => ({ text: e.text, href: e.href as string }));

    let screenshot: string | null = null;
    try {
      const buf = await page.screenshot({ type: "png", timeout: 15_000 });
      screenshot = `data:image/png;base64,${buf.toString("base64")}`;
    } catch {
      // screenshot is best-effort
    }

    session.lastUsed = Date.now();
    return {
      ok: true,
      url,
      title,
      text,
      elements,
      links,
      screenshot,

      summary: `Browser at ${url} — ${elements.length} interactive elements found.`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message, summary: `Browser action failed: ${message}` };
  } finally {
    await browser.close().catch(() => undefined);
  }
}

/** Stop and forget a user's browser session (frees HyperBrowser credits). */
export async function hbCloseSession(userId: string, expectedId?: string): Promise<void> {
  const id = sharedComputer() ? (await readComputer(userId))?.session_id : sessions.get(userId)?.id;
  if (expectedId && id !== expectedId)
    throw new Error("Computer session changed. Reconnect first.");
  if (!id) return;
  const stopped = await stopSession(id);
  if (!stopped && expectedId)
    throw new Error("Provider did not confirm session closure. Retry ending the session.");
  if (sharedComputer()) await removeComputer(userId, id);
  if (sessions.get(userId)?.id === id) sessions.delete(userId);
  setBrowserTakeover(userId, false);
}
