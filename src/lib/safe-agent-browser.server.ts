import { browserAct, type BrowserActResult } from "./superagent-browser.server";
import { safeWebsiteUrl } from "./web-browse.server";

/**
 * Remote Chromium has its own network and can make requests that the app
 * cannot pin or validate (redirects, iframes, scripts, service workers, WS).
 * Enable remote interactive actions only after the operator verifies a
 * public-internet-only egress firewall on ALL configured browser backends.
 * Read-only browse/fetch remain available via the pinned HTTP transport.
 */
export async function safeAgentBrowserAct(
  userId: string,
  action: Parameters<typeof browserAct>[1],
  params: Parameters<typeof browserAct>[2],
): Promise<BrowserActResult> {
  if (process.env.BW_BROWSER_PUBLIC_EGRESS_VERIFIED !== "1") {
    return {
      ok: false,
      error: "Interactive browser security configuration is not verified.",
      summary:
        "Interactive browser is unavailable. Use read-only public browsing or fetch instead.",
    };
  }
  if ((action === "open" || action === "screenshot") && params.url) {
    try {
      params = { ...params, url: (await safeWebsiteUrl(String(params.url))).toString() };
    } catch {
      return {
        ok: false,
        error: "Only publicly reachable HTTP websites are allowed.",
        summary: "Browser navigation blocked.",
      };
    }
  }
  return browserAct(userId, action, params);
}
