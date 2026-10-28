import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P, OL, UL, Table, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/api-keys")({
  head: () => ({
    meta: [
      { title: "API keys — Black Whole docs" },
      {
        name: "description",
        content:
          "Two kinds of keys in Black Whole: your own AI provider keys in Settings → API Keys for builds, and project secrets in Tools → Secrets for the site you are building. How to add, use, and rotate both safely.",
      },
      { property: "og:title", content: "API keys — Black Whole docs" },
      {
        property: "og:description",
        content:
          "Your own provider keys for builds, project secrets for your site, and the rules that keep both safe.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ApiKeys,
});

function ApiKeys() {
  return (
    <article>
      <DocTitle kicker="Reference">API keys</DocTitle>
      <Lead>
        Black Whole builds on its own hosted capacity using your monthly build credits, so most
        people never need a key at all. Keys come in only when you want to bring your own
        provider capacity to a build, or when the site you are building calls an outside
        service. Those are two different stores, and mixing them up is the most common mistake.
      </Lead>

      <H2 id="two-kinds">Two kinds of keys</H2>
      <Table
        head={["Kind", "Where it lives", "What it unlocks"]}
        rows={[
          [
            "Your own provider keys",
            "Settings → API Keys",
            "AI providers you connect for builds, when you turn on 'Use my connected keys for builds'.",
          ],
          [
            "Project secrets",
            "Tools → Secrets, inside a project workspace",
            "The site being built: its payment key, email provider key, or anything else its code calls at runtime.",
          ],
          [
            "Connector keys",
            "Connected inside each connector",
            "Third-party services linked to a project, such as GitHub or Stripe, stored encrypted.",
          ],
        ]}
      />
      <P>
        A key in Settings never becomes part of a site you build, and a project secret never
        pays for a build. If a key is not doing what you expected, check which of the two
        stores it is in first.
      </P>

      <H2 id="add">Adding your own provider key</H2>
      <OL>
        <li>Open Settings, then API Keys.</li>
        <li>Paste the key you got from the provider&apos;s own dashboard.</li>
        <li>
          Turn on &lsquo;Use my connected keys for builds&rsquo; so builds use your connected
          keys instead of Black Whole&apos;s hosted capacity.
        </li>
        <li>
          Try a small build. If the provider rejects the key, the build tells you so — check the
          key in the provider&apos;s dashboard and paste it again.
        </li>
      </OL>
      <P>
        One example: the Game Builder needs an NVIDIA key. Without one connected, it says so
        plainly and points you to Settings → API Keys instead of failing silently.
      </P>

      <H2 id="vs-secrets">Your keys vs project secrets</H2>
      <P>
        Project secrets are covered in full on the{" "}
        <Link to="/docs/secrets" className="font-medium text-[#B23A18] underline">
          secrets page
        </Link>
        : add a name and a value in Tools → Secrets, tell the agent in plain language what the
        key is for, and the code reads it by name. Values are stored encrypted and are never
        shown again after you save them, never printed into chat, and never written into the
        published site&apos;s visible output.
      </P>
      <P>
        The same rule covers both stores: a key that ever appears in a chat, a screenshot, or
        a public place is exposed. Rotate it at the provider first, then update it here.
        Deleting a key takes effect immediately — code or builds that read it will fail until
        you add a replacement.
      </P>

      <H2 id="rules">Rules that keep keys safe</H2>
      <UL>
        <li>Never paste a key into the prompt. The chat becomes part of the conversation; the key stores exist precisely so keys stay out of prompts, code, and history.</li>
        <li>One key per provider, named after what it unlocks — never bundle several keys into one value.</li>
        <li>Keys are yours alone: Black Whole never shows another account&apos;s keys, and your keys are never shared with other users or projects.</li>
        <li>Revoke a key in the provider&apos;s own dashboard as well when you stop using it — deleting it here does not revoke it there.</li>
      </UL>

      <Note title="Do you need a key at all?">
        No, not to build. Every plan — including Free — builds on Black Whole&apos;s own
        capacity with no key and no card required, charged in build credits by the kind of run.
        Add your own keys only when you want a specific provider to serve your builds, or when
        the site you are building calls an outside service.
      </Note>

      <H2 id="troubleshooting">When a key does not work</H2>
      <UL>
        <li>
          <strong>Build says the key was rejected:</strong> the value is wrong, expired, or
          revoked at the provider. Copy it fresh from the provider&apos;s dashboard and paste it
          again.
        </li>
        <li>
          <strong>Build ignores your key:</strong> check that &lsquo;Use my connected keys for
          builds&rsquo; is on. With it off, builds use Black Whole&apos;s hosted capacity.
        </li>
        <li>
          <strong>A site feature fails at runtime:</strong> that is usually a project secret,
          not an account key — check Tools → Secrets in that project, not Settings → API Keys.
        </li>
      </UL>
    </article>
  );
}
