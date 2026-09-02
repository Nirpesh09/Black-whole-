import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import {
  ArrowRight, Check, Star, Zap, Sparkles, Globe, Palette,
  Smartphone, Plug, Wand2, Rocket, Code2,
} from "lucide-react";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { AdBanner } from "@/components/ads/AdUnit";

/* ─── Dark premium tokens ─────────────────────────────────────────────────── */
const D = {
  bg:        "#0A0A0A",
  bgAlt:     "#0E0E10",
  panel:     "rgba(255,255,255,0.035)",
  panelHov:  "rgba(255,255,255,0.06)",
  border:    "rgba(255,255,255,0.09)",
  borderHov: "rgba(255,255,255,0.18)",
  text:      "#F5F5F4",
  muted:     "rgba(245,245,244,0.58)",
  faint:     "rgba(245,245,244,0.34)",
  orange:    "#F25B2A",
  orangeHov: "#D94E22",
} as const;

/* ─── Data (static marketing copy) ────────────────────────────────────────── */
const COMPANIES = ["Atlassian","Boeing","ClickUp","Coinbase","Duolingo","Google","Gusto","Microsoft","Shopify","Stripe","Vercel","Linear","Figma","Notion","GitHub","Slack"];
const LOGOS_ROW = [...COMPANIES, ...COMPANIES, ...COMPANIES];

const HOW_IT_WORKS = [
  { step: "01", icon: Wand2,  title: "Describe it",    desc: "Tell Warp what you want in plain English. One sentence or a full brief — it handles both." },
  { step: "02", icon: Code2,  title: "Warp builds it", desc: "In under 30 seconds, a fully working website is generated — every page, styled and ready to preview live." },
  { step: "03", icon: Rocket,  title: "Launch it",     desc: "One click deploys to a custom URL. Share it, sell it, or keep tweaking — it's forever yours." },
];

const FEATURES = [
  { icon: Zap,      title: "Build in 30 seconds", desc: "Describe any website in plain English. Warp generates every page, component, and style automatically." },
  { icon: Sparkles,  title: "Fully editable",      desc: "Every part of your site is yours to tweak. No locked templates or vendor lock-in." },
  { icon: Globe,     title: "Instant publishing",  desc: "One click puts your site live on a custom URL — shareable, SEO-ready, and fast." },
  { icon: Palette,   title: "AI design system",    desc: "Warp picks fonts, palettes, and layouts that match your brand — then lets you override everything." },
  { icon: Smartphone,title: "Mobile-first always", desc: "Every site is responsive by default. Looks great on any screen without extra work." },
  { icon: Plug,      title: "Plugin ecosystem",     desc: "Connect analytics, forms, payments, and more with built-in plugins." },
];

const TESTIMONIALS = [
  { name: "Sarah K.",  role: "Freelance Designer",  quote: "Built my entire agency portfolio in under 3 minutes. Clients can't believe how fast I deliver now." },
  { name: "Marcus T.", role: "SaaS Founder",        quote: "Warp replaced a $5k/month dev retainer for our marketing site. Every iteration ships in seconds." },
  { name: "Priya M.",  role: "Content Creator",     quote: "Zero coding experience. Now I have a beautiful blog I actually own and can update anytime." },
  { name: "James O.",  role: "Product Manager",     quote: "What used to take a sprint now takes an afternoon. Rapid prototype validation is game-changing." },
];

const PRICING_TIERS = [
  { name: "Starter", price: "$0",  period: "forever", desc: "Perfect for trying things out",  features: ["5 free builds","Basic templates","Community support","Warp subdomain"],                          cta: "Start free",  highlight: false },
  { name: "Pro",     price: "$19", period: "/month",  desc: "For makers who ship regularly",   features: ["Unlimited builds","Custom domains","Remove Warp branding","Priority support","AI design system"], cta: "Go Pro",      highlight: true  },
  { name: "Team",    price: "$49", period: "/month",  desc: "For teams building together",    features: ["Everything in Pro","Team workspace","Shared projects","Role-based access","Audit logs"],          cta: "Start Team",  highlight: false },
];

