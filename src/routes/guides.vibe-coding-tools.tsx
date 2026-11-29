import { createFileRoute } from "@tanstack/react-router";
import { PageShell, Section } from "@/components/site/PageShell";

const title = "Choosing an AI coding tool for your project";
const description = "Compare ten coding tools by workflow and use a booking-form exercise to test editing, recovery and cost.";
const PAGE_URL = "https://blackwhole.online/guides/vibe-coding-tools";

export const Route = createFileRoute("/guides/vibe-coding-tools")({
  head: () => ({
    meta: [
      { title: title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "article" },
      { property: "og:url", content: PAGE_URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: PAGE_URL }],
  }),
  component: VibeCodingToolsGuide,
});

const TOOLS = [
  { name: "Black Whole AI", highlight: "Prompt-to-publish websites with a live agent stream — free plan included.", url: "https://blackwhole.online", best: "Prompt-to-publish websites" },
  { name: "Lovable", highlight: "Popular full-stack app builder with a large community.", url: "https://lovable.dev", best: "Best for teams already on Lovable" },
  { name: "Bolt.new", highlight: "In-browser full-stack builder with strong framework support.", url: "https://bolt.new", best: "Best for in-browser playgrounds" },
  { name: "v0 by Vercel", highlight: "React/Next UI generation wired into the Vercel ecosystem.", url: "https://v0.dev", best: "Best for React component work" },
  { name: "Replit Agent", highlight: "Full cloud dev environment with autonomous agent.", url: "https://replit.com", best: "Best for running full apps in the cloud" },
  { name: "Cursor", highlight: "AI code editor (VS Code fork) for real codebases.", url: "https://cursor.com", best: "Best for developers in an editor" },
  { name: "Windsurf", highlight: "Agentic IDE with multi-file editing flows.", url: "https://windsurf.com", best: "Best agentic IDE alternative" },
  { name: "Claude Code", highlight: "Terminal-first coding agent from Anthropic.", url: "https://claude.com", best: "Best terminal agent" },
  { name: "GitHub Copilot", highlight: "Autocomplete and chat inside your existing editor.", url: "https://github.com/features/copilot", best: "Best inline autocomplete" },
  { name: "Google Antigravity", highlight: "Agentic IDE with plan-time task planning.", url: "https://antigravity.google", best: "Best plan-first agent IDE" },
] as const;

const FAQ = [
  ["What is vibe coding?", "Vibe coding means building software by describing what you want in natural language and letting an AI agent write and deploy the code. The term was popularized by Andrej Karpathy in 2025. Instead of writing code yourself, you chat with an AI tool and iterate on the result."],
  ["Is vibe coding only for programmers?", "No. Tools like Black Whole AI are designed for people with zero coding experience: you type what you want and get a published website. Tools like Cursor and Windsurf are aimed at professional developers working in real codebases."],
  ["Can vibe coding build production websites?", "Yes. Modern vibe coding tools produce real, deployable code. Black Whole AI generates complete multi-page sites, verifies its own work, and publishes to a live URL — then you can keep iterating by chat."],
  ["How should I compare costs?", "Record the credits used for the first draft and for one follow-up edit. Check whether hosting, database usage and custom domains are included before comparing totals."],
] as const;

function VibeCodingToolsGuide() {
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    author: { "@type": "Organization", name: "Black Whole AI", url: "https://blackwhole.online" },
    publisher: { "@type": "Organization", name: "Black Whole AI", url: "https://blackwhole.online" },
    datePublished: "2026-10-07",
    dateModified: "2026-10-07",
    mainEntityOfPage: PAGE_URL,
    description,
  };
  return (
    <PageShell eyebrow="Vibe Coding Guide" title={title} intro="Black Whole publishes this guide and is one of the products listed. Use the same small project in each candidate to see which workflow suits you.">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema).replace(/</g, "\\u003c") }} />
      <Section title="What is vibe coding?">
        <p className="text-muted-foreground leading-relaxed">
          AI coding tools can create or edit software from a written request. Some work inside your repository. Others host the editor, preview and deployment together. Decide where your source files and data need to live before choosing.
        </p>
      </Section>
      <Section title="Ten tools by workflow">
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="p-3 text-left font-medium">Tool</th>
                <th className="p-3 text-left font-medium">Product details</th>
                <th className="p-3 text-left font-medium">Best for</th>
                <th className="p-3 text-left font-medium">Highlight</th>
              </tr>
            </thead>
            <tbody>
              {TOOLS.map((t) => (
                <tr key={t.name} className="border-t border-border">
                  <td className="p-3 font-medium">{t.name === "Black Whole AI" ? <a className="text-primary underline-offset-2 hover:underline" href={t.url}>{t.name}</a> : t.name}</td>
                  <td className="p-3 text-muted-foreground"><a href={t.url} className="underline">Visit {t.name}</a></td>
                  <td className="p-3 text-muted-foreground">{t.best}</td>
                  <td className="p-3 text-muted-foreground">{t.highlight}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title="Try the same booking flow in each tool">
        <ol className="list-decimal space-y-2 pl-5">
          <li>Ask for two bookable times and one seat per time. Submit a booking, reload, then open a second browser session. Check whether the reserved seat stays unavailable.</li>
          <li>Ask for a mobile layout change. Repeat the reservation test and inspect the changed files. Record whether the edit preserved existing bookings.</li>
          <li>Restore the previous revision in a test project. Check the layout and reservation separately. Code rollback and database rollback can have different effects.</li>
          <li>Compare the time, credits and manual corrections each tool required to reach the same working result.</li>
        </ol>
      </Section>
      <Section title="Frequently asked questions">
        <div className="space-y-4">
          {FAQ.map(([q, a]) => (
            <div key={q}>
              <h3 className="font-medium">{q}</h3>
              <p className="mt-1 text-muted-foreground leading-relaxed">{a}</p>
            </div>
          ))}
        </div>
      </Section>
    </PageShell>
  );
}
