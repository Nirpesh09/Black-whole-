import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P, UL, Note, Table } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/connectors")({
  head: () => ({
    meta: [
      { title: "Connectors — Black Whole Docs" },
      {
        name: "description",
        content:
          "Connect GitHub, Stripe, Notion, and Linear to your Black Whole projects. Tokens are encrypted and the agent can use them in builds.",
      },
      { property: "og:title", content: "Connectors — Black Whole Docs" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ConnectorsDocs,
});

function ConnectorsDocs() {
  return (
    <article>
      <DocTitle kicker="Reference">Connectors</DocTitle>
      <Lead>
        Connectors link your external accounts so the agent can work with them during builds —
        push code to GitHub, take payments with Stripe, or pull content from Notion.
        Find them under <strong>Connectors</strong> in the dashboard nav.
      </Lead>

      <H2 id="available">Available connectors</H2>
      <Table
        head={["Connector", "What the agent can do with it"]}
        rows={[
          ["GitHub", "Push project code to a repository, create branches and pull requests."],
          ["Stripe", "Add checkout and payment flows to your site."],
          ["Notion", "Read pages and databases as content for your site."],
          ["Linear", "Create and manage issues from build feedback."],
        ]}
      />

      <H2 id="connect">Connecting</H2>
      <UL>
        <li>Open <strong>Connectors</strong>, pick a service, and click <strong>Connect</strong>.</li>
        <li>Complete the OAuth flow or paste a personal access token when asked.</li>
        <li>Tokens are encrypted with AES-256 before storage — never saved as plain text.</li>
        <li><strong>Disconnect</strong> anytime; the stored token is deleted immediately.</li>
      </UL>

      <H2 id="using">Using a connector in a build</H2>
      <P>
        Once connected, just mention it in your prompt: "Push this to my GitHub repo" or
        "Add Stripe checkout for the pricing page." The agent handles the rest. If a connector
        needs a real OAuth grant or API key that isn't connected yet, the agent will say so
        plainly instead of faking it.
      </P>

      <Note title="Security">
        Connector tokens are scoped to your account. The agent only uses the connector you
        name, and only inside your own projects.
      </Note>
    </article>
  );
}
