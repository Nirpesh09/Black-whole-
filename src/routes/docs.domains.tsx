import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P, OL, UL, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/domains")({
  head: () => ({
    meta: [
      { title: "Custom domains — Black Whole docs" },
      {
        name: "description",
        content:
          "How addresses work on Black Whole: your free published address, the custom domain field in the workspace, and pointing your own domain at a self-hosted copy with DNS records.",
      },
      { property: "og:title", content: "Custom domains — Black Whole docs" },
      {
        property: "og:description",
        content: "Published addresses, the custom domain field, and DNS setup for your own domain.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/domains" }],
  }),
  component: Domains,
});

function Domains() {
  return (
    <article>
      <DocTitle kicker="Guide">Custom domains</DocTitle>
      <Lead>
        Every published Black Whole site gets a public address immediately. If you own a domain,
        you can put the site on it too — this page explains the three levels, from zero setup to
        full control.
      </Lead>

      <H2 id="published-address">Your published address</H2>
      <P>
        When you publish from the workspace, your site goes live at a Black Whole address based on
        your project: https://&lt;your-name&gt;.blackwhole.online — for example, a project
        named TutorSphere goes live at https://tutorsphere.blackwhole.online. It is
        HTTPS-secured, updates every time you republish, and needs no DNS or hosting setup on your
        side. For many projects this is all you will ever need.
      </P>

      <H2 id="domain-field">The custom domain field</H2>
      <P>
        In the workspace, open Tools and then Publishing. The custom domain field records the
        domain you intend to serve this project from, so the project and its settings stay tied
        to that domain. Saving the field does not move DNS by itself — the records below are what
        actually route traffic, and they are set wherever your domain is registered.
      </P>

      <H2 id="own-domain">Pointing your own domain at a self-hosted copy</H2>
      <P>
        If you export the project through GitHub and host it yourself (any static host or your
        own server), point your domain at that host:
      </P>
      <OL>
        <li>Deploy the exported repository on your host and note the address it gives you.</li>
        <li>
          For an apex domain (example.com), add the A or ALIAS/ANAME record your host specifies.
        </li>
        <li>
          For a subdomain (www.example.com or app.example.com), add a CNAME record pointing at
          the host address.
        </li>
        <li>
          Wait for DNS to propagate — minutes usually, up to a day in the worst case — then let
          the host issue its HTTPS certificate, which is automatic on most hosts.
        </li>
      </OL>
      <Note title="DNS lives at your registrar">
        Black Whole never sees or changes your registrar account. If a record looks right but the
        domain does not resolve, the cause is almost always propagation time or a conflicting old
        record — remove stale A/CNAME entries for the same name and check again.
      </Note>

      <H2 id="which">Which level do you need?</H2>
      <UL>
        <li>Sharing a link or launching fast: the published Black Whole address.</li>
        <li>Branding a project you still host here: record the domain in Tools, then Publishing.</li>
        <li>
          Full control of hosting and DNS: export through GitHub, host anywhere, and point your
          domain with the records above.
        </li>
      </UL>
    </article>
  );
}
