import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Shield, Eye, Database, Share2, Cookie, Mail, Globe } from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Black Whole" },
      { name: "description", content: "Learn how Black Whole collects, uses, and protects your personal information when you use our AI website builder." },
      { property: "og:title", content: "Privacy Policy — Black Whole" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/privacy" }],
  }),
  component: PrivacyPage,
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

function PrivacyPage() {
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
            <Shield className="h-7 w-7" style={{ color: "#F2532A" }} />
          </div>
          <h1 className="text-3xl font-bold text-[#1C1917]" style={{ letterSpacing: "-0.03em" }}>Privacy Policy</h1>
          <p className="mt-2 text-sm text-[#78716C]">Last updated: {LAST_UPDATED}</p>
          <p className="mx-auto mt-4 max-w-xl text-sm text-[#44403C] leading-relaxed">
            Black Whole ("we", "our", "us") is committed to protecting your privacy. This policy explains what information we collect,
            why we collect it, and how you can control it.
          </p>
        </div>

        {/* Sections */}
        <Section icon={Database} title="1. Information We Collect">
          <p><strong className="text-[#1C1917]">Account information.</strong> When you create an account we collect your email address, display name, and (optionally) a profile picture. If you sign in with Google, we receive your Google profile name and email.</p>
          <p><strong className="text-[#1C1917]">Usage data.</strong> We log which features you use, pages you visit, and actions you take inside Black Whole (e.g. prompts submitted, projects created). This data is used exclusively to improve the product.</p>
          <p><strong className="text-[#1C1917]">Payment information.</strong> Billing is handled by Stripe. We never store your full card number — Stripe stores a tokenised reference only.</p>
          <p><strong className="text-[#1C1917]">Project content.</strong> The prompts you submit and the websites Black Whole generates on your behalf are stored in our database so you can access them later. You own this content.</p>
        </Section>

        <Section icon={Eye} title="2. How We Use Your Information">
          <ul className="list-disc pl-5 space-y-1.5">
            <li>To provide, operate, and improve the Black Whole service.</li>
            <li>To authenticate your identity and maintain session security.</li>
            <li>To process payments and manage your subscription.</li>
            <li>To send transactional emails (account confirmation, password reset, billing receipts). We do <em>not</em> send marketing emails unless you opt in explicitly.</li>
            <li>To detect and prevent fraud, abuse, and security incidents.</li>
            <li>To comply with legal obligations.</li>
          </ul>
        </Section>

        <Section icon={Share2} title="3. Information We Share">
          <p>We do <strong className="text-[#1C1917]">not</strong> sell your personal data. We share limited data only with the following sub-processors:</p>
          <div className="overflow-hidden rounded-xl border border-[#F0EDE8]">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#F0EDE8] bg-[#FAFAF8]">
                  <th className="px-4 py-2.5 text-left font-semibold text-[#1C1917]">Provider</th>
                  <th className="px-4 py-2.5 text-left font-semibold text-[#1C1917]">Purpose</th>
                  <th className="px-4 py-2.5 text-left font-semibold text-[#1C1917]">Data shared</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Supabase", "Database & authentication", "Email, hashed password, profile"],
                  ["Stripe", "Payments & subscriptions", "Email, billing address"],
                  ["Google AdSense", "Advertising (consent-gated)", "Anonymised usage, IP address"],
                  ["PostHog", "Product analytics (consent-gated)", "Anonymised events"],
                  ["Vercel / Cloudflare", "Hosting & CDN", "IP address, request logs"],
                  ["OpenAI / Google Gemini", "AI generation", "Prompt text only"],
                ].map(([p, u, d]) => (
                  <tr key={p} className="border-b border-[#F0EDE8] last:border-0">
                    <td className="px-4 py-2.5 font-medium text-[#1C1917]">{p}</td>
                    <td className="px-4 py-2.5 text-[#78716C]">{u}</td>
                    <td className="px-4 py-2.5 text-[#78716C]">{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section icon={Cookie} title="4. Cookies &amp; Advertising">
          <p>We use the following cookie categories:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li><strong className="text-[#1C1917]">Essential cookies</strong> — session tokens, CSRF protection, and authentication state. These are required for the service to work and cannot be disabled.</li>
            <li><strong className="text-[#1C1917]">Analytics cookies</strong> — PostHog collects anonymised behavioural data to help us improve Black Whole. Only activated with your consent.</li>
            <li><strong className="text-[#1C1917]">Advertising cookies</strong> — Google AdSense serves personalised ads to help fund free access to Black Whole. Only activated with your consent. Google's use of advertising cookies is governed by the <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="text-[#F2532A] hover:underline">Google Privacy Policy</a>.</li>
          </ul>
          <p>You can change your cookie preferences at any time by clicking "Cookie settings" in the site footer.</p>
        </Section>

        <Section icon={Globe} title="5. Data Retention &amp; International Transfers">
          <p>We retain your account data for as long as your account is active. You can request deletion at any time (see Section 7). Project content is retained for 90 days after account deletion, then permanently erased.</p>
          <p>Our servers are located in the United States (Vercel/Supabase US region). If you access Black Whole from the EU/EEA, your data is transferred under Standard Contractual Clauses (SCCs).</p>
        </Section>

        <Section icon={Shield} title="6. Security">
          <p>We implement industry-standard safeguards including TLS encryption in transit, AES-256 encryption at rest (Supabase), hashed password storage, and row-level security policies so users can only access their own data. We conduct periodic security reviews.</p>
          <p>No method of transmission over the Internet is 100% secure. If you discover a security vulnerability please report it to <a href="mailto:support@blackwhole.online" className="text-[#F2532A] hover:underline">support@blackwhole.online</a>.</p>
        </Section>

        <Section icon={Eye} title="7. Your Rights">
          <p>Depending on your jurisdiction you may have the right to:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li><strong className="text-[#1C1917]">Access</strong> — request a copy of the personal data we hold about you.</li>
            <li><strong className="text-[#1C1917]">Rectification</strong> — ask us to correct inaccurate data.</li>
            <li><strong className="text-[#1C1917]">Erasure</strong> — request deletion of your account and associated data.</li>
            <li><strong className="text-[#1C1917]">Portability</strong> — receive your data in a machine-readable format.</li>
            <li><strong className="text-[#1C1917]">Opt-out of advertising</strong> — withdraw ad consent via the cookie banner at any time.</li>
          </ul>
          <p>To exercise any of these rights, email <a href="mailto:support@blackwhole.online" className="text-[#F2532A] hover:underline">support@blackwhole.online</a>. We will respond within 30 days.</p>
        </Section>

        <Section icon={Mail} title="8. Contact">
          <p>If you have questions about this policy, please contact us:</p>
          <div className="rounded-xl border border-[#F0EDE8] bg-[#FAFAF8] p-4 text-sm">
            <p><strong className="text-[#1C1917]">Black Whole</strong></p>
            <p>Email: <a href="mailto:support@blackwhole.online" className="text-[#F2532A] hover:underline">support@blackwhole.online</a></p>
          </div>
        </Section>

        <div className="mt-12 rounded-xl border border-[#F0EDE8] bg-[#FAFAF8] p-5 text-sm text-[#78716C]">
          <p>We may update this policy from time to time. When we do, we will revise the "Last updated" date at the top and, for material changes, notify you by email or an in-app notice.</p>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#F0EDE8] bg-[#FAFAF8] py-6 text-center text-xs text-[#A8A29E]">
        <p>© {new Date().getFullYear()} Black Whole · <Link to="/terms" className="hover:text-[#F2532A]">Terms</Link> · <Link to="/privacy" className="hover:text-[#F2532A]">Privacy</Link> · <Link to="/adsense-policy" className="hover:text-[#F2532A]">Ads Policy</Link></p>
      </footer>
    </div>
  );
}
