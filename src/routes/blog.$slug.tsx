import { safeJsonLd } from "@/lib/html-sanitize";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Clock } from "lucide-react";
import { PageShell, Section, P } from "@/components/site/PageShell";
import { getPost, getAdjacent, isIndexablePost, type BlogPost } from "@/lib/blog-posts";
import { AdUnit } from "@/components/ads/AdUnit";
import { ArticleWorksheet } from "@/components/site/ArticleWorksheet";

export const Route = createFileRoute("/blog/$slug")({
  loader: ({ params }) => {
    const post = getPost(params.slug);
    if (!post) throw notFound();
    return post;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ name: "robots", content: "noindex, follow" }] };
    const url = `https://blackwhole.online/blog/${loaderData.slug}`;
    // Keep the <title> under ~60 characters and the description under ~160 so
    // neither is truncated in a search result. The brand suffix is dropped only
    // when it would push the title past that, and the description is cut on a
    // word boundary with an ellipsis rather than mid-word.
    const withBrand = `${loaderData.title} — Black Whole Blog`;
    const metaTitle = withBrand.length <= 60 ? withBrand : loaderData.title;
    const clip = (text: string, max = 157) => {
      if (text.length <= max) return text;
      const cut = text.slice(0, max);
      const space = cut.lastIndexOf(" ");
      return `${(space > 80 ? cut.slice(0, space) : cut).replace(/[,;:.\-–—]+$/, "")}…`;
    };
    return {
      meta: [
        { title: metaTitle },
        { name: "description", content: clip(loaderData.description) },
        { property: "og:title", content: loaderData.title },
        { property: "og:description", content: clip(loaderData.description) },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
        {
          property: "article:published_time",
          content: loaderData.datePublished,
        },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: loaderData.title },
        { name: "twitter:description", content: loaderData.description },
        {
          name: "robots",
          content: isIndexablePost(loaderData) ? "index, follow" : "noindex, follow",
        },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  notFoundComponent: PostNotFound,
  component: BlogPostPage,
});

function PostNotFound() {
  return (
    <PageShell
      eyebrow="Blog"
      title="Article not found"
      intro="The article you are looking for does not exist or has moved."
    >
      <Link
        to="/blog"
        className="inline-flex items-center gap-2 font-semibold underline"
        style={{ color: P.orange }}
      >
        <ArrowLeft className="h-4 w-4" /> Back to the blog
      </Link>
    </PageShell>
  );
}

function BlogPostPage() {
  const post: BlogPost = Route.useLoaderData();
  const { prev, next } = getAdjacent(post.slug);
  const url = `https://blackwhole.online/blog/${post.slug}`;
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    url,
    datePublished: post.datePublished,
    dateModified: post.dateModified ?? post.datePublished,
    author: {
      "@type": "Person",
      name: "Nirpesh",
      jobTitle: "Founder, Black Whole",
      url: "https://blackwhole.online/about",
    },
    publisher: {
      "@type": "Organization",
      name: "Black Whole",
      url: "https://blackwhole.online",
      logo: {
        "@type": "ImageObject",
        url: "https://blackwhole.online/favicon.png",
      },
    },
  };

  return (
    <PageShell
      eyebrow="Blog"
      title={post.title}
      intro={post.description}
      updated={post.dateModified ?? post.date}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(structuredData) }}
      />
      <div
        className="flex flex-wrap items-center gap-2 border-b pb-6"
        style={{ borderColor: P.border }}
      >
        {(post.tags ?? []).map((t) => (
          <span
            key={t}
            className="rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
            style={{ background: "rgba(242,83,42,0.10)", color: P.orange }}
          >
            {t}
          </span>
        ))}
        <span
          className="ml-auto inline-flex items-center gap-1.5 text-[12.5px]"
          style={{ color: P.muted }}
        >
          <Clock className="h-3.5 w-3.5" /> {post.readingMinutes} min read
        </span>
      </div>

      <p className="text-[13.5px]" style={{ color: P.muted }}>
        By Nirpesh, founder of Black Whole. Published {post.date}.{" "}
        <Link to="/editorial" className="font-semibold underline" style={{ color: P.orange }}>
          How we write and test articles
        </Link>
        .
      </p>

      <div className="space-y-2">
        {(post.intro ?? []).map((para, i) => (
          <p key={i} className="text-[16.5px] leading-[1.8]" style={{ color: P.text }}>
            {para}
          </p>
        ))}
      </div>

      <ArticleWorksheet key={`worksheet:${post.slug}`} slug={post.slug} />

      {(post.sections ?? []).map((s) => (
        <Section key={s.heading} title={s.heading}>
          {(s.paragraphs ?? []).map((para, i) => (
            <p key={i}>{para}</p>
          ))}
          {s.bullets && s.bullets.length > 0 && (
            <ul className="ml-5 list-disc space-y-2">
              {s.bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          )}
        </Section>
      ))}

      {post.slug === "how-to-write-a-website-brief-ai-understands" && (
        <Section title="Run the café test">
          <p>
            <a className="underline" href="/#watch-build">
              Open the free café editor
            </a>{" "}
            to try the price changes. Then{" "}
            <a className="underline" href="/examples#cafe">
              check the exported files
            </a>{" "}
            without an internet connection.
          </p>
        </Section>
      )}

      {post.faq && post.faq.length > 0 && (
        <Section title="Frequently asked questions">
          <div className="divide-y border-y" style={{ borderColor: P.border }}>
            {(post.faq ?? []).map((f) => (
              <details key={f.question} className="group py-4">
                <summary
                  className="cursor-pointer list-none pr-8 font-semibold marker:content-none"
                  style={{ color: P.text }}
                >
                  {f.question}
                </summary>
                <p className="mt-3 text-[15px] leading-7" style={{ color: P.muted }}>
                  {f.answer}
                </p>
              </details>
            ))}
          </div>
        </Section>
      )}
      {isIndexablePost(post) && (
        <AdUnit
          key={post.slug}
          articleSlug={post.slug}
          slot="7391204865"
          format="auto"
          className="my-6"
        />
      )}

      <nav
        className="grid gap-3 border-t pt-8 sm:grid-cols-2"
        style={{ borderColor: P.border }}
        aria-label="More articles"
      >
        {prev ? (
          <Link
            to="/blog/$slug"
            params={{ slug: prev.slug }}
            className="rounded-2xl p-5 no-underline"
            style={{ background: P.card, border: `1px solid ${P.border}` }}
          >
            <span
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider"
              style={{ color: P.muted }}
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Previous
            </span>
            <span
              className="mt-2 block text-[15px] font-bold leading-snug"
              style={{ color: P.text }}
            >
              {prev.title}
            </span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            to="/blog/$slug"
            params={{ slug: next.slug }}
            className="rounded-2xl p-5 no-underline sm:text-right"
            style={{ background: P.card, border: `1px solid ${P.border}` }}
          >
            <span
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider"
              style={{ color: P.muted }}
            >
              Next <ArrowRight className="h-3.5 w-3.5" />
            </span>
            <span
              className="mt-2 block text-[15px] font-bold leading-snug"
              style={{ color: P.text }}
            >
              {next.title}
            </span>
          </Link>
        )}
      </nav>

      <Link
        to="/blog"
        className="inline-flex items-center gap-2 text-[14px] font-semibold underline"
        style={{ color: P.orange }}
      >
        <ArrowLeft className="h-4 w-4" /> All articles
      </Link>
    </PageShell>
  );
}
