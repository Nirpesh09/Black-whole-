import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/adsense-policy")({
  head: () => ({
    meta: [
      { title: "Google AdSense & Advertising Policy | Black Whole" },
      {
        name: "description",
        content:
          "How Black Whole uses Google AdSense: cookies, personalised ads, consent, opt-out choices and the ad standards we hold ourselves to.",
      },
      { property: "og:title", content: "Google AdSense & Advertising Policy | Black Whole" },
      {
        property: "og:description",
        content:
          "Black Whole's advertising policy — Google AdSense cookies, consent, personalised ads and how to opt out.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/adsense-policy" }],
  }),
  component: AdsensePolicy,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

function AdsensePolicy() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-16">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary">Legal</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">
        Google AdSense &amp; Advertising Policy
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Updated 3 December 2026. This policy explains how advertising works on Black Whole and the
        rules we and our advertising partners follow.
      </p>

      <div className="mt-10 space-y-10">
        <Section title="1. Advertising on Black Whole">
          <p>
            Black Whole is free to start. When ad serving is enabled, eligible editorial articles
            may show Google AdSense advertising after the visitor allows advertising cookies.
            The public studio and its downloadable example contain no ad placements.
          </p>
          <p>Pro subscribers browse Black Whole without AdSense advertising.</p>
        </Section>

        <Section title="2. Third-party vendors and cookies">
          <p>
            Third-party vendors, including Google, use cookies to serve ads based on a user&apos;s
            prior visits to this or other websites. Google&apos;s use of advertising cookies enables
            it and its partners to serve ads to our users based on their visit to Black Whole and/or
            other sites on the internet.
          </p>
          <p>
            Users may opt out of personalised advertising by visiting{" "}
            <a
              className="text-primary underline"
              href="https://www.google.com/settings/ads"
              target="_blank"
              rel="noreferrer noopener"
            >
              Google Ads Settings
            </a>
            , or opt out of a third-party vendor&apos;s use of cookies for personalised advertising
            at{" "}
            <a
              className="text-primary underline"
              href="https://www.aboutads.info/choices/"
              target="_blank"
              rel="noreferrer noopener"
            >
              aboutads.info/choices
            </a>
            .
          </p>
        </Section>

        <Section title="3. Consent">
          <p>
            Visitors in the EEA, UK and Switzerland are shown a consent banner before non-essential
            advertising and analytics cookies are set, in line with Google&apos;s EU user consent
            policy. You can withdraw or change your choice at any time from the cookie banner.
          </p>
        </Section>

        <Section title="4. Content standards we uphold">
          <p>
            Black Whole is built for legitimate website creation. Content generated, hosted or published
            through Black Whole must comply with the Google Publisher Policies and Google Publisher
            Restrictions. In particular, we do not allow:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Adult, sexually explicit or shocking content</li>
            <li>Dangerous, derogatory or hateful content, or harassment</li>
            <li>Malware, phishing, deceptive claims, or misrepresentation of identity</li>
            <li>Sale of regulated or illegal goods (weapons, drugs, counterfeit items)</li>
            <li>Content that infringes copyright or other intellectual property rights</li>
            <li>Scraped, spun, auto-generated pages with no original value</li>
          </ul>
          <p>
            Accounts that publish such content may be suspended and the offending sites removed.
            Report a violation from any published page or by contacting support.
          </p>
        </Section>

        <Section title="5. No invalid traffic">
          <p>
            Clicking your own ads, asking others to click, or using automated tools, incentives or
            bots to generate impressions or clicks is strictly prohibited and results in immediate
            removal from the ad programme. We do not place ads in a way that encourages accidental
            clicks, and we never place ads on error pages, empty states or behind interactive
            controls.
          </p>
        </Section>

        <Section title="6. Ad placement rules on generated sites">
          <p>
            Ad units are limited in number per page, never overlay content, never auto-refresh and
            are always labelled. Sites you build with Black Whole carry no Black Whole-owned ad code — if you
            add your own AdSense units to a published site, you are the publisher of record and are
            responsible for compliance with Google&apos;s policies.
          </p>
        </Section>

        <Section title="7. Data and children">
          <p>
            Black Whole is not directed to children under 13 and we do not knowingly serve personalised
            advertising to them. Ad-related data handling is described further in our{" "}
            <Link to="/privacy" className="text-primary underline">
              Privacy Policy
            </Link>
            .
          </p>
        </Section>

        <Section title="8. Changes and contact">
          <p>
            We may update this policy as advertising requirements evolve; the date at the top always
            reflects the current version. Questions about advertising on Black Whole can be sent through
            the support link in your account.
          </p>
        </Section>
      </div>

      <div className="mt-12 flex flex-wrap gap-4 text-sm">
        <Link to="/pricing" className="text-primary hover:underline">Pricing</Link>
        <Link to="/features" className="text-primary hover:underline">Features</Link>
        <Link to="/how-it-works" className="text-primary hover:underline">How it works</Link>
        <Link to="/use-cases" className="text-primary hover:underline">Use cases</Link>
        <Link to="/faq" className="text-primary hover:underline">FAQ</Link>
        <Link to="/privacy" className="text-primary hover:underline">
          Privacy Policy
        </Link>
        <Link to="/terms" className="text-primary hover:underline">
          Terms of Service
        </Link>
        <Link to="/" onClick={(e) => { if (typeof window !== 'undefined' && window.history.length > 1) { e.preventDefault(); window.history.back(); } }} className="text-muted-foreground hover:underline">
          Back to Black Whole
        </Link>
      </div>
    </main>
  );
}
