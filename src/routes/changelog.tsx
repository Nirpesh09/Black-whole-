import { createFileRoute } from "@tanstack/react-router";
import { PageShell, P } from "@/components/site/PageShell";

export const Route = createFileRoute("/changelog")({
  head: () => ({
    meta: [
      { title: "Changelog — Black Whole" },
      {
        name: "description",
        content:
          "What changed on Black Whole, dated and in plain language: build credits for every account, the step timeline, 204 website templates, sign-in rebuilt on our own domain, and more.",
      },
      { property: "og:title", content: "Changelog — Black Whole" },
      {
        property: "og:description",
        content: "Every meaningful change to Black Whole, dated and in plain language.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/changelog" }],
  }),
  component: Changelog,
});

const ENTRIES: { date: string; title: string; body: string }[] = [
  {
    date: "October 22, 2026",
    title: "Steps on a timeline, panels in pure black",
    body: "While the agent works, each step now stacks down a timeline on the left of the chat, with the live step breathing as it runs. When a run finishes, all steps pull up into a single row you can expand again — and the agent's answer is plain text, with no buttons or banners under it. Every agent panel is now pure black with clearly readable text.",
  },
  {
    date: "October 21, 2026",
    title: "Build credits for every account — no API key needed",
    body: "Every account now builds on Black Whole directly. Free includes 25 build credits a month, Pro 300, and Premium 1,000; a top-up of 150 credits costs $5 and never expires. The model is chosen automatically for each prompt and never shown. Bringing your own provider key is still available as an opt-in under Settings → AI Providers.",
  },
  {
    date: "October 20, 2026",
    title: "Sign-in rebuilt on our own domain",
    body: "Google and GitHub sign-in now run entirely on blackwhole.online from start to finish — no detours through third-party auth pages. Verification and welcome emails are sent from Black Whole's own domain.",
  },
  {
    date: "October 12, 2026",
    title: "Thinking stream and resumable runs",
    body: "The agent's real reasoning now streams into a pull-down in the chat while it thinks. Runs are resumable: close the tab and come back, and you rejoin the same run where it left off — it never restarts from scratch.",
  },
  {
    date: "October 10, 2026",
    title: "204 ready-made website templates",
    body: "A template gallery with 204 complete website designs across 13 categories. Pick one and the agent starts from it, or start from a blank prompt as before.",
  },
  {
    date: "October 10, 2026",
    title: "Issue reports with live self-diagnosis",
    body: "The Report an issue page now runs a live diagnosis in your browser the moment it loads — failed requests, script errors, connectivity — and attaches the results to your report automatically, so problems reach us with the evidence included.",
  },
  {
    date: "October 10, 2026",
    title: "A new sign-in page",
    body: "The sign-in and sign-up page was rebuilt as a step-by-step glass flow with real password rules, email verification, and Google and GitHub options.",
  },
  {
    date: "October 9, 2026",
    title: "The white ring",
    body: "Black Whole's logo is now the white ring — on the site, the favicon, and everywhere the product appears.",
  },
];

function Changelog() {
  return (
    <PageShell
      eyebrow="Changelog"
      title="What changed on Black Whole"
      intro="Every meaningful change to the product, dated and in plain language. If something here doesn't match what you see, tell us from the Help page — the site is monitored around the clock and fixes ship continuously."
      updated="October 22, 2026"
    >
      <div className="grid gap-4">
        {ENTRIES.map((e) => (
          <article
            key={e.title}
            className="rounded-2xl p-6"
            style={{ background: P.card, border: `1px solid ${P.border}` }}
          >
            <p
              className="text-[11.5px] font-semibold uppercase tracking-[0.14em]"
              style={{ color: P.orange }}
            >
              {e.date}
            </p>
            <h2
              className="mt-2 text-[19px] font-bold leading-snug tracking-[-0.01em]"
              style={{ color: P.text }}
            >
              {e.title}
            </h2>
            <p className="mt-2 text-[14.5px] leading-[1.7]" style={{ color: P.muted }}>
              {e.body}
            </p>
          </article>
        ))}
      </div>
    </PageShell>
  );
}
