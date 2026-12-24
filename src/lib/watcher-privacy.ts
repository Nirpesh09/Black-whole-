// Telemetry is a trust boundary: never upload arbitrary URL, text or stack data.
// Fixed labels are deliberately returned instead of attempting to redact every
// possible spelling/encoding of a credential.
const ORIGIN = "https://blackwhole.online";
const ROUTES = new Set([
  "auth",
  "login",
  "signup",
  "reset-password",
  "verify",
  "api",
  "dashboard",
  "workspace",
  "agent",
  "docs",
  "pricing",
  "blog",
  "settings",
  "examples",
  "admin",
  "usage",
  "account",
  "terms",
  "privacy",
  "contact",
  "about",
  "projects",
  "games",
  "billing",
  "onboarding",
  "shared",
  "publish",
]);
export function watcherRoute(value?: string): string {
  if (!value) return "/other";
  try {
    if (value.startsWith("//")) return "/other";
    const url = new URL(value, ORIGIN);
    if (!["https://blackwhole.online", "https://www.blackwhole.online"].includes(url.origin))
      return "/other";
    if (url.pathname === "/") return "/";
    const first = url.pathname.split("/")[1];
    return ROUTES.has(first) ? "/" + first : "/other";
  } catch {
    return "/other";
  }
}

const SOURCE_HOSTS = new Set([
  "google.com",
  "www.google.com",
  "bing.com",
  "www.bing.com",
  "github.com",
  "chatgpt.com",
  "facebook.com",
  "www.facebook.com",
  "reddit.com",
  "www.reddit.com",
  "linkedin.com",
  "www.linkedin.com",
]);
export function watcherReferrer(value?: string): string | undefined {
  if (!value) return undefined;
  if (value === "external" || value === "internal" || SOURCE_HOSTS.has(value)) return value;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return "external";
    if (["blackwhole.online", "www.blackwhole.online"].includes(url.hostname)) return "internal";
    return SOURCE_HOSTS.has(url.hostname) ? url.hostname : "external";
  } catch {
    return "external";
  }
}

const DIAGNOSTICS: Array<[RegExp, string]> = [
  [
    /ResizeObserver loop|chrome-extension:|moz-extension:|safari-extension:|Script error\.?$|AbortError|signal is aborted|googletag|adsbygoogle|pagead|doubleclick|turnstile|challenges\.cloudflare/i,
    "Ignored browser noise",
  ],
  [
    /React error #418|Minified React error #418|hydration (?:mismatch|failed)|server rendered HTML/i,
    "React hydration mismatch (418)",
  ],
  [/ChunkLoadError|Loading chunk .* failed|dynamically imported module/i, "ChunkLoadError"],
  [/Failed to fetch|NetworkError|Load failed/i, "NetworkError"],
  [
    /no eligible|provider capacity|quota|insufficient (?:funds|balance)|rate limit/i,
    "Agent provider capacity unavailable",
  ],
  [/Could not start background agent run/i, "Could not start background agent run"],
  [/Background agent run failed/i, "Background agent run failed"],
  [/Could not mint signed preview URL/i, "Could not mint signed preview URL"],
  [/TypeError/i, "Client TypeError"],
  [/RangeError/i, "Client RangeError"],
  [/SyntaxError/i, "Client SyntaxError"],
  [/ReferenceError/i, "Client ReferenceError"],
];
const LABELS = new Set([...DIAGNOSTICS.map(([, label]) => label), "Client error"]);
export function watcherMessage(raw: string): string {
  if (LABELS.has(raw)) return raw;
  for (const [pattern, label] of DIAGNOSTICS) if (pattern.test(raw)) return label;
  return "Client error";
}

const ACTIONS = new Set([
  "project_created",
  "project_published",
  "sign_in",
  "sign_up",
  "sign_out",
  "preview_opened",
  "agent_started",
  "agent_completed",
]);
export function watcherAction(raw: string): string {
  return ACTIONS.has(raw) ? raw : "other";
}
