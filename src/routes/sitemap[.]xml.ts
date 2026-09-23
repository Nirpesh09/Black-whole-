import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

const BASE_URL = "https://warpai.lovable.app";

interface SitemapEntry {
  path: string;
  lastmod?: string;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: string;
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        // Only pages with real, substantive content go here. Empty/thin
        // pages (showcase before it has published sites, auth/login forms)
        // are deliberately excluded — Google flagged the site for "low
        // value content" partly because those were the pages submitted.
        const entries: SitemapEntry[] = [
          { path: "/", changefreq: "weekly", priority: "1.0" },
          { path: "/about", changefreq: "monthly", priority: "0.8" },
          { path: "/pricing", changefreq: "monthly", priority: "0.9" },
          { path: "/agent", changefreq: "monthly", priority: "0.8" },
          { path: "/docs", changefreq: "weekly", priority: "0.8" },
          { path: "/docs/getting-started", changefreq: "monthly", priority: "0.7" },
          { path: "/docs/prompting", changefreq: "monthly", priority: "0.7" },
          { path: "/docs/publishing", changefreq: "monthly", priority: "0.7" },
          { path: "/docs/editing", changefreq: "monthly", priority: "0.7" },
          { path: "/docs/api-keys", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/credits", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/security", changefreq: "monthly", priority: "0.6" },
          { path: "/docs/faq", changefreq: "monthly", priority: "0.7" },
          { path: "/docs/troubleshooting", changefreq: "monthly", priority: "0.6" },
          { path: "/guides/how-to-build-a-website-with-ai", lastmod: "2026-09-23", changefreq: "monthly", priority: "0.9" },
          { path: "/faq", changefreq: "monthly", priority: "0.8" },
          { path: "/contact", changefreq: "monthly", priority: "0.7" },
          { path: "/adsense-policy", changefreq: "yearly", priority: "0.4" },
          { path: "/privacy", changefreq: "yearly", priority: "0.5" },
          { path: "/terms", changefreq: "yearly", priority: "0.5" },
        ];

        const urls = entries.map((e) =>
          [
            `  <url>`,
            `    <loc>${BASE_URL}${e.path}</loc>`,
            e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : null,
            e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
            e.priority ? `    <priority>${e.priority}</priority>` : null,
            `  </url>`,
          ]
            .filter(Boolean)
            .join("\n"),
        );

        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
          ...urls,
          `</urlset>`,
        ].join("\n");

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
