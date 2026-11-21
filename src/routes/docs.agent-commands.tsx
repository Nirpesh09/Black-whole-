import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P, UL, Note, Table } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/agent-commands")({
  head: () => ({
    meta: [
      { title: "Agent Commands — Black Whole Docs" },
      {
        name: "description",
        content:
          "Control your project's tools by talking to the agent: manage secrets, check the database, run security scans, and more.",
      },
      { property: "og:title", content: "Agent Commands — Black Whole Docs" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/agent-commands" }],
  }),
  component: AgentCommandsDocs,
});

function AgentCommandsDocs() {
  return (
    <article>
      <DocTitle kicker="Reference">Agent Commands</DocTitle>
      <Lead>
        The agent can manage your project's Tools panel by command. Just type what you want
        in the chat — no need to open the panel or click through forms.
      </Lead>

      <H2 id="commands">What you can ask for</H2>
      <Table
        head={["Say", "The agent will"]}
        rows={[
          ["“Add a secret called STRIPE_KEY”", "Create an encrypted secret (it will ask you for the value)."],
          ["“List my secrets”", "Show the secret key names in this project."],
          ["“Delete the OLD_KEY secret”", "Remove that secret after confirming."],
          ["“Add a config DEBUG=true”", "Save a non-sensitive configuration value."],
          ["“Check the database”", "Report connection status and table counts."],
          ["“Is the site healthy?”", "Run a live health check with latency."],
          ["“Run a security scan”", "Verify the security checklist and report results."],
        ]}
      />

      <H2 id="examples">Worked examples</H2>

      <H2 id="example-secret">Adding a secret</H2>
      <P>
        You: "Add a secret called STRIPE_KEY." The agent creates the secret and asks you for the
        value. Paste it in — the value is encrypted before it touches the database and is never
        shown again, not even to you. From then on the agent can use the key by name during builds
        ("add Stripe checkout using STRIPE_KEY") without ever seeing the value itself.
      </P>

      <H2 id="example-database">Checking the database</H2>
      <P>
        You: "Check the database." The agent reports the connection status and the table counts for
        the project. If it reports a broken connection, open Tools, then Database, and check the
        stored Supabase URL and anon key — the connection is tested before saving, so a bad value
        fails loudly there instead of silently breaking the site later.
      </P>

      <H2 id="example-health">Checking the site's health</H2>
      <P>
        You: "Is the site healthy?" The agent runs a live health check against the project's API
        and reports real response latency. If something is slow, the Tools panel's Monitoring
        section shows the same check with a Re-check button, so you can watch the number move as
        you fix things.
      </P>

      <H2 id="example-scan">Running a security scan</H2>
      <P>
        You: "Run a security scan." The agent re-verifies the project's security checklist live —
        encrypted keys, rate limiting, ownership checks — and reports which items pass. If an item
        fails, it says which one and what it means, rather than giving the project a clean bill of
        health it has not earned.
      </P>

      <H2 id="example-combined">Combining commands with a build</H2>
      <P>
        You: "Add a secret called RESEND_KEY, then wire up the contact form to send email with
        it." The agent handles both in one run: it creates the secret and asks for the value, then
        builds the form and connects it to the email service using that key by name. If the key is
        missing or wrong, the build says so plainly instead of shipping a form that silently fails.
      </P>

      <H2 id="rules">Rules the agent follows</H2>
      <UL>
        <li><strong>Secret values are never read back.</strong> The agent can list key names and create/delete them, but values stay encrypted.</li>
        <li><strong>Destructive actions ask first.</strong> Deleting a secret or config always needs your confirmation.</li>
        <li><strong>Project-scoped.</strong> Commands only affect the project whose workspace you're in.</li>
      </UL>

      <H2 id="phrasing">How to phrase a command</H2>
      <P>
        Name the thing and the action: "Add a secret called X", "List my secrets", "Check the
        database". One command per sentence keeps the result predictable — the agent confirms
        destructive actions before doing them, so a vague request cannot accidentally delete
        something you wanted to keep.
      </P>

      <Note title="Tip">
        Combine commands with builds: "Add a secret called RESEND_KEY, then wire up the contact
        form to send email with it." The agent handles both in one run.
      </Note>
    </article>
  );
}
