import { safeJsonLd } from "@/lib/html-sanitize";

/**
 * SoftwareApplication structured data only.
 *
 * No FAQPage here: FAQ structured data must match FAQ content visible on
 * the same page, so it is emitted by the pages that show one (the homepage
 * in src/routes/index.tsx and /faq), never globally.
 *
 * Offers match /pricing and src/lib/plans.ts: Free, plus Pro and Premium as
 * a one-time INR payment for one month (not an auto-renewing subscription).
 */
export function StructuredData() {
  const softwareApp = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Black Whole AI",
    alternateName: ["Black Whole", "BlackHole AI", "BlackWhole AI", "blackwhole.online"],
    applicationCategory: "WebApplication",
    operatingSystem: "Web",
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
    description:
      "Black Whole AI is an AI website builder. Describe your idea in plain English and the agent plans, codes, and publishes a real website.",
    url: "https://blackwhole.online",
    publisher: {
      "@type": "Organization",
      name: "Black Whole",
      url: "https://blackwhole.online",
      email: "support@blackwhole.online",
    },
    featureList: [
      "Prompt to website generation",
      "Autonomous AI coding agent",
      "Instant publishing to live URLs",
      "Live agent thinking and file-change streaming",
      "Custom domain support",
      "Plan mode and build mode",
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLd(softwareApp) }}
    />
  );
}
