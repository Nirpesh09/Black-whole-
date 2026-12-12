import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { Toaster } from "sonner";

import appCss from "../styles.css?url";
import { BW_THEME_EVENT, BW_THEME_KEY, applyBwTheme, getBwTheme, type BwTheme } from "../lib/theme";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { installUserErrorReporter, reportCrash } from "../lib/user-error-reporter";
import ErrorBoundary from "@/components/ErrorBoundary";
import { CookieBanner, hasAnalyticsConsent } from "@/components/ads/CookieBanner";
import { ClickFX } from "@/components/global/ClickFX";
import NotFoundPage from "@/components/error/NotFoundPage";
import { SplashOverlay } from "@/components/site/SplashOverlay";
import { SiteGate } from "@/components/global/SiteGate";
import { VisitorTracker } from "@/components/watcher/VisitorTracker";
import { PageTransition } from "@/components/animations";
import { ShutdownPage } from "@/components/maintenance/ShutdownPage";
import { maintenanceDocumentHeaders } from "@/lib/maintenance-response";
import { useMaintenanceAccess } from "@/hooks/use-maintenance-access";
import {
  MAINTENANCE,
  acceptBypassFromUrl,
  hasMaintenanceBypass,
  isMaintenanceActive,
  isMaintenanceExemptPath,
} from "@/lib/maintenance";
import { LoadingScreen } from "@/components/brand/LoadingScreen";
import { RouteLoadingOverlay } from "@/components/brand/RouteLoadingOverlay";
import { supabase } from "@/integrations/supabase/client";
import { clearCachedToken, rememberToken } from "@/lib/auth-session";
import { rememberDiagFlag } from "@/lib/diag-flag";

function NotFoundComponent() {
  return <NotFoundPage />;
}
function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    reportCrash(error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}


// Public editorial/marketing routes that may carry the AdSense ownership
// meta. Everything else (app, auth, utility, user content, errors, 404)
// must not: AdSense reviews the whole site, and login/app/error screens
// are not publisher content. Root head() receives the full match list
// (AssetFnContextOptions.matches), so this is decided from the deepest
// matched route id — an unmatched URL matches only the root, which is
// deliberately absent from this set, so 404s get no AdSense meta either.
const PUBLIC_CONTENT_ROUTE_IDS = new Set([
  "/",
  "/about",
  "/adsense-policy",
  "/blog/",
  "/blog/$slug",
  "/contact",
  "/cookies",
  "/docs",
  "/docs/",
  "/editorial",
  "/examples",
  "/faq",
  "/features",
  "/guides/",
  "/guides/how-to-build-a-website-with-ai",
  "/guides/vibe-coding-tools",
  "/how-it-works",
  "/models",
  "/os",
  "/pricing",
  "/privacy",
  "/refunds",
  "/terms",
  "/use-cases",
]);

