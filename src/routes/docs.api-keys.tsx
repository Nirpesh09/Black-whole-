import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, OL, UL, Table, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/api-keys")({
  head: () => ({
    meta: [
      { title: "Connecting your own AI provider key to Black Whole" },
      {
        name: "description",
        content:
          "Use Black Whole for free with your own OpenAI, Anthropic, Google, Mistral or OpenRouter key. How keys are stored, verified, encrypted, and revoked.",
      },
      { property: "og:title", content: "Connecting your own AI provider key to Black Whole" },
      {
        property: "og:description",
        content:
          "Bring your own API key: supported providers, setup steps, encryption, and revocation.",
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
      <DocTitle kicker="Guide">Connecting your API key</DocTitle>
      <Lead>
        Black Whole's builder is free to use with your own AI provider account. You connect a key once,
        pick a model from that provider, and every build runs on your account at your provider's
        rates. Black Whole adds no markup to those calls and takes no credits for them.
      </Lead>

      <H2 id="why">Why bring your own key</H2>
      <P>
        Running a strong model is the expensive part of an AI builder. Rather than hide that behind
        a subscription everyone has to pay, Black Whole lets you choose: either subscribe to Pro and use
        the hosted Power and Max modes, or connect a key and pay your provider directly. Heavy users
        with an existing provider account almost always pay less with their own key. People who do
        not want another account to manage prefer Pro.
      </P>

      <H2 id="providers">Supported providers</H2>
      <Table
        head={["Provider", "Where to get a key", "Key format"]}
        rows={[
          ["OpenAI", "platform.openai.com → API keys", "sk-…"],
          ["Anthropic", "console.anthropic.com → API keys", "sk-ant-…"],
          ["Google AI Studio", "aistudio.google.com → Get API key", "AIza…"],
          ["Mistral", "console.mistral.ai → API keys", "Alphanumeric string"],
          ["OpenRouter", "openrouter.ai → Keys", "sk-or-…"],
          ["DeepSeek", "platform.deepseek.com → API keys", "sk-…"],
          ["Together", "api.together.xyz → Settings → API keys", "Alphanumeric string"],
          ["Custom endpoint", "Any OpenAI-compatible server you run", "Whatever your server expects"],
        ]}
      />

      <H2 id="setup">Connecting a key</H2>
      <OL>
        <li>Open the model picker above the message box and choose <strong>Add your own key</strong>.</li>
        <li>Pick the provider. For a custom endpoint, enter its base URL and pick the API format it speaks.</li>
        <li>Paste the key and give the connection a label — useful when you keep separate work and personal keys.</li>
        <li>
          Save. Black Whole immediately makes a real call to the provider to verify the key and to fetch the
          list of models your account can actually use. If the key is wrong, expired, or has no
          billing attached, you see the provider's own error message straight away.
        </li>
        <li>Choose a model from that list, and start building.</li>
      </OL>

      <Note title="Verification is a real call">
        Black Whole does not just check that a key looks well-formed. It contacts the provider. A key that
        saves successfully is a key that works, and the model list you see is the list your account
        is entitled to — not a hard-coded catalogue.
      </Note>

      <H2 id="storage">How your key is stored</H2>
      <P>
        Keys are encrypted with AES-256-GCM before they touch the database. The encryption key lives
        only in the server environment and is never present in the browser, in the page source, or
        in any response Black Whole sends you. What is stored is opaque ciphertext with an authentication
        tag, so a modified record fails to decrypt rather than decrypting to something else.
      </P>
      <UL>
        <li>The key is decrypted only inside the server process, only for the duration of one build.</li>
        <li>The interface only ever shows a hint — the last four characters — so you can tell two keys apart.</li>
        <li>No support process, log line, or error message reveals a full key.</li>
        <li>Row-level security means your connection rows are readable only by your own account.</li>
      </UL>

      <H2 id="cost">What it costs you</H2>
      <P>
        You are billed by your provider for the tokens each build consumes, exactly as if you had
        called their API yourself. A typical single-page build is a few cents on a mid-tier model and
        more on a frontier model. Black Whole shows the usage it recorded for each connection so you can
        compare it against your provider's dashboard.
      </P>

      <H3>Keeping costs down</H3>
      <UL>
        <li>Use a mid-tier model for drafts and switch to a frontier model for the final pass.</li>
        <li>Correct specific sections rather than asking for full rebuilds.</li>
        <li>Set a spending limit in your provider's dashboard — Black Whole cannot exceed a limit set there.</li>
      </UL>

      <H2 id="revoke">Removing a key</H2>
      <P>
        Delete the connection in the model picker and the encrypted record is removed. If you
        suspect a key has been exposed anywhere, revoke it in your provider's dashboard as well —
        that is the only action that invalidates a key everywhere, including copies outside Black Whole.
      </P>

      <H2 id="pro">Prefer not to manage a key?</H2>
      <P>
        Pro includes Black Whole's hosted Power and Max modes with no provider account required. Details on
        the{" "}
        <Link to="/pricing" className="font-medium text-[#B23A18] underline">
          pricing page
        </Link>{" "}
        and in{" "}
        <Link to="/docs/credits" className="font-medium text-[#B23A18] underline">
          Credits and plans
        </Link>
        .
      </P>
    </article>
  );
}
