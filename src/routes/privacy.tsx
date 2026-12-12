// Privacy Policy — Black Whole (AI website builder)
import { createFileRoute } from "@tanstack/react-router";
import { PolicyLayout, Section } from "@/components/global/PolicyLayout";

export const Route = createFileRoute("/privacy")({
  component: PrivacyPage,
  head: () => ({
    meta: [
      { title: "Privacy Policy — Black Whole" },
      {
        name: "description",
        content:
          "How Black Whole collects, uses and shares personal data: account, content, usage and payment data, AI processing, cookies, and the rights you have over your information.",
      },
      { property: "og:title", content: "Privacy Policy — Black Whole" },
      { property: "og:url", content: "https://blackwhole.online/privacy" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/privacy" }],
  }),
});

function PrivacyPage() {
  return (
    <PolicyLayout title="Privacy Policy">
      <Section title="Who we are">
        <p>
          Black Whole (&ldquo;we&rdquo;, &ldquo;us&rdquo;) is an AI-powered website builder at
          blackwhole.online that lets you describe a website in plain language and have it
          designed, built, and published for you. This policy explains what personal data we
          collect, why, and what rights you have.
        </p>
      </Section>

      <Section title="Data we collect">
        <p>
          <strong className="text-zinc-200">Account data:</strong> your email address and
          authentication identifiers when you sign up or sign in.
        </p>
        <p>
          <strong className="text-zinc-200">Content you create:</strong> your prompts, project
          files, and generated websites — this is the core of the service and is stored so
          your projects persist.
        </p>
        <p>
          <strong className="text-zinc-200">Usage data:</strong> pages visited, features used,
          and error diagnostics that help us keep the service fast and reliable.
        </p>
        <p>
          <strong className="text-zinc-200">Payment data:</strong> subscription and billing
          status. Card details are processed directly by our payment providers
          (Razorpay, with Stripe as a fallback); we never see or store full card numbers.
        </p>
        <p>
          <strong className="text-zinc-200">Cookies and similar tech:</strong> see our{" "}
          <a href="/cookies" className="underline decoration-zinc-700 underline-offset-2">
            Cookie Policy
          </a>
          .
        </p>
      </Section>

      <Section title="How AI processing works">
        <p>
          When you use the builder, your prompts and project context are sent to the AI
          providers that power generation (our own hosted models, or a third-party provider
          you connect with your own API key). We use reputable providers and do not sell
          your content. If you connect your own provider key (&ldquo;BYOK&rdquo;), your
          requests go directly to that provider under their terms.
        </p>
      </Section>

      <Section title="Who we share data with">
        <p>We share data only with the processors needed to run the service:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Supabase — authentication, database, and storage infrastructure.</li>
          <li>Razorpay (and Stripe as a fallback) — subscription billing.</li>
          <li>
            AI model providers — to generate your websites. Your prompts and project
            context are sent to the providers in our model pool, including Cloudflare,
            Groq, OpenRouter, Mistral, Z.ai, SiliconFlow, Coarena, and others. The
            current provider list is published in our{" "}
            <a href="/docs" className="underline decoration-zinc-700 underline-offset-2">
              documentation
            </a>
            .
          </li>
          <li>PostHog — analytics, only if you consent to analytics cookies.</li>
          <li>Google AdSense — only if you consent to advertising cookies.</li>
          <li>Cloudflare Turnstile — bot protection on our pages.</li>
          <li>
            E2B and Daytona — sandboxes that run the code our agents build and the
            browser sessions they operate for you.
          </li>
        </ul>
        <p>We do not sell your personal data to anyone.</p>
      </Section>

      <Section title="Advertising and Google AdSense">
        <p>
          We use Google AdSense to display advertisements on some of our public pages. Google
          uses cookies — including the DoubleClick advertising cookie — to serve ads based on
          your visits to this and other sites. This means Google and its partners may show you
          personalized advertising based on your browsing activity.
        </p>
        <p>
          Advertising cookies are only set after you accept them in our cookie consent banner,
          in line with Google's EU User Consent Policy. You can withdraw that consent at any
          time via the cookie settings link in our footer, which stops personalized advertising
          on this site going forward.
        </p>
        <p>
          You can also opt out of personalized advertising directly through{" "}
          <a
            href="https://www.google.com/settings/ads"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-zinc-700 underline-offset-2"
          >
            Google's Ads Settings
          </a>
          , and learn how Google uses data from partner sites in{" "}
          <a
            href="https://policies.google.com/technologies/partner-sites"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-zinc-700 underline-offset-2"
          >
            Google's Partner Sites policy
          </a>
          .
        </p>
      </Section>

      <Section title="Security">
        <p>
          We use HTTPS everywhere, encrypt sensitive credentials at rest, scope database
          access per user, and verify bot-protection tokens server-side. No method of
          transmission over the internet is 100% secure, but we work continuously to
          protect your data.
        </p>
      </Section>

      <Section title="Retention">
        <p>
          We keep your account and projects for as long as your account is active. You can
          delete projects at any time. Deleting your account removes your profile,
          projects, published sites, chats, uploaded files, credit balance, and
          visitor-tracking records; we complete the deletion within 30 days of your
          request. We keep only what the law requires us to retain (for example,
          billing records needed for tax or fraud prevention), and only for as long as
          the law requires.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          Depending on where you live, you may have the right to access, correct, export,
          or delete your personal data, and to object to or restrict certain processing.
          To exercise any of these rights, email{" "}
          <a
            href="mailto:hello@blackwhole.online"
            className="underline decoration-zinc-700 underline-offset-2"
          >
            hello@blackwhole.online
          </a>{" "}
          and we will respond within a reasonable timeframe.
        </p>
      </Section>

      <Section title="Children">
        <p>
          Black Whole is not directed at children under 13, and we do not knowingly collect
          data from them.
        </p>
      </Section>

      <Section title="Changes to this policy">
        <p>
          We may update this policy as the service evolves. Material changes will be
          announced in the product or by email, and the &ldquo;Last updated&rdquo; date at
          the top will always reflect the current version.
        </p>
      </Section>
    </PolicyLayout>
  );
}
