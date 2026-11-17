/**
 * Post-auth navigation compatibility helper.
 *
 * The signed-in app lives on https://app.blackwhole.online while the
 * marketing site stays on https://blackwhole.online. After a successful
 * sign-in must stay on the origin that stored its session: localStorage
 * cannot carry it from the marketing host to the app host. All existing
 * callers already fall back to same-origin router navigation when this
 * helper returns false. New sign-ins can start on the app host, but never
 * move an established session across hosts without a secure handoff.
 */

export const APP_HOST = "app.blackwhole.online";
export const MAIN_HOST = "blackwhole.online";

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
 * Always use the caller's same-origin router fallback after authentication.
 * Kept for compatibility with email, Google, GitHub and one-tap callers.
 */
export function redirectToAppSubdomain(_path: string): boolean {
  return false;
}
