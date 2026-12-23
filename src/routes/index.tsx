import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef } from "react";
import { BuiltWithStrip, Hero } from "@/components/home/Hero";
import { LiveStudio } from "@/components/home/LiveStudio";
import { CafeBuilder } from "@/components/home/CafeBuilder";
import { useAuth } from "@/hooks/use-auth";
import { FirstVisitFilm } from "@/components/brand/Multiverse";
import { isAppHost } from "@/lib/app-host";
import { diagCarryValue } from "@/lib/diag-flag";

const SITE_URL = "https://blackwhole.online";

export const Route = createFileRoute("/")({
  component: HomePage,
  head: () => ({
    links: [
      { rel: "canonical", href: `${SITE_URL}/` },
      // The hero sky is the largest element above the fold. It used to live on
      // a third-party CDN with no preload, which is why LCP sat at 8.7s.
      { rel: "preload", as: "image", href: "/home/sky.webp", fetchPriority: "high" },
    ],
    meta: [
      { title: "Black Whole AI — Superagent with a Real Computer" },
      {
        name: "description",
        content:
          "Describe a website, game or app in plain words and Black Whole's agent plans, builds, verifies and publishes it for you. Free to start, no coding needed, and the files are yours.",
      },
      { property: "og:url", content: `${SITE_URL}/` },
      { name: "robots", content: "index, follow" },
    ],
    scripts: [
      {
        // FAQPage structured data: the homepage FAQ is real visible content,
        // and must match the visible answers.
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
  {
    n: "01",
    t: "Describe it",
    d: "Tell the agent what you want in plain words. It asks only what it truly needs.",
  },
  {
    n: "02",
    t: "Watch it build",
    d: "Review the changed files and check the preview on a phone and a desktop.",
  },
  {
    n: "03",
    t: "Publish",
    d: "Choose when to publish. Then open the public address and test your main links again.",
  },
];

const MARQUEE = [
  "Websites",
  "Web apps",
  "3D games",
  "Superagent",
  "GitHub sync",
  "Custom domains",
  "Live preview",
  "Version history",
];

const CSS = `
.bwx{--ink:#141414;--soft:#6b6b6b;--line:#ececec;--olive-d:#5c7745;--claude:#d97757;background:#fdfdfd;color:var(--ink);font-family:Inter,system-ui,sans-serif;letter-spacing:-.01em;-webkit-font-smoothing:antialiased}
.bwx .serif{font-family:Newsreader,'Times New Roman',serif;font-variation-settings:'opsz' 72;font-weight:450;letter-spacing:-.04em}
.bwx .wrap{max-width:1120px;margin:0 auto;padding:0 24px}
.bwx p a,.bwx li a,.bwx .copy a:not([class]){text-decoration:underline;text-underline-offset:2px}
.bwx .rv{opacity:1}
@media(prefers-reduced-motion:no-preference){.bwx .rv.in{animation:bwreveal .65s ease-out backwards}}
@keyframes bwreveal{from{opacity:.65;transform:translateY(10px)}to{opacity:1;transform:none}}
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

// The server always renders the marketing page for crawlers and signed-out
// visitors. The existing pre-paint hint hides it only for suspected returning
// sessions. Once real auth confirms a user, keep the splash up until navigation
// commits the destination. A timeout offers recovery without revealing Home.
const RETURNING_SPLASH_CSS = `
#bw-returning-splash{display:none;flex-direction:column;gap:24px;position:fixed;inset:0;z-index:110;min-height:100dvh}
html[data-bw-returning="1"] #bw-returning-splash,#bw-returning-splash[data-session-confirmed="1"]{display:flex}
html[data-bw-returning="1"] #bw-returning-splash+#main-content,#bw-returning-splash[data-session-confirmed="1"]+#main-content{display:none}
#bw-returning-splash .bw-returning-mark{display:block;width:84px;height:84px;border-radius:18px;filter:drop-shadow(0 0 14px rgba(122,151,201,.32))}
@media(prefers-reduced-motion:no-preference){
  #bw-returning-splash .bw-returning-mark{animation:bw-workspace-breathe 2.8s ease-in-out infinite}
}
@keyframes bw-workspace-breathe{
  0%,100%{transform:scale(.96);filter:drop-shadow(0 0 10px rgba(122,151,201,.28))}
  50%{transform:scale(1.055);filter:drop-shadow(0 0 25px rgba(145,174,225,.56))}
}
`;

function HomePage() {
  const navigate = useNavigate();
  const { user, loading, restoreFailed } = useAuth();
  const root = useRef<HTMLDivElement>(null);

  // The app host never shows the marketing page. Carry the query string
  // (in particular ?diag=1) across the redirect: dropping it here loses
  // the diagnostics flag before the dashboard or workspace ever sees it
  // (2026-12-06 Max live test: the workspace URL came back
  // `?fresh=true&diag=false` and no raw error detail was recorded).
  useEffect(() => {
    if (isAppHost()) window.location.replace("/dashboard" + window.location.search);
  }, []);

  // Signed-in visitors go straight to their dashboard. Carry the diag
  // flag with it — the dashboard's startBuild already forwards it to the
  // workspace, but there is nothing to forward once this navigate drops it.
  // diagCarryValue reads the URL first and the session-remembered flag
  // second, so the carry survives even when the query string itself was
  // already lost before this effect ran.
  useEffect(() => {
    if (user && !isAppHost())
      navigate({
        to: "/dashboard",
        replace: true,
        search: { diag: diagCarryValue(window.location.search) },
      });
  }, [user, navigate]);

  // Re-establish the paint guard on client-side visits too. Never remove
  // it in an effect cleanup (StrictMode and pending routes can remount us).
  useLayoutEffect(() => {
    const html = document.documentElement;
    if (user || isAppHost()) html.dataset.bwReturning = "1";
    else if (!loading && !restoreFailed) delete html.dataset.bwReturning;
    else {
      try {
        if (Object.keys(localStorage).some((key) => /^sb-.*-auth-token$/.test(key))) {
          html.dataset.bwReturning = "1";
        }
      } catch { /* restricted storage */ }
    }
  }, [loading, user, restoreFailed]);

  // Sections fade up as they scroll into view.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const els = root.current?.querySelectorAll(".rv") ?? [];
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach(
          (e) => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target)),
        ),
      { threshold: 0.15 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <>
      <style>{RETURNING_SPLASH_CSS}</style>
      <div
        id="bw-returning-splash"
        data-session-confirmed={user ? "1" : undefined}
        role="status"
        className="items-center justify-center bg-background text-foreground"
      >
        <img
          className="bw-returning-mark"
          src="/brand-icon.svg"
          width={84}
          height={84}
          alt=""
          aria-hidden="true"
          draggable={false}
        />
        <span className="sr-only">Restoring your workspace…</span>
        {restoreFailed && !user && (
          <div className="text-center">
            <p>Still connecting to your workspace.</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-xl border px-5 py-2">Try again</button>
          </div>
        )}
      </div>
      <main id="main-content" hidden={!!user}>
        {/* The hero is a real, full-bleed, interactive section now. It used to
          be a fixed 1440px design scaled down with `zoom` and injected as raw
          HTML, so on a phone it shrank into a picture and its icon pill was
          dead. The real studio below it is untouched. */}
        <Hero />
        <BuiltWithStrip />
        <CafeBuilder />
        <LiveStudio />
        <div ref={root} className="bwx">
          <style>{CSS}</style>
          <div className="mq" aria-hidden="true">
            <div>
              {[...MARQUEE, ...MARQUEE].map((w, i) => (
                <span key={i} className="serif">
                  {w}
                </span>
              ))}
            </div>
          </div>

          <section className="wrap" style={{ padding: "120px 24px" }}>
            <p className="eyebrow rv">How Black Whole works</p>
            <h2 className="serif rv" style={{ marginTop: 16 }}>
              From one sentence
              <br />
              to a live website.
            </h2>
            <div className="steps">
              {STEPS.map((s, i) => (
                <div key={s.n} className="step rv" style={{ animationDelay: `${i * 120}ms` }}>
                  <b>{s.n}</b>
                  <h3 className="serif">{s.t}</h3>
                  <p>{s.d}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="wrap" style={{ paddingBottom: 120 }}>
            <p className="eyebrow rv">Questions</p>
            <h2 className="serif rv" style={{ margin: "16px 0 32px" }}>
              Asked often.
            </h2>
            <div className="rv">
              {FAQS.map((f) => (
                <details key={f.q}>
                  <summary className="serif">
                    {f.q}
                    <i aria-hidden="true">+</i>
                  </summary>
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
            <Link to="/auth" className="btn">
              Start building
            </Link>
          </section>

          <footer>
            <span>© {new Date().getFullYear()} Black Whole · support@blackwhole.online</span>
            <nav aria-label="Resources" style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
              <Link to="/pricing">Pricing</Link>
              <Link to="/features">Features</Link>
              <Link to="/how-it-works">How it works</Link>
              <Link to="/use-cases">Use cases</Link>
              <Link to="/faq">FAQ</Link>
              <Link to="/examples">Worked examples</Link>
              <Link to="/guides">Guides</Link>
              <Link to="/docs">Docs</Link>
              <Link to="/blog">Blog</Link>
              <Link to="/about">About</Link>
              <Link to="/contact">Contact</Link>
              <Link to="/privacy">Privacy</Link>
              <Link to="/terms">Terms</Link>
            </nav>
          </footer>
        </div>
      </main>
      {!loading && !restoreFailed && !user && !isAppHost() && <FirstVisitFilm />}
    </>
  );
}
