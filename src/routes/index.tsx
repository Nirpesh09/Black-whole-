import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { BlackWholeLanding } from "@/components/home/BlackWholeLanding";
import { LiveStudio } from "@/components/home/LiveStudio";
import { useAuth } from "@/hooks/use-auth";
import { isAppHost } from "@/lib/app-host";

const SITE_URL = "https://blackwhole.online";

export const Route = createFileRoute("/")({
  component: HomePage,
  head: () => ({
    links: [{ rel: "canonical", href: `${SITE_URL}/` }],
    meta: [{ property: "og:url", content: `${SITE_URL}/` }],
    scripts: [
      {
        // FAQPage structured data: the homepage FAQ is real visible content,
        // so it qualifies for FAQ rich results.
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQS.map((item) => ({
            "@type": "Question",
            name: item.q,
            acceptedAnswer: { "@type": "Answer", text: item.a },
          })),
          // Escape "<" so a value can never close this script tag
          // (defense in depth: JSON.stringify alone does not escape it).
        }).replace(/</g, "\\u003c"),
      },
    ],
  }),
});

const FAQS = [
  {
    q: "What is Black Whole?",
    a: "An AI website builder. Describe what you want in plain words, and the agent plans, writes, verifies and publishes a real website.",
  },
  {
    q: "Is it free to start?",
    a: "Yes, free to start. You keep the files and take the code with you.",
  },
  {
    q: "Do I need to know how to code?",
    a: "No. You describe it in plain words; the agent handles the code, the design and the build.",
  },
  {
    q: "What can I build?",
    a: "Any website you can describe — a landing page, a portfolio, a shop, a full site with real pages and real content.",
  },
  {
    q: "Do I keep my website's code?",
    a: "Yes. The files are yours. Download them, keep them, and take the code wherever you go.",
  },
  {
    q: "Is Black Whole just a vibe coding tool?",
    a: "No. Black Whole is a superagent with a real computer — it does not just write code, it operates a computer to plan, build, verify and publish your project end to end.",
  },
  {
    q: "Can Black Whole make games?",
    a: "Yes. The gamer agent creates real, playable games from your plain-word description — not just websites and apps.",
  },
];

const STEPS = [
  { n: "01", t: "Describe it", d: "Tell the agent what you want in plain words. It asks only what it truly needs." },
  { n: "02", t: "Watch it build", d: "Every file, command and check streams live, so you see real work, not a spinner." },
  { n: "03", t: "Publish", d: "One click puts it on your own address. Every save is a version you can restore." },
];

const MARQUEE = ["Websites", "Web apps", "3D games", "Superagent", "GitHub sync", "Custom domains", "Live preview", "Version history"];

const CSS = `
.bwx{--ink:#141414;--soft:#6b6b6b;--line:#ececec;--olive-d:#627e4a;--claude:#d97757;background:#fdfdfd;color:var(--ink);font-family:Inter,system-ui,sans-serif;letter-spacing:-.01em;-webkit-font-smoothing:antialiased}
.bwx .serif{font-family:Newsreader,'Times New Roman',serif;font-variation-settings:'opsz' 72;font-weight:450;letter-spacing:-.04em}
.bwx .wrap{max-width:1120px;margin:0 auto;padding:0 24px}
.bwx .rv{opacity:0;transform:translateY(18px);filter:blur(8px);transition:opacity .9s cubic-bezier(.2,.7,.2,1),transform .9s cubic-bezier(.2,.7,.2,1),filter .9s}
.bwx .rv.in{opacity:1;transform:none;filter:none}
.bwx .mq{overflow:hidden;border-block:1px solid var(--line);padding:22px 0;mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent)}
.bwx .mq div{display:flex;gap:56px;width:max-content;animation:bwmq 28s linear infinite}
.bwx .mq span{font-size:28px;white-space:nowrap;color:#2a2a2a}
.bwx .mq span::after{content:"✦";margin-left:56px;color:var(--claude);font-size:14px;vertical-align:middle}
@keyframes bwmq{to{transform:translateX(-50%)}}
.bwx h2{font-size:clamp(36px,5vw,56px);line-height:1.02}
.bwx .eyebrow{font-family:'JetBrains Mono',monospace;font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:var(--olive-d)}
.bwx .steps{display:grid;gap:1px;background:var(--line);border-top:1px solid var(--line);margin-top:48px}
@media(min-width:800px){.bwx .steps{grid-template-columns:repeat(3,1fr)}}
.bwx .step{background:#fdfdfd;padding:32px 28px 40px;transition:background .3s}
.bwx .step:hover{background:#f6f6f1}
.bwx .step b{font-family:'JetBrains Mono',monospace;font-weight:400;font-size:11px;color:var(--soft)}
.bwx .step h3{font-size:30px;margin:28px 0 10px}
.bwx .step p{color:#3c3c3c;font-size:14px;line-height:1.5}
.bwx details{border-bottom:1px solid var(--line)}
.bwx summary{list-style:none;cursor:pointer;display:flex;justify-content:space-between;gap:24px;padding:24px 0;font-size:clamp(20px,2.4vw,26px)}
.bwx summary::-webkit-details-marker{display:none}
.bwx summary i{font-style:normal;transition:transform .35s cubic-bezier(.2,.7,.2,1);color:var(--soft)}
.bwx details[open] summary i{transform:rotate(45deg)}
.bwx details p{padding:0 0 26px;max-width:680px;color:#3c3c3c;line-height:1.6;animation:bwin .5s cubic-bezier(.2,.7,.2,1)}
@keyframes bwin{from{opacity:0;transform:translateY(-6px);filter:blur(4px)}}
.bwx .btn{display:inline-grid;place-items:center;height:56px;padding:0 30px;border-radius:9px;background:#1e1e1e;color:#fff;font-size:14px;text-decoration:none;transition:transform .2s}
.bwx .btn:hover{transform:translateY(-2px)}
.bwx .final{border-radius:34px;background:#a7cbe0 linear-gradient(180deg,#a7cbe0,#e7f0fc);padding:96px 24px;text-align:center;margin:0 16px}
.bwx footer{display:flex;flex-wrap:wrap;gap:16px 28px;justify-content:space-between;padding:40px 24px;color:var(--soft);font-size:13px}
.bwx footer a{color:inherit;text-decoration:none}
.bwx footer a:hover{color:var(--ink)}
@media(prefers-reduced-motion:reduce){.bwx .mq div{animation:none}.bwx .rv{opacity:1;transform:none;filter:none;transition:none}}
`;

