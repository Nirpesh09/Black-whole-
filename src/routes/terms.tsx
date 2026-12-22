// Terms of Service — Black Whole (AI website builder)
import { createFileRoute } from "@tanstack/react-router";
import { PolicyLayout, Section } from "@/components/global/PolicyLayout";

export const Route = createFileRoute("/terms")({
  component: TermsPage,
  head: () => ({
    meta: [
      { title: "Terms of Service — Black Whole" },
      {
        name: "description",
        content:
          "The terms for using Black Whole: your account, acceptable use, ownership of AI-generated sites, Free, Pro and Premium plans, card subscriptions, one-month UPI purchases, and refunds.",
      },
      { property: "og:title", content: "Terms of Service — Black Whole" },
      { property: "og:url", content: "https://blackwhole.online/terms" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/terms" }],
  }),
});

function TermsPage() {
  return (
    <PolicyLayout title="Terms of Service">
      <Section title="The service">
        <p>
          Black Whole is an AI-powered website builder. You describe what you want in plain
          language; our agents design, write, and publish the website for you. By creating an
          account or using the service, you agree to these terms.
        </p>
      </Section>

      <Section title="Your account">
        <p>
          You must provide accurate information when signing up and keep your credentials secret.
          You are responsible for everything done under your account. You must be at least 13 years
          old (or the minimum age in your jurisdiction) to use Black Whole.
        </p>
      </Section>

      <Section title="Acceptable use">
        <p>You agree not to use Black Whole to:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Build or publish anything illegal, fraudulent, or infringing.</li>
          <li>Distribute malware, phishing pages, or spam.</li>
          <li>Harass, defame, or harm others.</li>
          <li>Probe, attack, or overload our infrastructure or other users&apos; sites.</li>
          <li>Circumvent usage limits, billing, or security measures.</li>
        </ul>
        <p>
          We may suspend or terminate accounts that violate these rules, with or without notice for
          serious abuse.
        </p>
      </Section>

      <Section title="AI-generated content">
        <p>
          Websites produced by our AI are generated from your prompts and public training data. You
          own the sites you create with Black Whole and may use them commercially, subject to any
          third-party licenses (fonts, images, libraries) included in the output.
        </p>
        <p>
          AI output can be wrong. You are responsible for reviewing what you publish — text, claims,
          images, and code — before sharing it with the world.
        </p>
      </Section>

      <Section title="Plans and billing">
        <p>
          Black Whole offers free and paid plans (Free, Pro and Premium). Every plan includes a
          monthly allotment of build credits; runs are charged in credits as they complete, and
          failed runs are refunded automatically. Card plans through Paddle are recurring monthly
          subscriptions and renew until cancelled. UPI plans through Razorpay are a one-time payment
          for one month and do not automatically renew. Separately purchased credit top-ups are
          one-time payments. The checkout shows the amount, currency, applicable taxes and renewal
          terms before confirmation. New purchases may be unavailable while payment readiness is
          verified. Existing card subscriptions can still be cancelled or managed through Manage
          billing. One-time credit top-ups are non-refundable once spent, except where required by
          law.
        </p>
      </Section>

      <Section title="Uptime and changes">
        <p>
          We work hard to keep Black Whole fast and available, but we do not guarantee uninterrupted
          service. We may update, limit, or discontinue features as the product evolves, and will
          give reasonable notice for material removals.
        </p>
      </Section>

      <Section title="Limitation of liability">
        <p>
          To the maximum extent permitted by law, Black Whole is provided &ldquo;as is&rdquo;
          without warranties of any kind. We are not liable for indirect, incidental, or
          consequential damages arising from your use of the service. Our total liability for any
          claim is limited to the amount you paid us in the 12 months before the claim.
        </p>
      </Section>

      <Section title="Termination">
        <p>
          You can stop using Black Whole and delete your account at any time. We may suspend or
          terminate your access for violations of these terms or for prolonged inactivity on free
          accounts, with reasonable notice where practical.
        </p>
      </Section>

      <Section title="Governing law">
        <p>
          These terms are governed by the laws of India, without regard to conflict-of-law
          principles. Disputes will be resolved in the courts of competent jurisdiction.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          For questions about these terms, email{" "}
          <a
            href="mailto:hello@blackwhole.online"
            className="underline decoration-zinc-700 underline-offset-2"
          >
            hello@blackwhole.online
          </a>
          .
        </p>
      </Section>
    </PolicyLayout>
  );
}
