/**
 * Security headers — the single source of truth for the app and for `public/_headers`.
 *
 * `public/_headers` is a Cloudflare Pages / Netlify convention. This project deploys
 * to Vercel through Nitro (`nitro.preset = "vercel"`), which never reads that file, so
 * the headers documented in DOCS.md §14 were not being applied at all. They are now
 * emitted two ways from this one definition:
 *
 *   1. Nitro `routeRules` (see `vite.config.ts`) — production, on every Nitro preset.
 *      Verified in the Vercel build output: Nitro compiles these into edge-level
 *      `routes[].headers` in `.vercel/output/config.json`, so they are applied by the
 *      Vercel edge before any server code runs, with `/p/(.*)` matched ahead of
 *      `/(.*)`. A separate root `vercel.json` is deliberately NOT used — Vercel would
 *      merge its headers with the Build Output API ones, and two `Content-Security-Policy`
 *      headers are enforced as an intersection, which would apply the strict app policy
 *      to published user sites and break them.
 *   2. A small Vite dev-server plugin — so `npm run dev` matches production and the
 *      headers are verifiable locally with `curl -I`.
 *
 * Published user sites (`/p/**`) get a deliberately looser policy: a `srcDoc` iframe
 * inherits its parent document's CSP, so a strict policy there would break the images,
 * fonts and scripts inside sites our users generated. Isolation on that route comes
 * from the opaque-origin sandbox on the iframe, not from CSP.
 */

const ADSENSE_SCRIPTS = [
  "https://pagead2.googlesyndication.com",
  "https://www.googletagservices.com",
  "https://partner.googleadservices.com",
  "https://tpc.googlesyndication.com",
  "https://adservice.google.com https://ep2.adtrafficquality.google",
].join(" ");

const ADSENSE_FRAMES = [
  "https://googleads.g.doubleclick.net",
  "https://tpc.googlesyndication.com",
  "https://www.google.com",
  "https://adservice.google.com",
  "https://challenges.cloudflare.com",
].join(" ");

const ANALYTICS = [
  "https://app.posthog.com",
  "https://us.i.posthog.com",
  "https://eu.i.posthog.com",
  "https://challenges.cloudflare.com",
];

// Google Identity Services (sign-in): the gsi/client script and the button
// iframe both load from accounts.google.com. Without these entries the CSP
// silently blocks Google sign-in — the button renders dead and no popup can
// ever open.
const GOOGLE_IDENTITY = "https://accounts.google.com";

/** Strict policy for the application shell and all first-party pages. */
export const APP_CSP = [
  "default-src 'self'",
  // Inline scripts are required by TanStack Start's SSR stream and by the JSON-LD block.
  // `blob:` is for Cloudflare Turnstile: it runs its challenge inside a Web
  // Worker created from a blob URL. Without it the widget dies with a CSP
  // violation, no token is ever produced, and every sign-in and sign-up is
  // rejected by the server as a failed security check.
  "script-src 'self' 'unsafe-inline' blob: " + ADSENSE_SCRIPTS + " " + ANALYTICS.join(" ") + " " + GOOGLE_IDENTITY,
  "worker-src 'self' blob:",
  // Google Identity Services injects its own stylesheet for the sign-in
  // button; without accounts.google.com here the button renders unstyled and
  // the popup never opens.
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  // Supabase (auth + REST + realtime), Stripe, the AI providers and Tavily.
  // `data:` covers the probe requests Turnstile makes before it can decide
  // which challenge host to use.
  "connect-src 'self' https: wss: data: " + ANALYTICS.join(" "),
  // `self` covers the /showcase thumbnails; the ad frames are third-party;
  // the Google sign-in button iframe loads from accounts.google.com.
  "frame-src 'self' https://app.hyperbrowser.ai/live " + ADSENSE_FRAMES + " " + GOOGLE_IDENTITY,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "upgrade-insecure-requests",
].join("; ");

/**
 * Looser policy for `/p/**`, which hosts arbitrary user-generated websites inside a
 * sandboxed `srcDoc` iframe that inherits this policy.
 */
export const PUBLISHED_SITE_CSP = [
  "default-src 'self' https: data: blob:",
  "script-src 'self' 'unsafe-inline' https: blob:",
  "style-src 'self' 'unsafe-inline' https:",
  "font-src 'self' data: https:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self' https: wss:",
  "frame-src 'self' https:",
  "object-src 'none'",
  "base-uri 'self'",
  // Published sites must never be able to navigate the top-level frame away.
  "frame-ancestors 'self'",
  "upgrade-insecure-requests",
].join("; ");

/** Headers applied to every response, including user-hosted sites. */
export const BASE_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), payment=(self), usb=(), interest-cohort=()",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-DNS-Prefetch-Control": "on",
  // `same-origin-allow-popups` (not `same-origin`): Google's sign-in popup
  // must keep its opener relationship with this page to hand back the
  // credential — plain `same-origin` severs it and the popup dies silently.
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
};

/**
 * `X-Frame-Options` is intentionally omitted everywhere: it cannot express "allow
 * /showcase to frame /p/* but nobody else", and the modern `frame-ancestors` CSP
 * directive above already does exactly that. Setting BOTH would make the showcase
 * thumbnails blank in browsers that honour the older header.
 */
export const APP_HEADERS: Record<string, string> = {
  ...BASE_HEADERS,
  "Content-Security-Policy": APP_CSP,
};

export const PUBLISHED_SITE_HEADERS: Record<string, string> = {
  ...BASE_HEADERS,
  "Content-Security-Policy": PUBLISHED_SITE_CSP,
};

/**
 * Nitro `routeRules` fragment. Specific rules win over `/**`, so `/p/**` is listed
 * first for readability even though Nitro matches on specificity, not order.
 */
export const securityRouteRules = {
  "/p/**": { headers: PUBLISHED_SITE_HEADERS },
  "/**": { headers: APP_HEADERS },
} as const;

/** Long-lived cache for immutable static assets (hashed bundles, thumbnails). */
export const CACHE_HEADERS: Record<string, string> = {
  "Cache-Control": "public, max-age=31536000, immutable",
};

/**
 * Nitro `routeRules` fragment for cacheable static assets. Merged with
 * `securityRouteRules` in `vite.config.ts`.
 */
export const cacheRouteRules = {
  "/assets/**": { headers: CACHE_HEADERS },
  "/templates/thumbs/**": { headers: CACHE_HEADERS },
} as const;
