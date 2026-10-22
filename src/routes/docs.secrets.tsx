import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P, OL, UL, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/secrets")({
  head: () => ({
    meta: [
      { title: "Secrets and environment values — Black Whole docs" },
      {
        name: "description",
        content:
          "How secrets work in Black Whole: storing API keys for your project in the Tools panel, how the agent uses them without exposing them, and how they differ from your own provider keys.",
      },
      { property: "og:title", content: "Secrets and environment values — Black Whole docs" },
      {
        property: "og:description",
        content: "Store project API keys safely, and how the agent uses them without printing them.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Secrets,
});

function Secrets() {
  return (
    <article>
      <DocTitle kicker="Guide">Secrets and environment values</DocTitle>
      <Lead>
        Real sites talk to other services — payments, email, maps, AI models — and those services
        authenticate with keys. Secrets are how you give your project those keys without pasting
        them into chat or hard-coding them into the site.
      </Lead>

      <H2 id="add">Adding a secret</H2>
      <OL>
        <li>Open your project workspace and go to Tools, then Secrets.</li>
        <li>Add a name (for example STRIPE_SECRET_KEY) and the value.</li>
        <li>
          Tell the agent what the key is for in plain language — "use my Stripe key for checkout"
          — and it wires the code to read the secret by name.
        </li>
      </OL>
      <P>
        Values are stored encrypted in your project's backend. The agent reads a secret when it
        runs your code, but a secret's value is never printed into the chat, the code it writes,
        or the published site's visible output.
      </P>

      <H2 id="rules">Rules that keep secrets safe</H2>
      <UL>
        <li>One secret per key, named after what it unlocks — never bundle several keys into one value.</li>
        <li>If a key ever appears in a chat, screenshot, or public place, treat it as exposed: rotate it at the provider, then update the secret here.</li>
        <li>Deleting a secret takes effect immediately; code that reads it will fail until you add a replacement.</li>
      </UL>

      <H2 id="vs-byok">Project secrets vs your provider keys</H2>
      <P>
        These are different things. Project secrets belong to the site being built — its Stripe
        key, its email provider key. Your own AI provider keys (the optional bring-your-own-key
        setting under Settings, then AI Providers) belong to your Black Whole account and decide
        whose AI capacity your builds run on. Building never requires either: every account
        builds on Black Whole's own capacity with monthly credits.
      </P>
      <Note title="Never paste keys into the prompt">
        Anything typed into the chat becomes part of the conversation. Secrets have a dedicated
        store precisely so keys stay out of prompts, code, and history.
      </Note>
    </article>
  );
}
