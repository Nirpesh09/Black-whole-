import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { Toaster } from "sonner";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import ErrorBoundary from "@/components/ErrorBoundary";
import { CookieBanner, hasAdConsent } from "@/components/ads/CookieBanner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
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

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Warp — AI Website Builder | Build & Publish in Seconds" },
      {
        name: "description",
        content:
          "Warp is the fastest AI website builder. Describe your idea and Warp plans, designs, codes, and publishes a production-ready website instantly — no coding needed.",
      },
      {
        name: "keywords",
        content:
          "AI website builder, build website with AI, no-code website builder, warp AI, publish website AI",
      },
      { name: "author", content: "Warp" },
      { name: "robots", content: "index, follow" },
      { name: "theme-color", content: "#F2532A" },
      { httpEquiv: "X-Content-Type-Options", content: "nosniff" },
      { httpEquiv: "Referrer-Policy", content: "strict-origin-when-cross-origin" },
      { name: "google-site-verification", content: "QG0D2nUGsyCd2sf_k95eOf2J65y2kWsAaqhRLREYUYg" },
      // Open Graph
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://cosmicagent.lovable.app/" },
      { property: "og:title", content: "Warp — Build Websites with AI" },
      {
        property: "og:description",
        content:
          "Describe your idea. Warp builds and publishes a real website in seconds. No code needed.",
      },
      { property: "og:image", content: "https://cosmicagent.lovable.app/og-image.png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Warp AI Website Builder — Build in seconds" },
      { property: "og:site_name", content: "Warp" },
      { property: "og:locale", content: "en_US" },
      // Twitter / X
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@warpai" },
      { name: "twitter:title", content: "Warp — Build with AI" },
      { name: "twitter:description", content: "Warp your idea into a website in seconds." },
      { name: "twitter:image", content: "https://cosmicagent.lovable.app/og-image.png" },
      // Mobile / PWA
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Warp" },
      { name: "application-name", content: "Warp" },
      { name: "msapplication-TileColor", content: "#F2532A" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "canonical", href: "https://cosmicagent.lovable.app/" },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.json" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              url: "https://cosmicagent.lovable.app/",
              name: "Warp",
              description: "AI website builder",
              potentialAction: {
                "@type": "SearchAction",
                target: "https://cosmicagent.lovable.app/showcase?q={search_term_string}",
                "query-input": "required name=search_term_string",
              },
            },
            {
              "@type": "SoftwareApplication",
              name: "Warp",
              applicationCategory: "WebApplication",
              operatingSystem: "Web Browser",
              url: "https://cosmicagent.lovable.app/",
              offers: [
                { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD" },
                { "@type": "Offer", name: "Pro", price: "9", priceCurrency: "USD" },
              ],
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: "4.8",
                reviewCount: "247",
              },
            },
            {
              "@type": "Organization",
              name: "Warp AI",
              url: "https://cosmicagent.lovable.app/",
              logo: "https://cosmicagent.lovable.app/favicon.svg",
              sameAs: [],
              contactPoint: {
                "@type": "ContactPoint",
                contactType: "customer support",
                email: "support@warpai.app",
              },
            },
          ],
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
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

  // ─── Google AdSense ───────────────────────────────────────────────────────
  // Only injected after hydration and only when the user has granted ad consent.
  // Listens for the live "warp:consent" event from CookieBanner so granting
  // consent in the same session injects the script without a page reload.
  useEffect(() => {
    function loadAdSense() {
      if (document.querySelector('script[src*="adsbygoogle"]')) return;
      const s = document.createElement("script");
      s.src =
        "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3649936420461243";
      s.async = true;
      s.crossOrigin = "anonymous";
      document.head.appendChild(s);
    }

    // Load immediately if consent was already stored
    if (hasAdConsent()) loadAdSense();

    // Also load when the user accepts via the banner in this session
    const handler = (e: Event) => {
      const level = (e as CustomEvent).detail?.level;
      if (level === "all") loadAdSense();
    };
    window.addEventListener("warp:consent", handler);
    return () => window.removeEventListener("warp:consent", handler);
  }, []);

  // ─── PostHog analytics ───────────────────────────────────────────────────
  useEffect(() => {
    const key = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
    if (!key) return;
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
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
        <Toaster theme="dark" position="top-center" richColors />
        {/* GDPR / CCPA cookie consent banner — shown on first visit */}
        <CookieBanner />
      </ErrorBoundary>
    </QueryClientProvider>
  );
}
