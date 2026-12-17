// Invisible bot gate — shared types + pure risk scoring.
//
// Normal humans never see the Cloudflare checkbox. The backend scores
// request + interaction signals; only traffic that looks like a cheap bot
// is sent to the dedicated /verify page where the checkbox lives.
//
// Telemetry is client-reported and therefore spoofable: it is ONE signal,
// never sole proof of humanity. A sophisticated bot that fakes slow,
// human-like telemetry can still pass this layer — Turnstile (on /verify),
// per-IP rate limits and account lockout remain the backstops. The goal is
// stopping cheap bots (instant scripted clicks, headless browsers, form
// fillers) without taxing every real person with a checkbox.

export interface BotTelemetry {
  /** Milliseconds from page load to this assessment/submit. */
  msSinceLoad: number;
  pointerMoves: number;
  pointerDowns: number;
  keyDowns: number;
  touches: number;
  scrolls: number;
  /** navigator.webdriver — true under most automation drivers. */
  webdriver: boolean;
  /** navigator.languages length (0 is unusual for a real browser). */
  languageCount: number;
  /** Hidden honeypot field was filled — only form-filling bots do this. */
  honeypotFilled: boolean;
}

export interface BotRequestSignals {
  userAgent: string;
  acceptLanguage: string | null;
  /** Auth attempts from this IP in the last 15 minutes (velocity). */
  ipAttempts15m: number;
}

export interface BotRiskVerdict {
  score: number;
  /** true = send to /verify checkbox page; false = let through silently. */
  challenge: boolean;
  reasons: string[];
}

/** Score at/above which traffic must complete the Cloudflare checkbox. */
export const BOT_CHALLENGE_THRESHOLD = 50;

const AUTOMATION_UA =
  /headless|phantom|selenium|puppeteer|playwright|webdriver|curl\/|wget\/|python-requests|python-urllib|go-http-client|okhttp|libwww|scrapy|httpclient/i;
const GENERIC_BOT_UA = /\b(bot|crawler|spider|slurp|bingpreview|facebookexternalhit)\b/i;

/**
 * Score one auth attempt. Missing telemetry alone (+25) never challenges a
 * normal browser — it must combine with something else (instant submit,
 * automation UA, velocity, zero interaction). A slow human with ordinary
 * pointer/keyboard/touch activity scores ~0.
 */
export function scoreBotRisk(
  signals: BotRequestSignals,
  telemetry: BotTelemetry | null,
): BotRiskVerdict {
  let score = 0;
  const reasons: string[] = [];
  const add = (points: number, reason: string) => {
    score += points;
    reasons.push(reason);
  };

  const ua = signals.userAgent.trim();
  if (!ua) add(40, "missing-user-agent");
  else if (AUTOMATION_UA.test(ua)) add(60, "automation-user-agent");
  else if (GENERIC_BOT_UA.test(ua)) add(50, "bot-user-agent");

  if (!signals.acceptLanguage) add(15, "missing-accept-language");

  if (signals.ipAttempts15m >= 10) add(30, "ip-velocity-high");
  else if (signals.ipAttempts15m >= 5) add(15, "ip-velocity");

  if (!telemetry) {
    // Direct API/scripted posts send no telemetry. Alone this is not proof
    // (a privacy browser may block the collector), so it stays below the
    // threshold unless other signals agree.
    add(25, "no-telemetry");
  } else {
    if (telemetry.honeypotFilled) add(100, "honeypot-filled");
    if (telemetry.webdriver) add(60, "webdriver");
    if (telemetry.languageCount === 0) add(10, "no-languages");

    // "Clicked Get Started / submitted in one instant click" — the exact
    // cheap-bot pattern: page loads and the auth attempt fires immediately.
    if (telemetry.msSinceLoad < 800) add(35, "instant-submit");
    else if (telemetry.msSinceLoad < 2000) add(15, "very-fast-submit");

    const interactions =
      telemetry.pointerMoves +
      telemetry.pointerDowns +
      telemetry.keyDowns +
      telemetry.touches +
      telemetry.scrolls;
    if (interactions === 0) {
      add(25, "zero-interaction");
    } else if (
      telemetry.pointerMoves === 0 &&
      telemetry.keyDowns === 0 &&
      telemetry.touches === 0 &&
      telemetry.scrolls === 0
    ) {
      // A lone synthetic click with no movement, typing, touch or scroll.
      // Fast autofill users land here too, so this stays a small weight:
      // instant(35) + synthetic-click(10) = 45, still under threshold.
      add(10, "synthetic-click-only");
    }
  }

  return { score, challenge: score >= BOT_CHALLENGE_THRESHOLD, reasons };
}

/** Only same-origin absolute paths may be used as post-verify returns. */
export function safeReturnPath(raw: string | null | undefined): string {
  if (!raw) return "/auth";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/auth";
  // Control characters / whitespace can smuggle scheme-relative URLs in
  // some browsers; reject anything that is not a plain path+query.
  if (/[\s\u0000-\u001f\u007f]/.test(raw)) return "/auth";
  if (raw.startsWith("/verify")) return "/auth"; // never loop back to verify
  return raw;
}
