// ---------------------------------------------------------------------------
// Google AdSense plumbing.
//
// ADSENSE_PUBLISHER_ID is a placeholder until the real AdSense account is
// approved. AdSlot renders nothing while the placeholder is active, so no
// broken/invalid ad requests ever leave the page.
// ---------------------------------------------------------------------------

// Served from /ads.txt (src/lib/apex-meta-files.ts): pub-3649936420461243.
// This is a public identifier (also served from /ads.txt), not a secret.
export const ADSENSE_PUBLISHER_ID = "ca-pub-3649936420461243";

// Keep the placeholder check as a safety net in case the ID is ever reverted.
const PLACEHOLDER_IDS = new Set(["ca-pub-0000000000000000", "ca-pub-XXXXXXXXXXXXXXXX", ""]);

/** True only when a real publisher ID has been configured. */
export function isAdSenseConfigured(): boolean {
  const id = ADSENSE_PUBLISHER_ID.trim();
  return id !== "" && !PLACEHOLDER_IDS.has(id) && /^ca-pub-\d{16}$/.test(id);
}

/** AdSense script URL for the configured publisher. */
export function adSenseScriptSrc(): string {
  return `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
    ADSENSE_PUBLISHER_ID,
  )}`;
}

/**
 * Head-script descriptor for the AdSense loader, for a route's TanStack
 * `head()` `scripts` list (rendered into SSR HTML by <HeadContent />).
 *
 * Only monetised (indexable) blog posts pass `enabled: true`; thin/noindexed
 * posts and every non-content route get no loader. The loader tag is present
 * in served HTML regardless of cookie consent so an AdSense reviewer who
 * never grants consent can still see the ad code on the page. No ad unit is
 * rendered and no `adsbygoogle.push()` happens until ad consent is granted
 * (see AdUnit), and Google Consent Mode defaults stay denied until then
 * (see __root.tsx), so no personalised ad request is made pre-consent.
 * Tradeoff: fetching the loader itself is still a request to Google before
 * consent — that is the deliberate cost of reviewer-visible ad code.
 *
 * Dedupe: AdUnit's consent-time injection checks for an existing
 * `script[src*="adsbygoogle.js"]` before appending one, so this SSR tag is
 * never loaded twice.
 */
export function adSenseLoaderHeadScripts(
  enabled: boolean,
): Array<{ src: string; async: true; crossOrigin: "anonymous" }> {
  if (!enabled || !isAdSenseConfigured()) return [];
  return [{ src: adSenseScriptSrc(), async: true, crossOrigin: "anonymous" }];
}
