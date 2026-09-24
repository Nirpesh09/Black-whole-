import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getPublishedSite } from "@/lib/public.functions";
import { supabase } from "@/integrations/supabase/client";
import { MadeWithCosmic } from "@/components/cosmic/made-with-cosmic";
import { CosmicLogo } from "@/components/cosmic/cosmic-logo";

export const Route = createFileRoute("/p/$slug")({
  loader: async ({ params }) => {
    const site = await getPublishedSite({ data: { slug: params.slug } });
    if (!site) throw notFound();
    return site;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData?.name ? `${loaderData.name} — Black Hole` : "Black Hole Site" },
      { name: "description", content: `${loaderData?.name ?? "A site"} built and published with Black Hole.` },
      { property: "og:title", content: loaderData?.name ?? "Black Hole Site" },
      { property: "og:description", content: "Built and published with Black Hole." },
      { property: "og:type", content: "website" },
    ],
  }),
  notFoundComponent: SiteNotFound,
  component: PublishedSite,
});

function PublishedSite() {
  const site = Route.useLoaderData();
  const [isOwner, setIsOwner] = useState(false);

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
        sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
        className="h-screen w-full border-0"
      />
      {/* For owners the badge explains the trust mark; for visitors it links to Black Hole */}
      <MadeWithCosmic isOwner={isOwner} plan="free" />
    </div>
  );
}

function SiteNotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <CosmicLogo size={56} />
      <h1 className="mt-6 font-display text-2xl font-semibold">Site not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        This Black Hole site doesn’t exist or hasn’t been published.
      </p>
      <Link
        to="/"
        className="mt-6 rounded-xl bg-gradient-cosmic px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
      >
        Go to Black Hole
      </Link>
    </div>
  );
}
