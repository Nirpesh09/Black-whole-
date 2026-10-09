// ---------------------------------------------------------------------------
// Google AdSense plumbing.
//
// ADSENSE_PUBLISHER_ID is a placeholder until the real AdSense account is
// approved. AdSlot renders nothing while the placeholder is active, so no
// broken/invalid ad requests ever leave the page.
// ---------------------------------------------------------------------------

// Found in the repo's public/ads.txt (2026-10-09): pub-3649936420461243.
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
