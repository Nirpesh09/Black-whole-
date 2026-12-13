import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getPublishedSite } from "@/lib/public.functions";
import { supabase } from "@/integrations/supabase/client";
import { MadeWithCosmic } from "@/components/cosmic/made-with-cosmic";
import { CosmicLogo } from "@/components/cosmic/cosmic-logo";

/**
 * Published sites are arbitrary, AI-generated HTML written by our users. They must
 * never share an origin with the app.
 *
 * `allow-same-origin` combined with `allow-scripts` on a `srcDoc` frame hands the
 * framed document the parent's origin, so a script inside any published site could
 * reach `window.parent`, read the Supabase session out of localStorage and act as
 * the visitor. Omitting it gives the frame an opaque origin instead.
 *
 * `allow-popups-to-escape-sandbox` keeps outbound links usable without granting the
 * frame `allow-top-navigation`, which would let a published site replace this page.
 */
const PUBLISHED_SITE_SANDBOX =
  "allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox";

export const Route = createFileRoute("/p/$slug")({
  loader: async ({ params }) => {
    const site = await getPublishedSite({ data: { slug: params.slug } });
    if (!site) throw notFound();
    return site;
  },
  // Slice 3 — serve the site's OWN title/description/og:image to
  // crawlers and link previews. The generic Black Whole text is only
  // a fallback when the site itself has no head of its own.
  head: ({ loaderData, params }) => {
    const seo = loaderData?.seo;
    const title = seo?.title ?? (loaderData?.name ? `${loaderData.name} — Black Whole` : "Black Whole Site");
    const description =
      seo?.description ?? `${loaderData?.name ?? "A site"} built and published with Black Whole.`;
    // The site's one canonical address is its subdomain; this /p/ wrapper
    // is never the indexable copy (user-generated content stays out of the
    // reviewed corpus — AdSense report 2026-12-12, A1).
    const canonicalSlug = (params?.slug ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "");
    return {
      links: canonicalSlug
        ? [{ rel: "canonical", href: `https://${canonicalSlug}.blackwhole.online/` }]
        : [],
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        // A published site is rendered inside a sandboxed iframe, so this URL is
        // only a wrapper with no indexable text, and the site behind it is
        // user-generated content. Always noindex (real site or empty shell);
        // the canonical above points at the subdomain address.
        { name: "robots", content: "noindex, follow" },
        ...(seo?.ogImage
          ? [
              { property: "og:image", content: seo.ogImage },
              { name: "twitter:image", content: seo.ogImage },
            ]
          : []),
      ],
    };
  },
  notFoundComponent: SiteNotFound,
  component: PublishedSite,
});

function PublishedSite() {
  const site = Route.useLoaderData();
  const router = useRouter();
  const [isOwner, setIsOwner] = useState(false);
  // The badge is removed for paid plans — Premium included, since it is a strict
  // superset of Pro. Resolved for the signed-in viewer, so an owner looking at
  // their own published site sees what their visitors see.

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setIsOwner(!!data.user && data.user.id === site.owner_id);
    });
  }, [site.owner_id]);


  // A published site fills the viewport, so without an explicit control the only
  // way out is the browser's own Back — which lands on whatever the tab opened
  // with, usually the homepage. Go back through real history when there is any,
  // and otherwise fall back to the showcase, which is where visitors arrive from.
  const goBack = () => {
    if (window.history.length > 1) {
      router.history.back();
      return;
    }
    router.navigate({ to: "/showcase" });
  };

  return (
    <div className="min-h-screen bg-white">
      <button
        type="button"
        onClick={goBack}
        aria-label="Back to the previous page"
        className="fixed left-3 top-3 z-50 flex items-center gap-1.5 rounded-full border border-black/10 bg-white/90 px-3 py-1.5 text-sm font-medium text-neutral-800 shadow-sm backdrop-blur transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
        >
          <path d="M19 12H5" />
          <path d="m12 19-7-7 7-7" />
        </svg>
        Back
      </button>
      {site.gated ? (
        // Password-protected site and no gate cookie yet: the HTML is
        // withheld server-side. The served address runs the unlock
        // form, so send the visitor there with a full navigation.
        <div className="flex h-screen flex-col items-center justify-center px-4 text-center">
          <CosmicLogo size={56} />
          <h1 className="mt-6 font-display text-2xl font-semibold">
            {site.name ?? "This site"} is private
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Enter the password to continue.
          </p>
          <a
            href={`/p/${site.slug}/`}
            className="mt-6 rounded-xl bg-gradient-cosmic px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
          >
            Open site
          </a>
        </div>
      ) : (
        <iframe
          title={site.name ?? "Published site"}
          srcDoc={site.html ?? ""}
          sandbox={PUBLISHED_SITE_SANDBOX}
          referrerPolicy="no-referrer"
          className="h-screen w-full border-0"
        />
      )}
      {/* For owners the badge explains the trust mark; for visitors it links to Black Whole */}
      <MadeWithCosmic isOwner={isOwner} plan={site.hide_badge ? "pro" : "free"} />
    </div>
  );
}

function SiteNotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <CosmicLogo size={56} />
      <h1 className="mt-6 font-display text-2xl font-semibold">Site not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        This Black Whole site doesn’t exist or hasn’t been published.
      </p>
      <Link
        to="/"
        className="mt-6 rounded-xl bg-gradient-cosmic px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
      >
        Go to Black Whole
      </Link>
    </div>
  );
}
