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
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/connectors" }],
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

      <H2 id="github">GitHub</H2>
      <P>
        Open <strong>Connectors</strong>, pick GitHub, and click <strong>Connect</strong>. You
        authorise on GitHub's own screen — Black Whole never sees your GitHub password. It receives
        a token you can revoke at any time from your GitHub settings.
      </P>
      <P>
        Once connected, the agent can push project code to a repository, create branches, and open
        pull requests. Try: "Push this to my GitHub repo" or "Create a branch for the new pricing
        page." The repository becomes the portable copy of your project: full version history, an
        ordinary repo you can open in any editor, and a deploy source for any host that reads Git.
      </P>

      <H2 id="stripe">Stripe</H2>
      <P>
        Open <strong>Connectors</strong>, pick Stripe, and click <strong>Connect</strong>, then
        complete the OAuth flow or paste a key when asked. The agent can then add checkout and
        payment flows to your site — try: "Add Stripe checkout for the pricing page." The key
        itself is stored encrypted, and the agent uses it by name during builds without ever
        showing the value.
      </P>

      <H2 id="notion">Notion</H2>
      <P>
        Open <strong>Connectors</strong>, pick Notion, and click <strong>Connect</strong>. The
        agent can read your Notion pages and databases and use them as content for your site — try:
        "Use my Notion blog database as the content for the blog page." The pages stay in Notion;
        Black Whole reads them when it builds, it does not copy your workspace into the project.
      </P>

      <H2 id="linear">Linear</H2>
      <P>
        Open <strong>Connectors</strong>, pick Linear, and click <strong>Connect</strong>. The
        agent can create and manage issues from build feedback — try: "Create a Linear issue for
        the broken checkout button." Issues created this way carry the context of the build they
        came from, so the person picking them up does not have to reconstruct what broke.
      </P>

      <H2 id="not-connected">If a connector isn't connected yet</H2>
      <P>
        Mention a connector the project does not have and the agent will say so plainly instead of
        faking it — "GitHub isn't connected for this project yet" — and point you at the
        Connectors page. A build that needs a real OAuth grant or API key cannot proceed on a
        pretence, and the agent does not try.
      </P>

      <H2 id="disconnect">Disconnecting and rotating tokens</H2>
      <P>
        Click <strong>Disconnect</strong> on any connector and the stored token is deleted
        immediately — the agent loses access to that service at once, and builds that depended on
        it will say so. To rotate a token, disconnect and connect again; the new grant replaces
        the old one, and nothing about the project itself changes.
      </P>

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
