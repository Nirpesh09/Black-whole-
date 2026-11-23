import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell, P } from "@/components/site/PageShell";

const PAGE_URL = "https://blackwhole.online/use-cases";

/**
 * /use-cases — the jobs Black Whole is genuinely good for.
 *
 * Written as workflows (mode, prompt, steps, limit) rather than feature lists,
 * and grounded only in capabilities documented elsewhere on the site. No
 * invented customers, testimonials or metrics.
 */

export const Route = createFileRoute("/use-cases")({
  head: () => ({
    meta: [
      { title: "Use cases — what people actually build with Black Whole" },
      {
        name: "description",
        content:
          "Five practical Black Whole workflows with the mode to use and the prompt that starts each one: a first business site, a small internal web app, planning before spending credits, repairing a previous build, and testing before launch.",
      },
      { property: "og:title", content: "Use cases — what people build with Black Whole" },
      {
        property: "og:description",
        content:
          "Five realistic jobs, the prompt that starts each one, and the limit worth knowing before you start.",
      },
      { property: "og:url", content: PAGE_URL },
      { property: "og:type", content: "article" },
      { property: "og:image", content: "https://blackwhole.online/og-image.jpg" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "https://blackwhole.online/og-image.jpg" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: PAGE_URL }],
  }),
  component: UseCasesPage,
});

type Case = {
  title: string;
  who: string;
  mode: string;
  prompt: string;
  steps: string[];
  limit: string;
};

const CASES: Case[] = [
  {
    title: "A first website for a small business",
    who: "A bakery, a studio, a one-person service business that needs one credible page on the internet this week.",
    mode: "Landing",
    prompt:
      '"A landing page for a bakery in Rewari. Sections: what we bake, today\'s menu, opening hours, where we are, one call to action to message us. Warm and plain, not corporate."',
    steps: [
      "Send the prompt in Landing mode, then answer the clarifying questions about menu items and hours.",
      "Open the preview and replace every invented detail. Addresses, prices and hours are guesses until you correct them.",
      "Check the page at phone width. Most visitors to a local business arrive on a phone.",
      "Publish, then attach your own domain if you have one.",
    ],
    limit:
      "The agent writes convincing copy, which is exactly why every factual line has to be read before publishing. A wrong opening time on a live site is worse than no site.",
  },
  {
    title: "A small internal web app",
    who: "Someone who needs a working tool — a stock tracker, a booking form, a small CRM — rather than a marketing page.",
    mode: "Web",
    prompt:
      '"A tool for tracking equipment loans. A table of items with borrower and due date, a form to add a loan, and a filter for overdue items. Store the data so it survives a refresh."',
    steps: [
      "Use Web mode and name the data that must be stored. The project can use a managed database with row-level rules.",
      "Walk the empty state, the create flow and the edit flow in the preview, not just the list.",
      "Ask for one change at a time when something misbehaves. Batched requests hide which change broke it.",
      "Keep the code in GitHub sync if the tool will be maintained.",
    ],
    limit:
      "A generated app is a starting point for real use, not an audited one. Permissions and data rules need designing deliberately — a permissive table is a public table.",
  },
  {
    title: "Planning before spending credits",
    who: "Anyone who has spent a build on the wrong interpretation of their own idea.",
    mode: "Plan",
    prompt:
      '"Plan a two-sided marketplace for second-hand textbooks: which screens are needed, what data is stored, and which parts are risky. Do not build yet."',
    steps: [
      "Use Plan mode. It returns an approach and the questions a build would need answered.",
      "Read the plan for the boring omissions: search, moderation, refunds.",
      "Trim the scope to what one build can plausibly produce.",
      "Switch to Build mode with the trimmed scope.",
    ],
    limit:
      "A plan is advice, not an estimate. Real builds surface work the plan did not foresee, especially around data and integrations.",
  },
  {
    title: "Repairing what a previous build left behind",
    who: "Someone whose project mostly works but has one broken flow, a layout that collapses on mobile, or copy that reads like a template.",
    mode: "Web",
    prompt:
      '"The checkout form loses the cart when I refresh. Find out why, fix it, and tell me what you changed. Do not redesign anything."',
    steps: [
      "Describe the symptom precisely and forbid unrelated changes in the prompt.",
      "Use the step log to see what the agent inspected before it edited.",
      "Re-test the specific flow in the preview.",
      "Step back to a checkpoint if the fix causes a new problem.",
    ],
    limit:
      "The agent reasons from what it can see in the project. A bug caused by an external service is diagnosed as far as the code goes and no further.",
  },
  {
    title: "Testing a site before it goes live",
    who: "Anyone about to publish, especially on a domain that already has traffic.",
    mode: "Any",
    prompt:
      '"Review this project for launch: broken links, missing alt text, headings out of order, forms that do not submit, anything that looks unfinished. List the problems, do not fix them yet."',
    steps: [
      "Run the review prompt and read the list before changing anything.",
      "Fix items in the order a visitor would hit them.",
      "Check the mobile width and the keyboard tab order yourself. Automated passes miss both.",
      "Publish to the stable URL, then re-check the live site rather than the preview.",
    ],
    limit:
      "An automated review is not an accessibility audit and not a security review. It catches the obvious class of defects, which is where most launch embarrassments live.",
  },
];