const FAQ_ITEMS = [
  { q: "Do I need to know how to code?",     a: "Not at all. Warp generates complete, production-ready websites from plain English descriptions. You describe what you want, and Warp builds it — every page, component, and style." },
  { q: "How fast can I get a website live?", a: "Most builds are generated in under 30 seconds. Once you're happy with the result, one click publishes your site to a custom URL instantly." },
  { q: "Can I edit the generated code?",     a: "Absolutely. Every page, component, and style is fully editable. There are no locked templates or vendor lock-in. You own everything you build." },
  { q: "What about custom domains?",         a: "Pro and Team plans support custom domains. You can connect your own domain and Warp handles the SSL and deployment automatically." },
  { q: "Is there a free plan?",              a: "Yes! The Starter plan gives you 5 free builds with no credit card required. You can upgrade to Pro or Team anytime." },
];

/* ─── Scroll reveal ───────────────────────────────────────────────────────── */
function Reveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.08 });
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 28 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1], delay }}
    >
      {children}
    </motion.div>
  );
}

/* ─── Animated cosmic background (floating orbs + mesh) ───────────────────── */
function CosmicBackdrop() {
  return (
    <div aria-hidden style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 0 }}>
      <div className="animate-orb-1" style={{ position: "absolute", top: "-10%", left: "-8%", width: 420, height: 420, borderRadius: "50%", background: "radial-gradient(circle, rgba(242,91,42,0.16) 0%, transparent 70%)", filter: "blur(40px)" }} />
      <div className="animate-orb-2" style={{ position: "absolute", top: "30%", right: "-12%", width: 520, height: 520, borderRadius: "50%", background: "radial-gradient(circle, rgba(99,102,241,0.14) 0%, transparent 70%)", filter: "blur(50px)" }} />
      <div className="animate-orb-3" style={{ position: "absolute", bottom: "-15%", left: "20%", width: 480, height: 480, borderRadius: "50%", background: "radial-gradient(circle, rgba(242,91,42,0.10) 0%, transparent 70%)", filter: "blur(45px)" }} />
      <div style={{ position: "absolute", inset: 0, backgroundImage: "linear-gradient(rgba(255,255,255,0.018) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.018) 1px, transparent 1px)", backgroundSize: "48px 48px", maskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)", WebkitMaskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)" }} />
    </div>
  );
}

/* ─── Section eyebrow label ───────────────────────────────────────────────── */
function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 11, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", color: D.orange, marginBottom: 12 }}>
      <span style={{ width: 18, height: 1, background: D.orange, opacity: 0.6 }} />
      {children}
    </span>
  );
}

/* ─── Glass panel wrapper ─────────────────────────────────────────────────── */
function Panel({ children, style, glow }: { children: React.ReactNode; style?: React.CSSProperties; glow?: boolean }) {
  return (
    <div
      style={{
        position: "relative",
        background: D.panel,
        border: `1px solid ${D.border}`,
        borderRadius: 18,
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        transition: "border-color 200ms, background 200ms, box-shadow 200ms, transform 200ms",
        overflow: "hidden",
        ...style,
      }}
      onMouseEnter={(e) => {
        const el = e.currentTarget;
        el.style.borderColor = D.borderHov;
        el.style.background = D.panelHov;
        el.style.transform = "translateY(-3px)";
        if (glow) el.style.boxShadow = "0 12px 40px rgba(242,91,42,0.16)";
      }}
      onMouseLeave={(e) => {
        const el = e.currentTarget;
        el.style.borderColor = D.border;
        el.style.background = D.panel;
        el.style.transform = "translateY(0)";
        el.style.boxShadow = "none";
      }}
    >
      {children}
    </div>
  );
}

