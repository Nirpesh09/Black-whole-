import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/site/PageShell";

const PAGE_URL = "https://blackwhole.online/features";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: [
      { title: "Features — what Black Whole actually does | Black Whole" },
      {
        name: "description",
        content:
          "A verified list of Black Whole capabilities: agent builds, file-by-file generation, publishing and custom domains, the Superagent with a real computer, OS and game builders, connectors, secrets, checkpoints and credits — with limits stated.",
      },
      { property: "og:title", content: "Features — what Black Whole actually does" },
      {
        property: "og:description",
        content:
          "Every capability on this page is in the product today, and each one lists what it does not do.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: PAGE_URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: PAGE_URL }],
  }),
  component: FeaturesPage,
});

type Feature = { title: string; what: string; needs: string; limit: string; doc?: string; docLabel?: string };

const GROUPS: { group: string; intro: string; items: Feature[] }[] = [
  {
    group: "Building",
    intro: "The core loop: describe a site, watch it get built file by file, then keep editing it.",
    items: [
      {
        title: "Prompt to a working site",
        what: "You describe the site in plain language. The agent reads the brief, extracts the goal, audience and required sections, then writes real HTML, CSS and JavaScript files rather than filling a template.",
        needs: "An account. Free plan includes 25 build credits a month.",
        limit: "A single run has a scope it can hold; very large multi-page briefs are better split into successive builds.",
        doc: "/docs/getting-started",
        docLabel: "Getting started",
      },
      {
        title: "Inspectable build pipeline",
        what: "Every build moves through the same stages — analyse, plan, write, verify, preview — and each stage appears in the activity panel because the server emitted a real event for it.",
        needs: "Nothing beyond starting a build.",
        limit: "The panel shows what the agent actually did, not a simulation; if a step fails it is shown as failed rather than skipped.",
        doc: "/docs",
        docLabel: "How the pipeline works",
      },
      {
        title: "Editing without losing the URL",
        what: "Changes are applied to the existing project, so a published site keeps its address across edits instead of being replaced by a new one.",
        needs: "An existing project.",
        limit: "Large structural changes can still affect layout on pages you did not mention; review after a big edit.",
        doc: "/docs/editing",
        docLabel: "Editing and iterating",
      },
      {
        title: "Templates",
        what: "A gallery of ready-made starting points you can browse before building, so you can see the shape of an output before spending credits.",
        needs: "No account to browse.",
        limit: "A template is a starting point, not a finished site; content and copy still need to be yours.",
        doc: "/templates",
        docLabel: "Browse templates",
      },
      {
        title: "Checkpoints",
        what: "Saved points in a project's history that you can return to when an edit goes the wrong way.",
        needs: "An existing project.",
        limit: "Checkpoints capture project state, not external services you connected.",
        doc: "/docs/checkpoints",
        docLabel: "Checkpoints",
      },
    ],
  },
  {
    group: "Shipping",
    intro: "Getting the result onto the internet, on an address you control.",
    items: [
      {
        title: "Publishing",
        what: "A built site can be published from the dashboard and becomes reachable at a public URL.",
        needs: "An account and a built project.",
        limit: "Publishing is not a review step: what you publish is what visitors get, including any placeholder copy you left in.",
        doc: "/docs/publishing",
        docLabel: "Publishing",
      },
      {
        title: "Custom domains",
        what: "Point your own domain at a published site, with the DNS records shown in the product.",
        needs: "A domain you control, plus DNS access at your registrar.",
        limit: "Propagation is controlled by DNS, not by the platform, so it can take time to become visible everywhere.",
        doc: "/docs/domains",
        docLabel: "Custom domains",
      },
      {
        title: "GitHub publishing",
        what: "Send project code to a GitHub repository so the work is not trapped inside the platform.",
        needs: "A GitHub account and a connected repository.",
        limit: "The connection is authorized by you; the platform cannot push to repositories you have not granted.",
        doc: "/docs/publishing",
        docLabel: "Publishing and GitHub",
      },
    ],
  },
  {
    group: "The Superagent",
    intro: "The part that is not a website builder: an agent with a machine it can operate.",
    items: [
      {
        title: "A real computer behind the agent",
        what: "The Superagent can browse the web, run commands and work inside a sandbox rather than only emitting text.",
        needs: "An account with credits available.",
        limit: "It acts only within the environment it is given and the permissions configured for that run.",
        doc: "/docs/superagent",
        docLabel: "The super agent",
      },
      {
        title: "Background runs",
        what: "A run continues server-side, so closing the tab does not cancel work that is already in progress.",
        needs: "A started run.",
        limit: "You still have to come back to review the result; a background run does not ask you questions mid-flight.",
        doc: "/docs/superagent",
        docLabel: "How runs continue",
      },
      {
        title: "Agent commands",
        what: "Explicit commands you can give the agent to control how it works instead of only what it builds.",
        needs: "An active session.",
        limit: "Commands change agent behaviour, not platform limits such as credits.",
        doc: "/docs/agent-commands",
        docLabel: "Agent commands",
      },
      {
        title: "Connectors and secrets",
        what: "Authorized integrations and stored secrets let a build reach services without hard-coding credentials into the generated site.",
        needs: "Authorization per connector; secrets added by you.",
        limit: "Only services that support the connection can be used; a secret is not a grant of access to anything else.",
        doc: "/docs/connectors",
        docLabel: "Connectors",
      },
    ],
  },
  {
    group: "Beyond websites",
    intro: "Two other output types, both real but narrower than the website builder.",
    items: [
      {
        title: "OS builder",
        what: "Ask for a desktop-like environment and the platform assembles a working interface in the browser — windows, apps, settings and wallpaper.",
        needs: "An account and credits.",
        limit: "It is a simulated environment built from web technology, not a virtual machine or a real operating system.",
        doc: "/docs/os-builder",
        docLabel: "OS builder",
      },
      {
        title: "Game builder",
        what: "One prompt can produce a playable game that runs in the browser, with no engine install on the visitor's side.",
        needs: "An account and credits.",
        limit: "Web export sizes are real: heavier games load more slowly, and we publish our measured bundle sizes rather than promising instant loads.",
        doc: "/docs/games",
        docLabel: "Games",
      },
    ],
  },
  {
    group: "Account and control",
    intro: "The parts that decide cost, access and what you can take with you.",
    items: [
      {
        title: "Credits and plans",
        what: "Builds consume credits. Free includes 25 a month; Pro and Premium are one-time monthly purchases with larger allowances, and top-up credits do not expire.",
        needs: "Nothing to view pricing.",
        limit: "Credits are consumed by compute as a build runs; they are not refunded by a build you dislike.",
        doc: "/pricing",
        docLabel: "See pricing",
      },
      {
        title: "Bring your own model key",
        what: "You can optionally connect your own provider key instead of using hosted models.",
        needs: "A provider account and key.",
        limit: "Your provider's limits and billing then apply, and availability depends on that provider.",
        doc: "/docs/models-gateway",
        docLabel: "Models gateway",
      },
      {
        title: "Security and privacy",
        what: "Documented handling of accounts, secrets, generated code and data, written to match what the product does.",
        needs: "Nothing.",
        limit: "It describes current practice, not a certification claim.",
        doc: "/docs/security",
        docLabel: "Security and privacy",
      },
    ],
  },
];

