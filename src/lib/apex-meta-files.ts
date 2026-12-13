// Apex robots.txt / ads.txt, served from app code — NOT static files.
//
// Why not public/robots.txt + public/ads.txt: the platform serves public/
// assets for EVERY host before app code runs, so tenant subdomains
// (tutorsphere.blackwhole.online/robots.txt) answered with the apex crawl
// rules and the apex ad-seller record, and the tenant interception in
// site-platform.request.server.ts never executed (live check 2026-12-12).
// With no static file to shadow them, /robots.txt and /ads.txt reach the
// worker: handleSiteRequest intercepts tenant hosts (disallow-all robots,
// empty ads.txt) and the apex/app hosts fall through to the server routes
// (src/routes/robots[.]txt.ts, src/routes/ads[.]txt.ts) serving the exact
// content below.
//
// The strings are byte-identical to the static files they replace
// (sha256 pinned in src/lib/__tests__/apex-meta-files.test.ts). The ads.txt
// publisher ID must stay in sync with ADSENSE_PUBLISHER_ID in
// src/lib/adsense.ts.

export const APEX_ROBOTS_TXT = "# User-published sites (/p/, /s/, tenant subdomains) are user-generated\n# content and stay out of the index: they are noindexed at serving time and\n# disallowed here for every crawler, including the AdSense crawler.\n# Mediapartners-Google mirrors the * rules exactly — it is not unrestricted.\n\nUser-agent: Mediapartners-Google\nAllow: /\nAllow: /pricing\nAllow: /about\nAllow: /docs\nAllow: /faq\nAllow: /contact\nAllow: /adsense-policy\nAllow: /privacy\nAllow: /terms\nAllow: /guides\nAllow: /examples\nAllow: /features\nAllow: /how-it-works\nAllow: /refunds\nAllow: /blog\nDisallow: /api/\nDisallow: /agent/api/\nDisallow: /.mcp/\nDisallow: /workspace/\nDisallow: /settings\nDisallow: /owner\nDisallow: /admin\nDisallow: /usage\nDisallow: /agent/\nDisallow: /auth\nDisallow: /forgot-password\nDisallow: /reset-password\nDisallow: /dashboard\nDisallow: /p/\nDisallow: /s/\n\nUser-agent: *\nAllow: /\nAllow: /pricing\nAllow: /about\nAllow: /docs\nAllow: /faq\nAllow: /contact\nAllow: /adsense-policy\nAllow: /privacy\nAllow: /terms\nAllow: /guides\nAllow: /examples\nAllow: /features\nAllow: /how-it-works\nAllow: /refunds\nAllow: /blog\n# Keep authenticated areas, login forms, internal APIs and user-published\n# sites out of search results.\nDisallow: /api/\nDisallow: /agent/api/\nDisallow: /.mcp/\nDisallow: /workspace/\nDisallow: /settings\nDisallow: /owner\nDisallow: /admin\nDisallow: /usage\nDisallow: /agent/\nDisallow: /auth\nDisallow: /forgot-password\nDisallow: /reset-password\nDisallow: /dashboard\nDisallow: /p/\nDisallow: /s/\n\n# Crawl-delay hint for polite bots\nCrawl-delay: 2\n\nSitemap: https://blackwhole.online/sitemap.xml\n";

export const APEX_ADS_TXT = "# ads.txt — authorized digital sellers for blackwhole.online\n# Publisher ID on file: pub-3649936420461243. If this ever changes,\n# update this file AND src/lib/adsense.ts together.\ngoogle.com, pub-3649936420461243, DIRECT, f08c47fec0942fa0\n\n# ── Extra networks (uncomment the line you actually get approved for) ────────\n# Ad networks below are alternatives/backups while AdSense review runs.\n# Only listed sellers are authorised to sell your inventory, so keep this file\n# in sync with VITE_AD_PROVIDER in the environment.\n#\n# Monetag (no ads.txt record required — in-page script only)\n# Adsterra:\n# adsterra.com, PUBLISHER_ID, DIRECT\n# Media.net:\n# media.net, PUBLISHER_ID, DIRECT\n# Ezoic / Google MCM (needs 250k monthly users since Feb 2026):\n# google.com, pub-3649936420461243, RESELLER, f08c47fec0942fa0\n# ezoic.com, 0000, RESELLER\n";

/** Apex meta-file response (robots.txt / ads.txt) for app hosts. */
export function apexMetaFileResponse(body: string): Response {
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
