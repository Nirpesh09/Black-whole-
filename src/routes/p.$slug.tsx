import { createFileRoute, Link, notFound } from "@tanstack/react-router";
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
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData?.name ? `${loaderData.name} — Black Whole` : "Black Whole Site" },
      { name: "description", content: `${loaderData?.name ?? "A site"} built and published with Black Whole.` },
      { property: "og:title", content: loaderData?.name ?? "Black Whole Site" },
      { property: "og:description", content: "Built and published with Black Whole." },
      { property: "og:type", content: "website" },
    ],
  }),
  notFoundComponent: SiteNotFound,
  component: PublishedSite,
});

function PublishedSite() {
  const site = Route.useLoaderData();
  const [isOwner, setIsOwner] = useState(false);
  // The badge is removed for paid plans — Premium included, since it is a strict
  // superset of Pro. Resolved for the signed-in viewer, so an owner looking at
  // their own published site sees what their visitors see.

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setIsOwner(!!data.user && data.user.id === site.owner_id);
    });
  }, [site.owner_id]);


  return (
    <div className="min-h-screen bg-white">
      <iframe
        title={site.name ?? "Published site"}
        srcDoc={site.html ?? ""}
        sandbox={PUBLISHED_SITE_SANDBOX}
        referrerPolicy="no-referrer"
        className="h-screen w-full border-0"
      />
      {/* For owners the badge explains the trust mark; for visitors it links to Black Whole */}
      <MadeWithCosmic isOwner={isOwner} plan={site.owner_plan} />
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