function isPublicContentRoute(routeId: string): boolean {
  // Docs children are public content except the /docs/api-keys redirect stub.
  if (routeId.startsWith("/docs/")) return routeId !== "/docs/api-keys";
  return PUBLIC_CONTENT_ROUTE_IDS.has(routeId);
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  headers: () => maintenanceDocumentHeaders(),
  head: ({ matches }) => {
    const deepest = matches[matches.length - 1];
    const isNotFound =
      matches.length <= 1 || matches.some((m) => m._notFound || m.status === "notFound");
    const isError = matches.some((m) => m.status === "error");
    const showAdsenseMeta =
      !isNotFound && !isError && !!deepest && isPublicContentRoute(deepest.routeId);
    return {
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      {
        title: isNotFound
          ? "Page not found — Black Whole"
          : isError
            ? "Something went wrong — Black Whole"
            : "Black Whole AI — Superagent with a Real Computer",
      },
      {
        name: "description",
        content:
          "Beyond vibe coding: one superagent, a real computer, anything you describe. Black Whole builds websites, games and apps from plain words — free to start.",
      },
      { name: "author", content: "Black Whole" },
      // Default is noindex: app/auth/utility/user routes inherit this and
      // stay out of the index. Public content routes opt in explicitly
      // with their own "index, follow" (deepest match wins in head
      // de-duplication), so a new route can never become indexable by
      // forgetting to set robots.
      { name: "robots", content: "noindex, follow" },
      { name: "theme-color", content: "#000000" },
      { httpEquiv: "X-Content-Type-Options", content: "nosniff" },
      { httpEquiv: "Referrer-Policy", content: "strict-origin-when-cross-origin" },
      { name: "google-site-verification", content: "QG0D2nUGsyCd2sf_k95eOf2J65y2kWsAaqhRLREYUYg" },
      { name: "google-site-verification", content: "H28q8Ovk6T--KLR6bMNZGvmFiCcfzo6559X_UmJTcN8" },
      // Open Graph
      { property: "og:type", content: "website" },
      { property: "og:title", content: "Black Whole AI — Superagent with a Real Computer" },
      {
        property: "og:description",
        content:
          "Beyond vibe coding: one superagent, a real computer, anything you describe. It builds websites, creates games and ships apps.",
      },
      { property: "og:site_name", content: "Black Whole" },
      { property: "og:locale", content: "en_US" },
      // Twitter / X
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Black Whole AI — Superagent with a Real Computer" },
      { name: "twitter:description", content: "One superagent with a real computer — websites, games and apps from plain words." },
      // Mobile / PWA
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Black Whole" },
      { name: "application-name", content: "Black Whole" },
      { name: "msapplication-TileColor", content: "#000000" },
      // Google AdSense site-ownership verification. This must be in the
      // server-rendered HTML (not injected after hydration), otherwise the
      // AdSense crawler cannot see the tag and reports "We couldn't verify
      // your site" / "AdSense code not found" on every check. It is now
      // the AdSense tag on public content pages before consent. On
      // monetised blog posts the loader script is also in the served HTML
      // (blog.$slug head) so a reviewer can see ad code without consenting;
      // ad units and the adsbygoogle push remain consent-gated. Consent
      // Mode defaults stay DENIED until the banner choice.
      // Only on public content routes (see PUBLIC_CONTENT_ROUTE_IDS):
      // never on app, login, utility, user-content or error/404 pages.
      ...(showAdsenseMeta
        ? [{ name: "google-adsense-account", content: "ca-pub-3649936420461243" }]
        : []),
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "preconnect", href: "https://challenges.cloudflare.com" },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.json" },
    ],
    scripts: [
      {
        // ONE pre-paint script, not two. The theme code and the Google
        // Consent Mode stub used to be two separate <script> tags, i.e. two
        // separate hydration fibers. React 19 claims head <script> fibers
        // positionally: if a visitor's tracker-blocker removes two head
        // scripts (e.g. the gtag stub + Lovable's injected events script),
        // the last script fiber's walk runs out of <script> nodes and React
        // throws minified error #418 (args[]=HTML). Merging them into one
        // tag removes the separately-removable gtag node, so a blocker can
        // only ever take the events script — which hydration tolerates.
        // Theme first (pre-paint), then the consent stub, same order as
        // before; behaviour is unchanged.
        children: `try{var v=null;try{v=localStorage.getItem('bw.theme')}catch(e){}var w=v==='white';if(location.pathname.indexOf('/agent')!==0){var d=document.documentElement;d.dataset.bwTheme=w?'white':'black';d.classList.toggle('dark',!w);d.style.colorScheme=w?'light':'dark';}}catch(e){};window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments)};window.gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied'});`,
      },
      // NOTE: the AdSense loader script is deliberately NOT in this root
      // head list. It used to load unconditionally on every page view.
      // Now it is in served HTML only on monetised (indexable) blog posts
      // via blog.$slug head scripts, so an AdSense reviewer can see ad
      // code without granting consent; units/push stay consent-gated and
      // Consent Mode v2 defaults (above) stay DENIED until banner choice.
      // Do not re-add the unconditional script here.
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              url: "https://blackwhole.online/",
              name: "Black Whole",
              alternateName: ["BlackHole AI", "Blackwhole AI", "Black Whole AI"],
              description:
                "Black Whole AI — a superagent with a real computer. Beyond vibe coding: describe anything and get a real published website, game or app.",
              inLanguage: "en",
              publisher: { "@type": "Organization", name: "Black Whole" },
              // NOTE: no SearchAction here. The old one targeted /showcase,
              // which robots.txt disallows, so Google would never grant the
              // sitelinks search box for it.
            },
            {
              "@type": "SoftwareApplication",
              name: "Black Whole",
              alternateName: ["BlackHole AI", "Blackwhole AI"],
              description:
                "AI superagent with a real computer. Beyond vibe coding: builds websites, creates games and ships apps from plain-word descriptions.",
              applicationCategory: "WebApplication",
              operatingSystem: "Web Browser",
              url: "https://blackwhole.online/",
              featureList: [
                "Build websites from plain-language prompts",
                "Create games and apps with AI",
                "Live preview and one-click publishing",
                "Bring your own AI model or use the free tier",
              ],
              // Matches /pricing and src/lib/plans.ts: paid plans are a
              // one-time INR payment for one month, not a subscription.
              offers: [
                {
                  "@type": "Offer",
                  name: "Free",
                  price: "0",
                  priceCurrency: "INR",
                  description: "25 build credits every month, no payment needed.",
                  url: "https://blackwhole.online/pricing",
                },
                {
                  "@type": "Offer",
                  name: "Pro",
                  price: "799",
                  priceCurrency: "INR",
                  description:
                    "One-time payment for one month (not auto-renewing): 300 build credits, unlimited websites, custom domain.",
                  url: "https://blackwhole.online/pricing",
                },
                {
                  "@type": "Offer",
                  name: "Premium",
                  price: "1499",
                  priceCurrency: "INR",
                  description:
                    "One-time payment for one month (not auto-renewing): 1,000 build credits and deep builds.",
                  url: "https://blackwhole.online/pricing",
                },
              ],
              // NOTE: no aggregateRating. The previous fabricated 4.8/247
              // rating violates Google's structured-data guidelines
              // (self-serving reviews are not allowed), risks a manual
              // penalty, and can suppress ALL rich results for the site.
              // Ratings come back only when real user reviews exist.
            },
            {
              "@type": "Organization",
              name: "Black Whole",
              alternateName: ["BlackHole AI", "Blackwhole AI"],
              url: "https://blackwhole.online/",
              logo: "https://blackwhole.online/favicon.png",
              foundingLocation: { "@type": "Place", name: "Rewari, Haryana, India" },
              sameAs: [],
              contactPoint: {
                "@type": "ContactPoint",
                contactType: "customer support",
                email: "support@blackwhole.online",
              },
            },
          ],
          // Escape "<" so a value can never close this script tag
          // (defense in depth: JSON.stringify alone does not escape it).
        }).replace(/</g, "\\u003c"),
      },
    ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
        <a href="#main-content" className="skip-to-content">Skip to main content</a>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  // 24/7 watcher: report real-user errors to the owner (de-duplicated server-side).
  useEffect(() => {
    installUserErrorReporter();
  }, []);

  // ─── Keep the in-memory access-token cache in step with Supabase ─────
  // auth-fetch.ts and the server-function attacher serve the cached token
  // while it is fresh, so API calls no longer await getSession() every time.
  // The cache must follow sign-out exactly: a signed-out user must never
  // send a cached token again. This listener is mounted with the app shell,
  // so it runs on every page — unlike the workspace-only listener, which
  // never fires on the dashboard or the home page. It also primes the cache
  // on mount via the INITIAL_SESSION event.
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const token = session?.access_token;
      if (token) rememberToken(token);
      else clearCachedToken();
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // ─── Remember ?diag=1 for this tab ───────────────────────────────────────
  // The diagnostics flag used to live only in the URL query string, and the
  // 2026-12-07 Max live test opened https://blackwhole.online/?diag=1 yet
  // the workspace URL still came back `?fresh=true` with no diag param —
  // even though every navigation in the chain carries it. Capture it in
  // session storage the moment ANY page loads with it (this shell mounts
  // on every route, before auth resolves and before any redirect runs),
  // so the dashboard and workspace carries — and the run body — can read
  // it back even when the query string itself is lost on the way in.
  // sessionStorage only: the flag lives for this tab and never leaks into
  // a later session.
  useEffect(() => {
    rememberDiagFlag(window.location.search);
  }, []);

  // ─── Black Whole theme (bw.theme) ─────────────────────────────────────────
  // Applies the stored black/white theme via @/lib/theme on mount and on
  // every route change, and re-applies on cross-tab storage changes and
  // local "bw:theme" events. Never applies on /agent paths — the
  // superagent owns its own theme there (data-sa-theme); on those paths
  // any bw-theme state is removed instead.
  useEffect(() => {
    function apply() {
      if (window.location.pathname.startsWith("/agent")) {
        const root = document.documentElement;
        delete root.dataset.bwTheme;
        root.classList.remove("dark");
        return;
      }
      applyBwTheme(getBwTheme());
    }

    apply();

    function onStorage(e: StorageEvent) {
      if (e.key === BW_THEME_KEY) apply();
    }
    function onThemeEvent(e: Event) {
      const detail = (e as CustomEvent<BwTheme>).detail;
      if (detail === "white" || detail === "black") {
        if (window.location.pathname.startsWith("/agent")) {
          const root = document.documentElement;
          delete root.dataset.bwTheme;
          root.classList.remove("dark");
          return;
        }
        applyBwTheme(detail);
      } else {
        apply();
      }
    }

    window.addEventListener("storage", onStorage);
    window.addEventListener(BW_THEME_EVENT, onThemeEvent);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(BW_THEME_EVENT, onThemeEvent);
    };
  }, [pathname]);


  // ─── PostHog analytics ───────────────────────────────────────────────────
  // Only initialised after the user grants analytics consent (CookieBanner).
  // Listens for the live "warp:consent" event so granting consent in the same
  // session starts analytics without a page reload.
  useEffect(() => {
    const key = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
    if (!key) return;
    function initPostHog() {
      if (document.querySelector('script[src*="posthog"]')) return;
      const loader = document.createElement("script");
      loader.async = true;
      loader.src = "https://app.posthog.com/static/array.js";
      loader.onload = () => {
        (window as any).posthog?.init(key, {
          api_host: "https://app.posthog.com",
          person_profiles: "identified_only",
          respect_dnt: true,
        });
      };
      document.head.appendChild(loader);
    }
    if (hasAnalyticsConsent()) initPostHog();
    const handler = () => {
      if (hasAnalyticsConsent()) initPostHog();
    };
    window.addEventListener("warp:consent", handler);
    return () => window.removeEventListener("warp:consent", handler);
  }, []);

  // Maintenance window (src/lib/maintenance.ts). While it is open the app shell
  // is never mounted: no agents, no chat, no ads, no tracking — just the
  // countdown.
  //
  // Two ways through: the owner's ?bw_bypass=<token>, or a time-limited
  // ?access=<token> link minted for this specific visitor. Access tokens are
  // verified by the server (/api/maintenance/verify), never in the browser, so
  // a link cannot be forged or extended by editing the URL.
  const accessGranted = useMaintenanceAccess();
  const gated =
    isMaintenanceActive() &&
    !isMaintenanceExemptPath(pathname) &&
    !hasMaintenanceBypass() &&
    !accessGranted;
  if (gated) {
    return <ShutdownPage />;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <VisitorTracker />
        <LoadingScreen />
        <RouteLoadingOverlay />
        <ClickFX />
        <SplashOverlay />
        <SiteGate>
          <PageTransition>
            {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
            <Outlet />
          </PageTransition>
        </SiteGate>
        <Toaster theme="dark" position="top-center" richColors />
        {/* GDPR / CCPA cookie consent banner — shown on first visit */}
        <CookieBanner />
      </ErrorBoundary>
    </QueryClientProvider>
  );
}
