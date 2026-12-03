import { Link } from "@tanstack/react-router";
import { WarpLogo } from "@/components/WarpLogo";

export const P = {
  bg: "#FFFFFF",
  card: "#FFFFFF",
  text: "#1C1917",
  muted: "#6B6357",
  border: "rgba(28,25,23,0.10)",
  orange: "#F2532A",
} as const;

const NAV = [
  { to: "/", label: "Home" },
  { to: "/features", label: "Features" },
  { to: "/examples", label: "Examples" },
  { to: "/how-it-works", label: "How it works" },
  { to: "/use-cases", label: "Use cases" },
  { to: "/about", label: "About" },
  { to: "/docs", label: "Docs" },
  { to: "/guides", label: "Guides" },
  { to: "/blog", label: "Blog" },
  { to: "/faq", label: "FAQ" },
  { to: "/pricing", label: "Pricing" },
  { to: "/contact", label: "Contact" },
] as const;

const FOOTER: { label: string; to: string }[] = [
  { label: "Home", to: "/" },
  { label: "Features", to: "/features" },
  { label: "How it works", to: "/how-it-works" },
  { label: "Use cases", to: "/use-cases" },
  { label: "About", to: "/about" },
  { label: "Documentation", to: "/docs" },
  { label: "Getting started", to: "/docs/getting-started" },
  { label: "Guides", to: "/guides" },
  { label: "Build a website with AI", to: "/guides/how-to-build-a-website-with-ai" },
  { label: "Examples", to: "/examples" },
  { label: "Blog", to: "/blog" },
  { label: "FAQ", to: "/faq" },
  { label: "Help", to: "/help" },
  { label: "Changelog", to: "/changelog" },
  { label: "Pricing", to: "/pricing" },
  { label: "Models Gateway", to: "/models" },
  { label: "Contact", to: "/contact" },
  { label: "Privacy Policy", to: "/privacy" },
  { label: "Cookie Policy", to: "/cookies" },
  { label: "Terms of Service", to: "/terms" },
  { label: "Billing and refunds", to: "/refunds" },
  { label: "Editorial policy", to: "/editorial" },
  { label: "Advertising policy", to: "/adsense-policy" },
  { label: "Report an issue", to: "/issue" },
];

/** Shared chrome for the public, content-heavy marketing and policy pages. */
export function PageShell({
  eyebrow,
  title,
  intro,
  updated,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  updated?: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ background: P.bg, color: P.text, minHeight: "100vh" }}>
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 40,
          background: "rgba(255,255,255,0.85)",
          backdropFilter: "blur(18px) saturate(160%)",
          borderBottom: `1px solid ${P.border}`,
        }}
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2" style={{ textDecoration: "none", color: P.text }}>
            <WarpLogo size={26} animated={false} />
            <span className="text-[15px] font-extrabold tracking-tight">Black Whole</span>
          </Link>
          <nav aria-label="Main navigation" className="ml-auto hidden items-center xl:flex">
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className="rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors hover:bg-black/5"
                style={{ color: P.muted, textDecoration: "none" }}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <details className="relative ml-auto xl:hidden">
            <summary className="cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold">Menu</summary>
            <nav aria-label="Mobile navigation" className="absolute right-0 z-50 mt-2 grid max-h-[70vh] w-48 overflow-y-auto rounded-xl border border-stone-200 bg-white p-2 shadow-lg">
              {NAV.map((item) => (
                <Link key={item.to} to={item.to} className="rounded-md px-3 py-2 text-sm hover:bg-stone-100"
                  onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}>
                  {item.label}
                </Link>
              ))}
            </nav>
          </details>
          <Link
            to="/auth"
            search={{ redirect: undefined }}
            className="shrink-0 rounded-lg px-3.5 py-1.5 text-[13.5px] font-semibold text-white"
            style={{ background: P.orange, textDecoration: "none" }}
          >
            Get started
          </Link>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-3xl px-6 pb-20 pt-14">
        <p
          className="text-[11px] font-bold uppercase tracking-[0.18em]"
          style={{ color: P.orange }}
        >
          {eyebrow}
        </p>
        <h1 className="mt-3 text-[clamp(2rem,5vw,3rem)] font-extrabold leading-[1.08] tracking-[-0.04em]">
          {title}
        </h1>
        <p className="mt-4 text-[17px] leading-[1.75]" style={{ color: P.muted }}>
          {intro}
        </p>
        {updated && (
          <p className="mt-3 text-[13px]" style={{ color: "rgba(28,25,23,0.40)" }}>
            Last updated {updated}
          </p>
        )}
        <div className="mt-10 space-y-10">{children}</div>
      </main>

      <footer style={{ borderTop: `1px solid ${P.border}`, background: P.card }}>
        <div className="mx-auto max-w-5xl px-6 py-10">
          <div className="flex flex-wrap gap-x-7 gap-y-3">
            {FOOTER.map((f) => (
              <Link
                key={f.to}
                to={f.to}
                className="text-[13.5px] transition-colors hover:underline"
                style={{ color: P.muted, textDecoration: "none" }}
              >
                {f.label}
              </Link>
            ))}
          </div>
          <p className="mt-6 text-[13px]" style={{ color: "rgba(28,25,23,0.40)" }}>
            © {new Date().getFullYear()} Black Whole — an AI website builder. Black Whole is an independent product and
            is not affiliated with, or endorsed by, any of the model providers it integrates with.
          </p>
        </div>
      </footer>
    </div>
  );
}

/** A titled prose block used by the long-form content pages. */
export function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">{title}</h2>
      <div
        className="mt-3 space-y-4 text-[15.5px] leading-[1.78]"
        style={{ color: P.muted }}
      >
        {children}
      </div>
    </section>
  );
}
