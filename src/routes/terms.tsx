import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, FileText, AlertTriangle, CreditCard, Shield, Zap, Globe, Mail } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Black Whole" },
      { name: "description", content: "Read the terms and conditions governing your use of Black Whole, the AI website builder." },
      { property: "og:title", content: "Terms of Service — Black Whole" },
      { property: "og:image", content: "https://blackwhole.online/og-image.jpg" },
      { name: "twitter:image", content: "https://blackwhole.online/og-image.jpg" },
      { property: "og:url", content: "https://blackwhole.online/terms" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/terms" }],
  }),
  component: TermsPage,
});

const LAST_UPDATED = "28 July 2026";

function Section({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <section className="mb-10">
      <div className="mb-3 flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "#FFF7F4", border: "1px solid #FCE8E1" }}>
          <Icon className="h-4 w-4" style={{ color: "#F2532A" }} />
        </div>
        <h2 className="text-lg font-semibold text-[#1C1917]">{title}</h2>
      </div>
      <div className="space-y-3 text-sm leading-relaxed text-[#44403C]">{children}</div>
    </section>
  );
}

function TermsPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-[#F0EDE8] bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-4 px-6 py-4">
          <Link to="/" className="flex items-center gap-2 text-sm text-[#78716C] transition-colors hover:text-[#1C1917]">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
          <div className="flex-1" />
          <WarpWordmark size={26} />
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-3xl px-6 py-14">
        {/* Hero */}
        <div className="mb-12 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: "#FFF7F4", border: "1px solid #FCE8E1" }}>
            <FileText className="h-7 w-7" style={{ color: "#F2532A" }} />
          </div>
          <h1 className="text-3xl font-bold text-[#1C1917]" style={{ letterSpacing: "-0.03em" }}>Terms of Service</h1>
          <p className="mt-2 text-sm text-[#78716C]">Last updated: {LAST_UPDATED}</p>
          <p className="mx-auto mt-4 max-w-xl text-sm text-[#44403C] leading-relaxed">
            Please read these Terms of Service carefully before using Black Whole. By accessing or using the service you agree to be bound by these terms.
          </p>
        </div>

        <Section icon={FileText} title="1. Acceptance of Terms">
          <p>These Terms of Service ("Terms") constitute a legally binding agreement between you and Black Whole ("Black Whole", "we", "us") governing your use of the Black Whole website builder platform, including all features, APIs, and generated content (the "Service").</p>
          <p>If you are using the Service on behalf of an organisation, you represent and warrant that you have authority to bind that organisation to these Terms.</p>
        </Section>

        <Section icon={Zap} title="2. Service Description">
          <p>Black Whole is an AI-powered website builder. You provide natural-language prompts; Black Whole generates, hosts, and optionally publishes websites on your behalf. The Service includes:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>AI-driven website generation using large language models</li>
            <li>Hosting of generated websites on Black Whole's infrastructure</li>
            <li>A visual workspace for editing and managing your projects</li>
            <li>Publishing to a public URL under a Black Whole subdomain</li>
            <li>An agent mode for advanced agentic website building tasks</li>
          </ul>
        </Section>

        <Section icon={Shield} title="3. Accounts &amp; Eligibility">
          <p>You must be at least 13 years old (or the minimum age of digital consent in your country) to use Black Whole. Accounts are personal — you may not share, sell, or transfer your account.</p>
          <p>You are responsible for maintaining the confidentiality of your login credentials and for all activity that occurs under your account. Notify us immediately at <a href="mailto:support@blackwhole.online" className="text-[#F2532A] hover:underline">support@blackwhole.online</a> if you suspect unauthorised access.</p>
        </Section>

        <Section icon={CreditCard} title="4. Credits, Billing &amp; Refunds">
          <p><strong className="text-[#1C1917]">Free plan.</strong> Free accounts receive a monthly credit allowance. Credits reset at the start of each billing cycle and do not roll over. Unused credits expire.</p>
          <p><strong className="text-[#1C1917]">Pro plan.</strong> Pro subscriptions are billed monthly or annually in advance. Subscription fees are non-refundable except where required by applicable law or at our sole discretion within 7 days of purchase.</p>
          <p><strong className="text-[#1C1917]">Credit purchases.</strong> Additional credit packs are non-refundable once credits have been consumed.</p>
          <p><strong className="text-[#1C1917]">Price changes.</strong> We may change prices at any time. We will give you at least 30 days' notice before price changes take effect for existing subscribers.</p>
        </Section>

        <Section icon={Globe} title="5. Acceptable Use">
          <p>You agree <strong className="text-[#1C1917]">not</strong> to use the Service to create, distribute, or publish content that:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Violates any applicable law or regulation</li>
            <li>Infringes the intellectual property rights of any third party</li>
            <li>Is fraudulent, deceptive, or misleading</li>
            <li>Contains malware, phishing, or other malicious code</li>
            <li>Promotes violence, hate speech, or discrimination</li>
            <li>Contains child sexual abuse material (CSAM) — will result in immediate account termination and reporting to authorities</li>
            <li>Constitutes unsolicited commercial messaging (spam)</li>
          </ul>
          <p>We reserve the right to remove any content and/or terminate accounts that violate these rules at our sole discretion.</p>
        </Section>

        <Section icon={FileText} title="6. Intellectual Property">
          <p><strong className="text-[#1C1917]">Your content.</strong> You retain ownership of all prompts, content, and data you provide to Black Whole. By submitting content you grant us a limited, non-exclusive licence to process and store it solely to provide the Service.</p>
          <p><strong className="text-[#1C1917]">Generated websites.</strong> Subject to these Terms, you own the websites Black Whole generates for you. You may export, modify, and publish them freely.</p>
          <p><strong className="text-[#1C1917]">Black Whole brand.</strong> The Black Whole name, logo, and trademarks are our property. You may not use them without prior written permission.</p>
          <p><strong className="text-[#1C1917]">AI model outputs.</strong> AI-generated content may not be copyrightable in all jurisdictions. We make no warranties regarding intellectual property ownership of AI-generated output.</p>
        </Section>

        <Section icon={AlertTriangle} title="7. Disclaimers &amp; Limitation of Liability">
          <p>THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, EITHER EXPRESS OR IMPLIED. WE DISCLAIM ALL WARRANTIES INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT.</p>
          <p>TO THE MAXIMUM EXTENT PERMITTED BY LAW, WARP'S TOTAL LIABILITY FOR ANY CLAIM ARISING OUT OF OR RELATING TO THESE TERMS SHALL NOT EXCEED THE GREATER OF (A) THE AMOUNT YOU PAID US IN THE 12 MONTHS PRECEDING THE CLAIM OR (B) USD $100.</p>
          <p>WE ARE NOT LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, INCLUDING LOSS OF PROFITS, DATA, OR BUSINESS OPPORTUNITIES.</p>
        </Section>

        <Section icon={Shield} title="8. Termination">
          <p>You may delete your account at any time in Settings. We may suspend or terminate your account for violation of these Terms, non-payment, or at our discretion with 30 days' notice (except in cases of serious breach, fraud, or legal obligation).</p>
          <p>Upon termination: (a) your right to use the Service ceases immediately; (b) we will retain your data for 90 days after which it is permanently deleted; (c) active subscriptions are cancelled at the end of the current billing period.</p>
        </Section>

        <Section icon={Globe} title="9. Governing Law">
          <p>These Terms are governed by the laws of the State of Delaware, United States, without regard to conflict-of-law principles. Any dispute shall be resolved by binding arbitration under the AAA Consumer Arbitration Rules, except that either party may seek injunctive relief in a court of competent jurisdiction.</p>
        </Section>

        <Section icon={Mail} title="10. Contact">
          <p>Questions about these Terms?</p>
          <div className="rounded-xl border border-[#F0EDE8] bg-[#FAFAF8] p-4 text-sm">
            <p><strong className="text-[#1C1917]">Black Whole — Legal</strong></p>
            <p>Email: <a href="mailto:support@blackwhole.online" className="text-[#F2532A] hover:underline">support@blackwhole.online</a></p>
          </div>
        </Section>

        <div className="mt-12 rounded-xl border border-[#F0EDE8] bg-[#FAFAF8] p-5 text-sm text-[#78716C]">
          <p>We may update these Terms from time to time. Continued use of the Service after changes constitutes acceptance. We will provide 30 days' notice of material changes.</p>
        </div>
      </main>

      <footer className="border-t border-[#F0EDE8] bg-[#FAFAF8] py-6 text-center text-xs text-[#A8A29E]">
        <p>© {new Date().getFullYear()} Black Whole · <Link to="/terms" className="hover:text-[#F2532A]">Terms</Link> · <Link to="/privacy" className="hover:text-[#F2532A]">Privacy</Link> · <Link to="/adsense-policy" className="hover:text-[#F2532A]">Ads Policy</Link></p>
      </footer>
    </div>
  );
}
