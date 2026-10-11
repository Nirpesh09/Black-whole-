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

      <H2 id="rules">Rules the agent follows</H2>
      <UL>
        <li><strong>Secret values are never read back.</strong> The agent can list key names and create/delete them, but values stay encrypted.</li>
        <li><strong>Destructive actions ask first.</strong> Deleting a secret or config always needs your confirmation.</li>
        <li><strong>Project-scoped.</strong> Commands only affect the project whose workspace you're in.</li>
      </UL>

      <Note title="Tip">
        Combine commands with builds: "Add a secret called RESEND_KEY, then wire up the contact
        form to send email with it." The agent handles both in one run.
      </Note>
    </article>
  );
}
