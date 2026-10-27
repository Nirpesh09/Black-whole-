/**
 * Two-surface split:
 *  - blackwhole.online / www.blackwhole.online — the public marketing site
 *    (homepage, pricing, docs, everything a visitor sees before signing up).
 *  - app.blackwhole.online — the signed-in app (auth, dashboard, workspace,
 *    agent, GitHub, settings).
 *
 * Previews (localhost, *.lovable.app) are neither host, so every helper
 * returns false there and the preview keeps working on a single origin.
 */
export const APP_HOST = "app.blackwhole.online";

const MARKETING_HOSTS = new Set(["blackwhole.online", "www.blackwhole.online"]);

export function isAppHost(): boolean {
  return typeof window !== "undefined" && window.location.hostname === APP_HOST;
}

export function isMarketingHost(): boolean {
  return typeof window !== "undefined" && MARKETING_HOSTS.has(window.location.hostname);
}

/** Absolute URL on the app subdomain. `path` must start with "/". */
export function appUrl(path: string): string {
  return `https://${APP_HOST}${path}`;
}
