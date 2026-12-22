export { APP_HOST } from "./app-host";
export const MAIN_HOST = "blackwhole.online";

/** Keep return URLs local, including after browser dot-segment normalization. */
export function safeAppPath(raw?: string | null): string {
  const fallback = "/dashboard";
  if (!raw?.startsWith("/") || raw.startsWith("//") || /[\\\s]/.test(raw)) return fallback;
  try {
    const url = new URL(raw, "https://blackwhole.online");
    const path = decodeURIComponent(url.pathname);
    if (
      path.startsWith("//") ||
      path.includes("\\") ||
      /^\/(?:$|auth|onboarding|verify|reset-password|forgot-password)(?:[/?#]|$)/i.test(path)
    )
      return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

export function takeLoginDestination(fallback?: string) {
  try {
    const stored = sessionStorage.getItem("warp_auth_redirect");
    sessionStorage.removeItem("warp_auth_redirect");
    return safeAppPath(fallback ?? stored);
  } catch {
    return safeAppPath(fallback);
  }
}

/** Never move a localStorage session to a different origin after authentication. */
export function redirectToAppSubdomain(_path: string): boolean {
  return false;
}
