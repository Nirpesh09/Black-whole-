import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P, OL, UL, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/database")({
  head: () => ({
    meta: [
      { title: "Your site's database — Black Whole docs" },
      {
        name: "description",
        content:
          "How data works in a Black Whole site: tables the agent creates for bookings, signups, products and content, where to see them, and what happens to data when you republish or export.",
      },
      { property: "og:title", content: "Your site's database — Black Whole docs" },
      {
        property: "og:description",
        content: "Tables, rows, and persistence for the data your generated site collects.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/database" }],
  }),
  component: Database,
});

function Database() {
  return (
    <article>
      <DocTitle kicker="Guide">Your site's database</DocTitle>
      <Lead>
        When a site needs to remember things — bookings, contact messages, product catalogues,
        user content — the agent gives it a real database, not a pretend one. This page explains
        what gets created and how to work with it.
      </Lead>

      <H2 id="how">How it works</H2>
      <P>
        Ask for a feature that stores data ("let visitors book a table", "save newsletter
        signups") and the agent creates the tables it needs in your project's backend database,
        writes the code that reads and writes them, and connects the site's forms and pages to
        them. Data your visitors submit is stored in those tables and survives republishing —
        publishing replaces the site's code, never its data.
      </P>

      <H2 id="see">Seeing your data</H2>
      <P>
        Open the agent's Files view and look in the entities folder: it lists the workspace's
        tables with live row counts, so you can confirm at a glance that signups, bookings, or
        orders are actually being recorded. To inspect or change individual records, just ask the
        agent — "show me today's bookings" or "delete the test signup" — and it will query the
        table for you and report what it found.
      </P>

      <H2 id="change">Changing the shape of your data</H2>
      <UL>
        <li>Ask in plain language: "add a phone number to bookings" — the agent alters the table and updates the forms that use it.</li>
        <li>New features get new tables rather than overloading old ones, so old data stays readable.</li>
        <li>Before a big restructure, the agent takes a checkpoint — you can roll the project back if the change was wrong.</li>
      </UL>

      <H2 id="export">Exporting and ownership</H2>
      <P>
        The database belongs to your project. If you export the code through GitHub and host the
        site yourself, ask the agent for a data export before you move — it can produce your
        tables in a portable format you can import into your own database.
      </P>
      <Note title="Test data">
        While you build, you will create test rows. Ask the agent to clear test data before you
        launch so your real numbers start from zero.
      </Note>
    </article>
  );
}
