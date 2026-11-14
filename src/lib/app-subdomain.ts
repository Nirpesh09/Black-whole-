/**
 * App-subdomain hop after sign-in / sign-up.
 *
 * The signed-in app lives on https://app.blackwhole.online while the
 * marketing site stays on https://blackwhole.online. After a successful
 * sign-in or sign-up that lands on the main host, the browser hops to the
 * app subdomain with the intended path preserved (default /dashboard).
 *
 * Safety rules (login must never break if the subdomain is not ready yet):
 * - The hop fires ONLY when the current host is exactly blackwhole.online.
 *   Any other host (app.blackwhole.online, localhost, previews) stays put
 *   and the caller navigates in-app instead.
 * - The intended path must be a safe same-origin path. Anything else
 *   (absolute URL, protocol-relative URL, empty) falls back to /dashboard
 *   so ?redirect= can never bounce a user to an arbitrary external site.
 * - Bounce guard: if the subdomain is not configured yet it 302s back to
 *   the main host, which would otherwise loop the hop forever. Before
 *   leaving we stamp sessionStorage; if we land back on the main host
 *   with a fresh stamp we stay on the working host instead of hopping
 *   again. The stamp expires after a couple of minutes, so a later
 *   sign-in retries the hop once the subdomain is live.
 *
 * This module is client-only: every function is a no-op (returns false)
 * during SSR, where there is no window to navigate.
 */

export const APP_HOST = "app.blackwhole.online";
export const MAIN_HOST = "blackwhole.online";

const BOUNCE_GUARD_KEY = "warp_app_redirect_guard";
/** A hop attempt counts as "just bounced back" for this long. */
const BOUNCE_GUARD_TTL_MS = 120_000;

/**
 * Only allow safe same-origin paths as an app destination.
 * Mirrors the safeRedirect guard on the /auth route.
 */
export function safeAppPath(raw?: string | null): string {
  if (!raw || raw === "/") return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

/**
 * Hop the browser to the app subdomain with the given intended path.
 *
 * Returns true when a cross-host navigation was started (the caller must
 * NOT navigate in-app afterwards). Returns false when no hop happened —
 * already on the app host, not on the main host, SSR, or a fresh bounce
 * guard — and the caller should navigate in-app as before.
 */
export function redirectToAppSubdomain(path: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.location.hostname !== MAIN_HOST) return false;

    const now = Date.now();
    const stamped = Number(sessionStorage.getItem(BOUNCE_GUARD_KEY) || 0);
    if (stamped && now - stamped < BOUNCE_GUARD_TTL_MS) {
      // The subdomain just bounced us back here (not configured yet).
      // Stay on the working host so sign-in keeps working.
      return false;
    }

    sessionStorage.setItem(BOUNCE_GUARD_KEY, String(now));
    window.location.assign(`https://${APP_HOST}${safeAppPath(path)}`);
    return true;
  } catch {
    // Storage or navigation unavailable: stay on the working host.
    return false;
  }
}