const HERO_CSS = `
.bwhero{height:min(100svh,1040px);overflow:hidden;position:relative}
/* The hero artwork drew the studio as a static card. The real studio sits
   directly below, full bleed and clickable, so the drawing is hidden rather
   than shipped as a picture of something the visitor can use for real. */
.bwhero .crm,.bwhero .glass,.bwhero .cur,.bwhero .lookup,.bwhero .found{display:none!important}
`;

function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const root = useRef<HTMLDivElement>(null);

  // The app host never shows the marketing page.
  useEffect(() => {
    if (isAppHost()) window.location.replace("/dashboard");
  }, []);

  // Signed-in visitors go straight to their dashboard.
  useEffect(() => {
    if (user) navigate({ to: "/dashboard" });
  }, [user, navigate]);

  // Sections fade up as they scroll into view.
  useEffect(() => {
    const els = root.current?.querySelectorAll(".rv") ?? [];
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))),
      { threshold: 0.15 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <main>
      {/* The hero animation is cut to its opening stage. Below the fold it used
          to replay the studio as a static picture; the real studio now takes
          that place, so the picture would only be a duplicate of something the
          visitor can actually use. */}
      <style>{HERO_CSS}</style>
      <div className="bwhero">
        <BlackWholeLanding />
      </div>
      <LiveStudio />
      <div ref={root} className="bwx">
        <style>{CSS}</style>
        <div className="mq" aria-hidden="true">
          <div>
            {[...MARQUEE, ...MARQUEE].map((w, i) => (
              <span key={i} className="serif">{w}</span>
            ))}
          </div>
        </div>

        <section className="wrap" style={{ padding: "120px 24px" }}>
          <p className="eyebrow rv">How Black Whole works</p>
          <h2 className="serif rv" style={{ marginTop: 16 }}>From one sentence<br />to a live website.</h2>
          <div className="steps">
            {STEPS.map((s, i) => (
              <div key={s.n} className="step rv" style={{ transitionDelay: `${i * 120}ms` }}>
                <b>{s.n}</b>
                <h3 className="serif">{s.t}</h3>
                <p>{s.d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="wrap" style={{ paddingBottom: 120 }}>
          <p className="eyebrow rv">Questions</p>
          <h2 className="serif rv" style={{ margin: "16px 0 32px" }}>Asked often.</h2>
          <div className="rv">
            {FAQS.map((f) => (
              <details key={f.q}>
                <summary className="serif">{f.q}<i aria-hidden="true">+</i></summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="final rv">
          <h2 className="serif">Build together, live.</h2>
          <p style={{ margin: "18px auto 36px", maxWidth: 460, color: "#3c3c3c" }}>
            Start free. Describe what you want and watch Black Whole build it.
          </p>
          <Link to="/auth" className="btn">Start building</Link>
        </section>

        <footer>
          <span>© {new Date().getFullYear()} Black Whole · support@blackwhole.online</span>
          <nav style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
            <Link to="/docs">Docs</Link>
            <Link to="/blog">Blog</Link>
            <Link to="/about">About</Link>
            <Link to="/contact">Contact</Link>
          </nav>
        </footer>
      </div>
    </main>
  );
}
