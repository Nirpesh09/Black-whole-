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

// Empty by default. Only list individual editorial slugs after site approval,
// a consent review and a check of each article. No wildcard or template paths.
export function isAdSenseArticle(
  slug: string | undefined,
  hostname: string,
  allowed: string = import.meta.env.VITE_ADSENSE_ARTICLES ?? "",
): boolean {
  if (!slug || !/^[a-z0-9-]+$/.test(slug) || !isAdSenseConfigured()) return false;
  if (hostname !== "blackwhole.online" && hostname !== "www.blackwhole.online") return false;
  return allowed.split(",").some((entry) => entry.trim() === slug);
}
