import { safeJsonLd } from "@/lib/html-sanitize";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Clock } from "lucide-react";
import { PageShell, P } from "@/components/site/PageShell";
import { BLOG_LAST_UPDATED, INDEXABLE_BLOG_POSTS } from "@/lib/blog-posts";

const BLOG_URL = "https://blackwhole.online/blog";

export const Route = createFileRoute("/blog/")({
  head: () => ({
    meta: [
      { title: "Blog — practical guides to building with AI | Black Whole" },
      {
        name: "description",
        content:
          "Practical, in-depth guides on AI website building: writing better briefs, comparing builders, SEO, pricing, copywriting, and maintaining your site after launch.",
      },
      { property: "og:title", content: "Black Whole Blog — guides to building websites with AI" },
      {
        property: "og:description",
        content:
          "In-depth, practical articles on briefing AI builders, SEO, costs, copywriting, and site maintenance.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: BLOG_URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: BLOG_URL }],
  }),
  component: BlogIndex,
});

function BlogIndex() {
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "Black Whole Blog",
    description:
      "Practical guides to building websites with AI: briefing, comparing builders, SEO, pricing, copywriting, and maintenance.",
    url: BLOG_URL,
    blogPost: INDEXABLE_BLOG_POSTS.map((p) => ({
      "@type": "BlogPosting",
      headline: p.title,
      description: p.description,
      url: `${BLOG_URL}/${p.slug}`,
      datePublished: p.datePublished,
      dateModified: p.dateModified ?? p.datePublished,
    })),
  };

  return (
    <PageShell
      eyebrow="Blog"
      title="Guides to building websites with AI"
      intro="Guides and engineering notes on writing a website brief, reviewing generated files, diagnosing failed builds and maintaining a published site."
      updated={BLOG_LAST_UPDATED}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(structuredData) }}
      />
      <div className="grid gap-4">
        {INDEXABLE_BLOG_POSTS.map((post) => (
          <Link
            key={post.slug}
            to="/blog/$slug"
            params={{ slug: post.slug }}
            className="group block rounded-2xl p-6 no-underline transition-transform hover:-translate-y-0.5"
            style={{ background: P.card, border: `1px solid ${P.border}` }}
          >
            <div className="flex flex-wrap items-center gap-2">
              {post.tags.map((t) => (
                <span
                  key={t}
                  className="rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
                  style={{ background: "rgba(0,0,0,0.06)", color: P.orange }}
                >
                  {t}
                </span>
              ))}
              <span className="ml-auto inline-flex items-center gap-1.5 text-[12.5px]" style={{ color: P.muted }}>
                <Clock className="h-3.5 w-3.5" /> {post.readingMinutes} min read · {post.date}
              </span>
            </div>
            <h2
              className="mt-3 text-[20px] font-bold leading-snug tracking-[-0.01em] group-hover:underline"
              style={{ color: P.text }}
            >
              {post.title}
            </h2>
            <p className="mt-2 text-[14.5px] leading-[1.7]" style={{ color: P.muted }}>
              {post.description}
            </p>
            <span
              className="mt-4 inline-flex items-center gap-1.5 text-[13.5px] font-semibold"
              style={{ color: P.orange }}
            >
              Read the guide <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
      <p className="text-[14px] leading-[1.75]" style={{ color: P.muted }}>
        Want the hands-on version of these ideas? The{" "}
        <Link to="/guides/how-to-build-a-website-with-ai" className="font-semibold underline" style={{ color: P.orange }}>
          step-by-step build guide
        </Link>{" "}
        walks through a real prompt from first draft to published site, and the{" "}
        <Link to="/docs" className="font-semibold underline" style={{ color: P.orange }}>
          documentation
        </Link>{" "}
        covers every feature in depth.
      </p>
    </PageShell>
  );
}