function FeaturesPage() {
  return (
    <PageShell
      eyebrow="Features"
      title="What Black Whole does, and what it does not"
      intro="Every capability below is in the product today. Each one states what it needs and where it stops, because a feature list that only lists benefits is the reason people distrust AI tools."
    >
      <section style={{ maxWidth: 880, margin: "0 auto", padding: "0 20px 60px" }}>
        {GROUPS.map((g) => (
          <div key={g.group} style={{ marginBottom: 40 }}>
            <h2 style={{ fontSize: 24, margin: "8px 0 6px" }}>{g.group}</h2>
            <p style={{ fontSize: 15, lineHeight: 1.7, color: "#6B6357", marginTop: 0 }}>{g.intro}</p>
            <div style={{ display: "grid", gap: 14 }}>
              {g.items.map((f) => (
                <article
                  key={f.title}
                  style={{ border: "1px solid rgba(28,25,23,0.10)", borderRadius: 14, padding: "18px 20px" }}
                >
                  <h3 style={{ fontSize: 18, margin: "0 0 8px" }}>{f.title}</h3>
                  <p style={{ fontSize: 15, lineHeight: 1.7, margin: "0 0 10px" }}>{f.what}</p>
                  <p style={{ fontSize: 14, lineHeight: 1.6, color: "#6B6357", margin: "0 0 6px" }}>
                    <strong style={{ color: "#1C1917" }}>Needs:</strong> {f.needs}
                  </p>
                  <p style={{ fontSize: 14, lineHeight: 1.6, color: "#6B6357", margin: "0 0 10px" }}>
                    <strong style={{ color: "#1C1917" }}>Limit:</strong> {f.limit}
                  </p>
                  {f.doc && (
                    <Link to={f.doc} style={{ fontSize: 14, fontWeight: 600, color: "#F2532A", textDecoration: "none" }}>
                      {f.docLabel} →
                    </Link>
                  )}
                </article>
              ))}
            </div>
          </div>
        ))}
        <p style={{ fontSize: 15, lineHeight: 1.7, color: "#6B6357" }}>
          How these fit together end to end is on <Link to="/how-it-works" style={{ color: "#F2532A" }}>how it works</Link>.
          Worked, measured examples are on <Link to="/examples" style={{ color: "#F2532A" }}>examples</Link>.
        </p>
      </section>
    </PageShell>
  );
}
