import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, UL, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/tools")({
  head: () => ({
    meta: [
      { title: "Tools Panel — Black Whole Docs" },
      {
        name: "description",
        content:
          "Manage your project's secrets, configurations, database, monitoring, security, publishing, and integrations from the Tools panel.",
      },
      { property: "og:title", content: "Tools Panel — Black Whole Docs" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/tools" }],
  }),
  component: ToolsDocs,
});

function ToolsDocs() {
  return (
    <article>
      <DocTitle kicker="Reference">Tools Panel</DocTitle>
      <Lead>
        Every project has a Tools panel — click <strong>Tools</strong> in the workspace top bar.
        It holds everything your project needs beyond code: secrets, environment settings,
        database, health checks, and publishing controls.
      </Lead>

      <H2 id="secrets">Secrets</H2>
      <P>Store API keys and other sensitive values. They are encrypted before they touch the database, and values are never shown again after you save them.</P>
      <UL>
        <li>Click <strong>New Secret</strong>, enter a key name (e.g. <code>STRIPE_KEY</code>) and its value.</li>
        <li>Use the eye icon to mask/unmask while typing; edit or delete anytime.</li>
        <li>Secrets are per-project — the agent can read key <em>names</em> during a build, never values.</li>
      </UL>
      <P>
        Example: the site needs Stripe checkout. Add a secret called <code>STRIPE_KEY</code> with
        the key from your Stripe dashboard, then tell the agent "add Stripe checkout using
        STRIPE_KEY". The agent wires the checkout up by name — the value itself never appears in
        the chat, the code, or the panel after you save it.
      </P>

      <H2 id="configurations">Configurations</H2>
      <P>Non-sensitive environment values — feature flags, public endpoints, debug toggles. Same add/edit/delete flow as Secrets, but values stay visible.</P>
      <P>
        Example: add a configuration called <code>DEBUG</code> with the value <code>true</code>
        while you chase a misbehaving form, then delete it when the problem is fixed. Because the
        value stays visible, anyone on the project can see at a glance which toggles are on.
      </P>

      <H2 id="database">Database</H2>
      <P>See your project's database status and tables at a glance.</P>
      <UL>
        <li><strong>Connect Supabase:</strong> paste your Supabase project URL and anon key (service-role key optional). The connection is tested before saving.</li>
        <li>Credentials are stored as an encrypted secret + visible config, so you can rotate them anytime.</li>
        <li><strong>Disconnect</strong> removes all three stored values.</li>
      </UL>
      <P>
        Example: a contact form that stores submissions. Connect Supabase, and the agent can create
        the table and wire the form to it. If the connection test fails on save, the URL or key is
        wrong — fix it there rather than debugging the form first.
      </P>

      <H2 id="monitoring">Monitoring</H2>
      <P>Live health check for your project — pings the API and shows real response latency. Hit <strong>Re-check</strong> anytime you suspect something is slow.</P>
      <P>
        Example: the site feels slow after a deploy. Open Monitoring and hit <strong>Re-check</strong>:
        the latency number tells you whether the API is actually slow or the problem is in the
        page itself, before you ask the agent to change anything.
      </P>

      <H2 id="security">Security</H2>
      <P>A checklist of the hardening already applied to your project (encrypted keys, rate limiting, ownership checks). <strong>Run scan</strong> re-verifies each item live.</P>
      <P>
        Example: after adding a form that collects email addresses, run the scan. It re-verifies
        each item against the live project and reports which pass — if an item fails, it names the
        item instead of giving the project a clean bill of health it has not earned.
      </P>

      <H2 id="publishing">Publishing</H2>
      <P>Set a custom domain and toggle public/unlisted visibility without leaving the workspace.</P>
      <P>
        Example: you own a domain for the project. Open Tools, then Publishing, and record the
        domain in the custom domain field so the project and its settings stay tied to it. Saving
        the field does not move DNS by itself — the records are set wherever the domain is
        registered.
      </P>

      <H2 id="integrations">Integrations</H2>
      <P>Jump to the connectors page to link GitHub, Stripe, Notion, or Linear.</P>
      <P>
        Example: link GitHub here, then ask the agent to "push this to my GitHub repo" — the
        repository becomes the portable copy of the project, with full version history and a deploy
        source for any host that reads Git.
      </P>

      <Note title="Tip">
        You don't have to open the panel for everything — just tell the agent what you want
        ("add a secret called API_KEY", "check the database") and it will do it. See{" "}
        <a href="/docs/agent-commands" className="underline">Agent Commands</a>.
      </Note>
    </article>
  );
}
