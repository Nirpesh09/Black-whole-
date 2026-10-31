// ---------------------------------------------------------------------------
// Ad provider configuration.
//
// Black Whole ships with Google AdSense as the default in-page network. Other
// networks (Monetag, Adsterra, Infolinks, Media.net, a direct sponsor, …) need
// the same two things: a container element and their loader script. This module
// keeps that choice in one env flag so switching networks never means editing
// components.
//
//   VITE_AD_PROVIDER          adsense (default) | custom | none
//   VITE_AD_CUSTOM_SCRIPT_SRC loader URL for the chosen network, e.g.
//                             https://libtl.com/sdk.js  (Monetag)
//                             https://pl12345678.profitableratecpm.com/xx/yy/zz/invoke.js (Adsterra)
//   VITE_AD_CUSTOM_SLOT_ID    id/zone the network told you to put on the div
//   VITE_AD_CUSTOM_GLOBAL     optional global function the loader exposes and
//                             that must be called after mount, e.g. show_1234567
//
// Nothing here is secret: every value is a public publisher/zone identifier that
// ships to the browser anyway. Keep private API keys out of it.
// ---------------------------------------------------------------------------

export type AdProvider = "adsense" | "custom" | "none";

function readProvider(): AdProvider {
  const raw = (import.meta.env.VITE_AD_PROVIDER ?? "").trim().toLowerCase();
  if (raw === "none" || raw === "off" || raw === "false") return "none";
  if (raw === "custom" || raw === "monetag" || raw === "adsterra" || raw === "infolinks" || raw === "media.net")
    return "custom";
  return "adsense";
}

export const AD_PROVIDER: AdProvider = readProvider();

export const CUSTOM_AD_SCRIPT_SRC: string = (import.meta.env.VITE_AD_CUSTOM_SCRIPT_SRC ?? "").trim();
export const CUSTOM_AD_SLOT_ID: string = (import.meta.env.VITE_AD_CUSTOM_SLOT_ID ?? "").trim();
export const CUSTOM_AD_GLOBAL: string = (import.meta.env.VITE_AD_CUSTOM_GLOBAL ?? "").trim();

/** True when the custom provider has enough configuration to render anything. */
export function isCustomAdConfigured(): boolean {
  return AD_PROVIDER === "custom" && CUSTOM_AD_SLOT_ID !== "";
}

/**
 * Inject the custom network loader once per page. Resolves when the script has
 * loaded (or immediately if it already did). Safe to call from every slot.
 */
let loaderPromise: Promise<void> | null = null;

export function loadCustomAdScript(): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  if (loaderPromise) return loaderPromise;
  if (!CUSTOM_AD_SCRIPT_SRC) return Promise.resolve();

  loaderPromise = new Promise<void>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[data-bw-ad-src="${CUSTOM_AD_SCRIPT_SRC}"]`,
    );
    if (existing) {
      resolve();
      return;
    }
    const s = document.createElement("script");
    s.src = CUSTOM_AD_SCRIPT_SRC;
    s.async = true;
    s.dataset.bwAdSrc = CUSTOM_AD_SCRIPT_SRC;
    s.onload = () => resolve();
    s.onerror = () => resolve();
    document.head.appendChild(s);
  });

  return loaderPromise;
}