function UseCasesPage() {
  return (
    <PageShell
      eyebrow="Use cases"
      title="What people actually build"
      intro="Five jobs Black Whole is genuinely good for, written as workflows rather than feature lists. Each names the mode to use, the prompt that starts it, the steps that turn it into something usable, and the limit worth knowing before you start."
      updated="23 November 2026"
    >
      <div className="mx-auto max-w-3xl px-6 pb-20">
        <div className="space-y-6">
          {CASES.map((c) => (
            <article
              key={c.title}
              className="rounded-xl border p-5"
              style={{ borderColor: P.border, background: P.card }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[19px] font-bold tracking-tight" style={{ color: P.text }}>
                  {c.title}
                </h2>
                <span
                  className="rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-[.12em]"
                  style={{ borderColor: P.border, color: P.muted }}
                >
                  {c.mode} mode
                </span>
              </div>
              <p className="mt-2 text-[14.5px] leading-7" style={{ color: P.muted }}>
                {c.who}
              </p>

              <p
                className="mt-4 rounded-lg p-3 font-mono text-[12.5px] leading-6"
                style={{ background: "rgba(28,25,23,0.04)", color: P.text }}
              >
                {c.prompt}
              </p>

              <ol
                className="mt-4 list-decimal space-y-1.5 pl-5 text-[14px] leading-7"
                style={{ color: P.text }}
              >
                {c.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>

              <p className="mt-3 text-[13.5px] leading-6" style={{ color: P.muted }}>
                <strong style={{ color: P.text }}>The limit: </strong>
                {c.limit}
              </p>
            </article>
          ))}
        </div>

        <section className="mt-12 rounded-xl border p-6" style={{ borderColor: P.border }}>
          <h2 className="text-xl font-bold" style={{ color: P.text }}>
            Where to go next
          </h2>
          <p className="mt-2 text-[14.5px] leading-7" style={{ color: P.text }}>
            The step-by-step mechanics are on{" "}
            <Link to="/how-it-works" className="underline underline-offset-4" style={{ color: P.orange }}>
              how it works
            </Link>
            ; the capability inventory with its limits is on{" "}
            <Link to="/features" className="underline underline-offset-4" style={{ color: P.orange }}>
              features
            </Link>
            ; worked examples are in{" "}
            <Link to="/examples" className="underline underline-offset-4" style={{ color: P.orange }}>
              examples
            </Link>
            ; and the full walkthrough of one build is{" "}
            <Link
              to="/guides/how-to-build-a-website-with-ai"
              className="underline underline-offset-4"
              style={{ color: P.orange }}
            >
              the end-to-end guide
            </Link>
            .
          </p>
        </section>
      </div>
    </PageShell>
  );
}
