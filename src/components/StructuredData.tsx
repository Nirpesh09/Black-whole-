export function StructuredData() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Black Whole AI",
    alternateName: ["BlackHole AI", "blackwhole.online"],
    applicationCategory: "WebApplication",
    operatingSystem: "Web",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    description:
      "An autonomous AI website builder that plans, designs, codes, and publishes real websites in seconds from plain text prompts.",
    url: "https://blackwhole.online",
    publisher: {
      "@type": "Organization",
      name: "Black Whole",
      url: "https://blackwhole.online",
    },
    featureList: [
      "Prompt to Website",
      "Instant Publishing",
      "No Code Website Builder",
      "AI Code Generation",
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}
