import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P, UL, Table, Callout } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/rewards")({
  head: () => ({
    meta: [
      { title: "Badges, tiers, and reporting issues in Black Whole" },
      {
        name: "description",
        content:
          "Builder achievements, Founder Tier progress, and how to report a problem so it gets diagnosed properly.",
      },
      { property: "og:title", content: "Badges, tiers, and reporting issues in Black Whole" },
      {
        property: "og:description",
        content: "Milestones earned from real activity, and the fastest way to get a problem fixed.",
      },
      { property: "og:type", content: "article" },
      { property: "og:url", content: "https://blackwhole.online/docs/rewards" },
      { property: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/rewards" }],
  }),
  component: Rewards,
});

function Rewards() {
  return (
    <article>
      <DocTitle
        kicker="Guide"
        lede="Two things people ask about that are not part of building: the achievement system, and what to do when something goes wrong."
      >
        Badges, tiers, and reporting issues
      </DocTitle>

      <Lead>
        Badges are cosmetic. They exist because shipping work is worth marking. Reporting an issue is
        the opposite: it is the shortest path to a fix, and the more precisely you describe the
        symptom, the faster it goes.
      </Lead>

      <H2 id="badges">Badges</H2>
      <P>
        Open <Link className="underline" to="/badges">Badges</Link> in your dashboard to see
        your collection. Select a locked badge to see the next step. Refresh after a build or
        publish to check your progress.
      </P>
      <Table
        head={["Badge", "How to unlock it"]}
        rows={[
          ["Calling Card","Set a username, profile photo and bio."],
          ["Studio Trio and Tenfold", "Create 3 or 10 projects in your workspace."],
          ["First Light and Constellation","Have 1 or 3 different published sites live at the same time."],
          ["On a Roll and Seven Suns","Visit for 3 or 7 consecutive days. The day changes at midnight UTC."],
          ["In Orbit","Complete your profile and have 2 sites live."],
          ["Founder Tier", "Join the first 100 builders or create 500 projects."],
        ]}
      />
      <P>
        Tiers are cumulative and never reset. Nothing about badges affects your plan, your credits, or
        what the agent will do for you.
      </P>

      <H2 id="issues">Reporting an issue</H2>
      <P>
        The issue page is built for diagnosis rather than for a complaint box. When you describe a
        problem there, Black Whole can run a live self-check against the thing that broke and attach
        the result to your report. That removes the slowest part of any bug report: the back and forth
        about what you were looking at.
      </P>
      <UL>
        <li>Say what you expected, then what actually happened.</li>
        <li>Name the project, the page, and roughly when it happened.</li>
        <li>Attach the self-check result if the page offers to run one.</li>
        <li>If the problem is in a build, describe the last change you asked for.</li>
      </UL>

      <Callout tone="warn" title="Never paste a secret into a report">
        Anything you type into a report becomes part of the record. If a key or a password was
        involved, rotate it at the provider first, then describe what happened without the value. See{" "}
        <Link to="/docs/secrets" className="font-medium text-foreground underline">
          Secrets
        </Link>
        .
      </Callout>

      <H2 id="developer">Developer access</H2>
      <P>
        Black Whole also exposes a Model Context Protocol endpoint, so an external AI tool you already
        use can reach your account through a standard, authenticated interface. It is aimed at
        developers who want the same capability inside their own editor rather than in a browser tab.
      </P>
    </article>
  );
}