/* ─── Main component ──────────────────────────────────────────────────────── */
export function PremiumSections({ onCta }: { onCta: () => void }) {
  const [tIdx, setTIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTIdx((i) => (i + 1) % TESTIMONIALS.length), 4800);
    return () => clearInterval(id);
  }, []);

  const sectionBase: React.CSSProperties = { position: "relative", zIndex: 1 };
  const wrap: React.CSSProperties = { maxWidth: 1160, margin: "0 auto", padding: "0 24px" };

  return (
    <div style={{ position: "relative", background: D.bg, color: D.text, fontFamily: "var(--font-sans)" }}>
      <CosmicBackdrop />

      {/* ══ COMPANY LOGOS ════════════════════════════════════════════════════ */}
      <section style={{ ...sectionBase, padding: "36px 0 8px" }}>
        <p style={{ textAlign: "center", fontSize: 11, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: D.faint, marginBottom: 18 }}>
          Trusted by builders at
        </p>
        <div style={{ overflow: "hidden", maskImage: "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)", WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)" }}>
          <div className="flex w-max animate-marquee-x">
            {LOGOS_ROW.map((name, i) => (
              <div key={i} style={{ padding: "0 32px", fontSize: 15, fontWeight: 700, color: "rgba(245,245,244,0.26)", letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>{name}</div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ AD ═══════════════════════════════════════════════════════════════ */}
      <div style={{ ...sectionBase, maxWidth: 1160, margin: "0 auto", padding: "20px 24px 0" }}>
        <AdBanner slot="1234567890" />
      </div>

      {/* ══ HOW IT WORKS ═════════════════════════════════════════════════════ */}
      <section id="how-it-works" style={{ ...sectionBase, padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={wrap}>
          <Reveal>
            <div style={{ textAlign: "center" }}>
              <Eyebrow>How it works</Eyebrow>
              <h2 style={{ fontSize: "clamp(1.9rem,4vw,2.8rem)", fontWeight: 800, letterSpacing: "-0.04em", color: D.text, marginBottom: 52 }}>
                Idea to live site. Three steps.
              </h2>
            </div>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
            {HOW_IT_WORKS.map((s, i) => {
              const Icon = s.icon;
              return (
                <Reveal key={s.step} delay={i * 0.1}>
                  <Panel glow style={{ padding: "30px 26px", height: "100%" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 22 }}>
                      <div style={{ width: 50, height: 50, borderRadius: 13, background: "linear-gradient(135deg, rgba(242,91,42,0.22), rgba(242,91,42,0.06))", border: "1px solid rgba(242,91,42,0.28)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Icon style={{ width: 22, height: 22, color: D.orange }} />
                      </div>
                      <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.05em", color: "rgba(245,245,244,0.08)" }}>{s.step}</span>
                    </div>
                    <h3 style={{ fontSize: 19, fontWeight: 700, color: D.text, marginBottom: 10, letterSpacing: "-0.025em" }}>{s.title}</h3>
                    <p style={{ fontSize: 14, color: D.muted, lineHeight: 1.68 }}>{s.desc}</p>
                  </Panel>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══ FEATURES ═════════════════════════════════════════════════════════ */}
      <section id="features" style={{ ...sectionBase, padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={wrap}>
          <Reveal>
            <div style={{ textAlign: "center" }}>
              <Eyebrow>Features</Eyebrow>
              <h2 style={{ fontSize: "clamp(1.9rem,4vw,2.8rem)", fontWeight: 800, letterSpacing: "-0.04em", color: D.text, marginBottom: 52 }}>
                Everything to ship. Nothing to learn.
              </h2>
            </div>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 16 }}>
            {FEATURES.map((f, i) => {
              const Icon = f.icon;
              return (
                <Reveal key={f.title} delay={i * 0.06}>
                  <Panel style={{ padding: "24px 22px", height: "100%" }}>
                    <div style={{ width: 42, height: 42, borderRadius: 11, background: "rgba(255,255,255,0.05)", border: `1px solid ${D.border}`, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
                      <Icon style={{ width: 19, height: 19, color: D.orange }} />
                    </div>
                    <h3 style={{ fontSize: 15, fontWeight: 700, color: D.text, marginBottom: 8, letterSpacing: "-0.02em" }}>{f.title}</h3>
                    <p style={{ fontSize: 13.5, color: D.muted, lineHeight: 1.65 }}>{f.desc}</p>
                  </Panel>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══ TESTIMONIALS ══════════════════════════════════════════════════════ */}
      <section style={{ ...sectionBase, padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 760, margin: "0 auto", textAlign: "center" }}>
          <Reveal>
            <Eyebrow>What builders say</Eyebrow>
          </Reveal>
          <Reveal delay={0.05}>
            <Panel style={{ padding: "44px 36px" }}>
              <AnimatePresence mode="wait">
                <motion.div key={tIdx} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.32 }}>
                  <div style={{ display: "flex", justifyContent: "center", gap: 3, marginBottom: 22 }}>
                    {[0,1,2,3,4].map(j => <Star key={j} style={{ width: 16, height: 16, fill: "#F59E0B", color: "#F59E0B" }} />)}
                  </div>
                  <blockquote style={{ fontSize: "clamp(1.1rem,2.2vw,1.45rem)", fontWeight: 600, color: D.text, lineHeight: 1.55, letterSpacing: "-0.02em", marginBottom: 28 }}>
                    "{TESTIMONIALS[tIdx].quote}"
                  </blockquote>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                    <div style={{ width: 40, height: 40, borderRadius: "50%", background: `linear-gradient(135deg, ${D.orange}, #b3360f)`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 700, color: "#fff", marginBottom: 6 }}>
                      {TESTIMONIALS[tIdx].name.charAt(0)}
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 600, color: D.text }}>{TESTIMONIALS[tIdx].name}</span>
                    <span style={{ fontSize: 13, color: D.muted }}>{TESTIMONIALS[tIdx].role}</span>
                  </div>
                </motion.div>
              </AnimatePresence>
            </Panel>
          </Reveal>
          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 28 }}>
            {TESTIMONIALS.map((_, j) => (
              <button key={j} onClick={() => setTIdx(j)} aria-label={`Testimonial ${j + 1}`}
                style={{ width: j === tIdx ? 22 : 6, height: 6, borderRadius: 999, background: j === tIdx ? D.orange : D.border, border: "none", cursor: "pointer", transition: "all 260ms" }} />
            ))}
          </div>
        </div>
      </section>

      {/* ══ PRICING ═══════════════════════════════════════════════════════════ */}
      <section id="pricing" style={{ ...sectionBase, padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 1060, margin: "0 auto" }}>
          <Reveal>
            <div style={{ textAlign: "center" }}>
              <Eyebrow>Pricing</Eyebrow>
              <h2 style={{ fontSize: "clamp(1.9rem,4vw,2.8rem)", fontWeight: 800, letterSpacing: "-0.04em", color: D.text, marginBottom: 10 }}>Simple, honest pricing</h2>
              <p style={{ fontSize: 16, color: D.muted, marginBottom: 52 }}>Start free. Upgrade when you need more. Cancel anytime.</p>
            </div>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: 18, maxWidth: 880, margin: "0 auto" }}>
            {PRICING_TIERS.map((tier, i) => (
              <Reveal key={tier.name} delay={i * 0.08}>
                <Panel glow={tier.highlight} style={{ padding: "30px 26px", height: "100%", display: "flex", flexDirection: "column", borderColor: tier.highlight ? "rgba(242,91,42,0.45)" : D.border, background: tier.highlight ? "rgba(242,91,42,0.05)" : D.panel }}>
                  {tier.highlight && (
                    <div style={{ position: "absolute", top: -12, left: "50%", transform: "translateX(-50%)", background: D.orange, color: "#fff", fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", padding: "4px 14px", borderRadius: 999, whiteSpace: "nowrap" }}>
                      Most popular
                    </div>
                  )}
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: D.text, marginBottom: 4 }}>{tier.name}</h3>
                  <p style={{ fontSize: 13, color: D.muted, marginBottom: 18 }}>{tier.desc}</p>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 4, marginBottom: 22 }}>
                    <span style={{ fontSize: "2.2rem", fontWeight: 800, color: D.text, letterSpacing: "-0.04em" }}>{tier.price}</span>
                    <span style={{ fontSize: 13, color: D.faint }}>{tier.period}</span>
                  </div>
                  <ul style={{ listStyle: "none", padding: 0, margin: "0 0 24px", flex: 1, display: "flex", flexDirection: "column", gap: 9 }}>
                    {tier.features.map((f) => (
                      <li key={f} style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13.5, color: D.muted }}>
                        <Check style={{ width: 14, height: 14, flexShrink: 0, color: D.orange }} />{f}
                      </li>
                    ))}
                  </ul>
                  <button onClick={onCta}
                    style={{ display: "block", width: "100%", textAlign: "center", padding: "11px", borderRadius: 9, fontSize: 14, fontWeight: 700, background: tier.highlight ? D.orange : "transparent", color: tier.highlight ? "#fff" : D.text, border: `1.5px solid ${tier.highlight ? D.orange : D.border}`, cursor: "pointer", transition: "all 140ms" }}
                    onMouseEnter={(e) => { if (!tier.highlight) { e.currentTarget.style.borderColor = D.orange; e.currentTarget.style.color = D.orange; } else { e.currentTarget.style.background = D.orangeHov; } }}
                    onMouseLeave={(e) => { if (!tier.highlight) { e.currentTarget.style.borderColor = D.border; e.currentTarget.style.color = D.text; } else { e.currentTarget.style.background = D.orange; } }}>
                    {tier.cta}
                  </button>
                </Panel>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ══ FAQ ══════════════════════════════════════════════════════════════ */}
      <section id="faq" style={{ ...sectionBase, padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 680, margin: "0 auto" }}>
          <Reveal>
            <div style={{ textAlign: "center" }}>
              <Eyebrow>FAQ</Eyebrow>
              <h2 style={{ fontSize: "clamp(1.9rem,4vw,2.8rem)", fontWeight: 800, letterSpacing: "-0.04em", color: D.text, marginBottom: 44 }}>Questions, answered</h2>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <Panel style={{ padding: "0 28px" }}>
              <Accordion type="single" collapsible className="w-full">
                {FAQ_ITEMS.map((item, i) => (
                  <AccordionItem key={i} value={`item-${i}`} style={{ borderBottom: `1px solid ${D.border}` }}>
                    <AccordionTrigger style={{ fontSize: 15, fontWeight: 600, color: D.text, padding: "18px 0", textAlign: "left" }}>{item.q}</AccordionTrigger>
                    <AccordionContent style={{ fontSize: 14, color: D.muted, lineHeight: 1.72, paddingBottom: 18 }}>{item.a}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </Panel>
          </Reveal>
        </div>
      </section>

      {/* ══ FINAL CTA ════════════════════════════════════════════════════════ */}
      <section style={{ ...sectionBase, padding: "clamp(5rem,10vw,8rem) 24px", textAlign: "center" }}>
        <Reveal>
          <Panel glow style={{ maxWidth: 760, margin: "0 auto", padding: "clamp(3rem,7vw,5rem) 32px", borderColor: "rgba(242,91,42,0.25)", background: "radial-gradient(ellipse at center, rgba(242,91,42,0.10) 0%, rgba(255,255,255,0.03) 70%)" }}>
            <h2 style={{ fontSize: "clamp(2.2rem,5vw,3.8rem)", fontWeight: 800, color: D.text, letterSpacing: "-0.045em", marginBottom: 18 }}>
              Start building today
            </h2>
            <p style={{ fontSize: 16, color: D.muted, marginBottom: 36, maxWidth: 420, margin: "0 auto 36px" }}>
              No credit card. No coding. Five free builds to start.
            </p>
            <button onClick={onCta}
              style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "13px 32px", borderRadius: 9, fontSize: 15, fontWeight: 700, background: D.orange, color: "#fff", border: "none", cursor: "pointer", transition: "background 140ms, box-shadow 140ms", boxShadow: "0 8px 30px rgba(242,91,42,0.30)" }}
              onMouseEnter={(e) => { e.currentTarget.style.background = D.orangeHov; e.currentTarget.style.boxShadow = "0 12px 40px rgba(242,91,42,0.42)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = D.orange; e.currentTarget.style.boxShadow = "0 8px 30px rgba(242,91,42,0.30)"; }}>
              Create free account <ArrowRight style={{ width: 17, height: 17 }} />
            </button>
            <p style={{ marginTop: 18, fontSize: 12, color: D.faint }}>Free forever · No credit card · Live in 30 seconds</p>
          </Panel>
        </Reveal>
      </section>

      {/* ══ FOOTER ═══════════════════════════════════════════════════════════ */}
      <footer style={{ ...sectionBase, borderTop: `1px solid ${D.border}`, padding: "32px 24px" }}>
        <div style={{ maxWidth: 1160, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <div style={{ width: 28, height: 28, borderRadius: 7, background: D.orange, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M4 5L6 11L8 7.5L10 11L12 5" stroke="white" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </div>
            <span style={{ fontSize: 17, fontWeight: 800, color: D.text, letterSpacing: "-0.3px" }}>Warp</span>
          </div>
          <p style={{ fontSize: 13, color: D.muted }}>© {new Date().getFullYear()} Warp · AI website builder</p>
          <div style={{ display: "flex", gap: 20, fontSize: 13 }}>
            {[["Log in", "/auth"], ["Pricing", "#pricing"], ["FAQ", "#faq"], ["Features", "#features"]].map(([label, href]) => (
              <a key={label} href={href} style={{ color: D.muted, textDecoration: "none", transition: "color 120ms" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = D.text)}
                onMouseLeave={(e) => (e.currentTarget.style.color = D.muted)}>{label}</a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
