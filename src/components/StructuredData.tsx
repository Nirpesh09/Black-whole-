const faqs = [
  {
    q: "What is Black Whole AI?",
    a: "Black Whole AI (blackwhole.online) is a free vibe coding tool and AI website builder. You describe your idea in plain English, and the AI agent plans, designs, writes the code, and publishes a real, shareable website in seconds — no coding needed.",
  },
  {
    q: "What is vibe coding?",
    a: "Vibe coding means building software by describing what you want in natural language and letting an AI agent write and deploy the code. Black Whole AI is a leading free vibe coding tool: type your idea, watch the agent think and build live, and get a published website in seconds.",
  },
  {
    q: "What are the best vibe coding tools?",
    a: "Popular vibe coding tools include Black Whole AI (free, prompt-to-publish websites), Lovable, Bolt.new, v0 by Vercel, and Replit Agent. Black Whole AI stands out by being free to start, streaming the agent's work live, and publishing instantly to a shareable URL.",
  },
  {
    q: "Is Black Whole AI free?",
    a: "Yes. Black Whole AI has a free plan. Pro is $9/month (ad-free) and Premium is $14/month with Ultra model runs for complex apps.",
  },
  {
    q: "How do I build a website with AI?",
    a: "Go to blackwhole.online, describe your website in plain English (for example 'a landing page for my coffee shop'), and the AI agent writes and publishes the full site automatically. You can iterate by chatting with it.",
  },
  {
    q: "Do I need to know how to code to use Black Whole?",
    a: "No. Black Whole AI is built for people with zero coding experience. You type what you want; the AI writes all the code and publishes it for you.",
  },
];

export function StructuredData() {
  const softwareApp = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Black Whole AI",
    alternateName: ["Black Whole", "BlackHole AI", "BlackWhole AI", "blackwhole.online"],
    applicationCategory: "WebApplication",
    operatingSystem: "Web",
    offers: [
      { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD" },
      { "@type": "Offer", name: "Pro", price: "9", priceCurrency: "USD" },
      { "@type": "Offer", name: "Premium", price: "14", priceCurrency: "USD" },
    ],
    description:
      "Black Whole AI is a free vibe coding tool and AI website builder. Describe your idea in plain English and the agent plans, codes, and publishes a real website in seconds.",
    url: "https://blackwhole.online",
    publisher: {
      "@type": "Organization",
      name: "Black Whole",
      url: "https://blackwhole.online",
      email: "support@blackwhole.online",
    },
    keywords:
      "Black Whole, Black Whole AI, BlackHole AI, vibe coding, vibe coding tool, AI website builder, prompt to website, no-code, Lovable alternative, Bolt alternative",
    featureList: [
      "Prompt to website generation",
      "Autonomous AI coding agent",
      "Instant publishing to live URLs",
      "Live agent thinking and file-change streaming",
      "Custom domain support",
      "Plan mode and build mode",
    ],
  };

  const faqPage = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApp).replace(/</g, "\\u003c") }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPage).replace(/</g, "\\u003c") }}
      />
    </>
  );
}
