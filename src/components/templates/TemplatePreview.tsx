import type { WebsiteTemplate, WebsitePalette } from "@/lib/website-templates/types";

/**
 * Realistic website thumbnails — miniature renders that look like actual
 * websites, not wireframes. Each category gets an authentic layout with
 * real text (template name as headline), realistic content blocks, and the
 * template's color palette.
 */

function ink(p: WebsitePalette, a: number) {
  return p.dark ? `rgba(255,255,255,${a})` : `rgba(20,20,28,${a})`;
}
function paper(p: WebsitePalette, a: number) {
  return p.dark ? `rgba(255,255,255,${a})` : `rgba(20,20,28,${a})`;
}

// Tiny but readable text. Sizes are tuned for ~320px wide thumbnails.
const T = {
  nav: { fontSize: 5.5, fontWeight: 600, letterSpacing: 0.2 } as const,
  h1: { fontSize: 13, fontWeight: 800, lineHeight: 1.15, letterSpacing: -0.2 } as const,
  h2: { fontSize: 8, fontWeight: 700, lineHeight: 1.2 } as const,
  body: { fontSize: 5.5, lineHeight: 1.4 } as const,
  tiny: { fontSize: 4.5, lineHeight: 1.3 } as const,
  btn: { fontSize: 5.5, fontWeight: 700 } as const,
  price: { fontSize: 7, fontWeight: 800 } as const,
};

function BrowserChrome({ p, url }: { p: WebsitePalette; url: string }) {
  return (
    <div
      className="flex items-center gap-1 px-2 py-1.5"
      style={{ background: p.dark ? "rgba(0,0,0,0.35)" : "rgba(0,0,0,0.05)", borderBottom: `1px solid ${paper(p, 0.08)}` }}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[#ff5f57]" />
      <span className="h-1.5 w-1.5 rounded-full bg-[#febc2e]" />
      <span className="h-1.5 w-1.5 rounded-full bg-[#28c840]" />
      <div
        className="ml-1 flex-1 truncate rounded-full px-2 py-0.5"
        style={{ background: paper(p, 0.07), fontSize: 4.5, color: ink(p, 0.5) }}
      >
        {url}
      </div>
    </div>
  );
}

function Nav({ p, links, cta }: { p: WebsitePalette; links: string[]; cta: string }) {
  return (
    <div className="flex items-center justify-between px-3 py-2">
      <div className="flex items-center gap-1">
        <span className="block h-2 w-2 rounded-full" style={{ background: p.accent }} />
        <span style={{ ...T.nav, color: ink(p, 0.9) }}>{links[0]}</span>
      </div>
      <div className="flex items-center gap-2">
        {links.slice(1).map((l) => (
          <span key={l} style={{ ...T.tiny, color: ink(p, 0.55) }}>{l}</span>
        ))}
        <span
          className="rounded-full px-2 py-0.5"
          style={{ background: p.accent, ...T.btn, color: "#fff" }}
        >
          {cta}
        </span>
      </div>
    </div>
  );
}

function Btn({ p, label, ghost }: { p: WebsitePalette; label: string; ghost?: boolean }) {
  return (
    <span
      className="inline-block rounded-full px-2.5 py-1"
      style={
        ghost
          ? { border: `1px solid ${paper(p, 0.2)}`, ...T.btn, color: ink(p, 0.8) }
          : { background: p.accent, ...T.btn, color: "#fff" }
      }
    >
      {label}
    </span>
  );
}

// ---------- Category layouts ----------

function SaasPreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col">
      <Nav p={p} links={[t.name, "Features", "Pricing", "Docs"]} cta="Sign up" />
      <div className="flex flex-1 flex-col items-center px-4 pt-2 text-center">
        <div style={{ ...T.h1, color: ink(p, 0.95) }}>
          {t.name} <span style={{ color: p.accent }}>for modern teams</span>
        </div>
        <div className="mt-1 max-w-[85%]" style={{ ...T.body, color: ink(p, 0.6) }}>
          {t.tagline}
        </div>
        <div className="mt-2 flex gap-1.5">
          <Btn p={p} label="Start free" />
          <Btn p={p} label="Live demo" ghost />
        </div>
        {/* Dashboard mockup */}
        <div
          className="mt-2 w-[92%] flex-1 rounded-t-lg p-1.5"
          style={{ background: paper(p, 0.06), border: `1px solid ${paper(p, 0.1)}`, borderBottom: "none" }}
        >
          <div className="flex gap-1">
            <div className="w-10 rounded p-1" style={{ background: paper(p, 0.05) }}>
              <div className="h-1 w-1 rounded-full mx-auto" style={{ background: p.accent }} />
            </div>
            <div className="flex-1">
              <div className="grid grid-cols-3 gap-1">
                {[p.accent, p.accent2, p.accent].map((c, i) => (
                  <div key={i} className="rounded p-1" style={{ background: paper(p, 0.05), borderTop: `2px solid ${c}` }}>
                    <div className="h-3 rounded-sm" style={{ background: `${c}33` }} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function RestaurantPreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col">
      <Nav p={p} links={[t.name, "Menu", "About"]} cta="Book table" />
      <div
        className="relative mx-3 mt-1 flex-1 rounded-lg overflow-hidden"
        style={{ background: `linear-gradient(135deg, ${p.accent}, ${p.accent2})` }}
      >
        <div className="absolute inset-0" style={{ background: "linear-gradient(to top, rgba(0,0,0,0.55), transparent 65%)" }} />
        <div className="absolute bottom-1.5 left-2 right-2">
          <div style={{ ...T.h1, color: "#fff" }}>{t.name}</div>
          <div style={{ ...T.tiny, color: "rgba(255,255,255,0.85)" }}>{t.tagline}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5 px-3 py-2">
        {["Truffle Pasta", "Wood-fired Pizza", "Tiramisu"].map((dish, i) => (
          <div key={dish} className="rounded-md p-1.5" style={{ background: paper(p, 0.05) }}>
            <div className="h-5 rounded" style={{ background: `linear-gradient(135deg, ${i === 1 ? p.accent2 : p.accent}66, ${p.accent}22)` }} />
            <div className="mt-1" style={{ ...T.tiny, fontWeight: 700, color: ink(p, 0.85) }}>{dish}</div>
            <div style={{ ...T.tiny, color: p.accent, fontWeight: 700 }}>${18 + i * 7}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EcommercePreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col">
      <Nav p={p} links={[t.name, "Shop", "Sale"]} cta="Cart (2)" />
      <div className="px-3 py-1.5 rounded-md mx-3 mt-1" style={{ background: `${p.accent}18`, border: `1px solid ${p.accent}44` }}>
        <div style={{ ...T.tiny, fontWeight: 700, color: p.accent }}>✦ SPRING SALE — up to 40% off</div>
      </div>
      <div className="grid flex-1 grid-cols-4 gap-1.5 px-3 py-2">
        {["Linen Shirt", "Denim Jacket", "Sneakers", "Tote Bag"].map((prod, i) => (
          <div key={prod} className="flex flex-col rounded-md overflow-hidden" style={{ background: paper(p, 0.05) }}>
            <div className="h-8" style={{ background: `linear-gradient(135deg, ${[p.accent, p.accent2][i % 2]}55, ${p.accent}18)` }} />
            <div className="p-1">
              <div style={{ ...T.tiny, fontWeight: 600, color: ink(p, 0.85) }}>{prod}</div>
              <div style={{ ...T.tiny, fontWeight: 800, color: ink(p, 0.9) }}>${29 + i * 21}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PortfolioPreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col">
      <Nav p={p} links={[t.name, "Work", "About"]} cta="Contact" />
      <div className="px-4 pt-1">
        <div style={{ ...T.h1, color: ink(p, 0.95) }}>Design that <span style={{ color: p.accent }}>speaks</span></div>
        <div style={{ ...T.body, color: ink(p, 0.6) }}>{t.tagline}</div>
      </div>
      <div className="grid flex-1 grid-cols-2 gap-1.5 px-3 py-2">
        {["Brand Identity", "Web Design", "Packaging", "Illustration"].map((work, i) => (
          <div key={work} className="relative rounded-md overflow-hidden" style={{ background: `linear-gradient(${135 + i * 30}deg, ${i % 2 ? p.accent2 : p.accent}, ${p.accent}44)` }}>
            <div className="absolute bottom-1 left-1.5" style={{ ...T.tiny, fontWeight: 700, color: "#fff" }}>{work}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AgencyPreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col">
      <Nav p={p} links={[t.name, "Work", "Services"]} cta="Start a project" />
      <div className="px-4 pt-2">
        <div style={{ ...T.h1, color: ink(p, 0.95), fontSize: 15 }}>We build brands<br /><span style={{ color: p.accent }}>that break through.</span></div>
        <div className="mt-1.5"><Btn p={p} label="See our work" /></div>
      </div>
      <div className="mt-2 px-3">
        <div style={{ ...T.tiny, color: ink(p, 0.45) }}>TRUSTED BY</div>
        <div className="flex gap-3 mt-0.5">
          {["NOVA", "HELIX", "ORBIT", "PULSE"].map((c) => (
            <span key={c} style={{ ...T.tiny, fontWeight: 800, color: ink(p, 0.3) }}>{c}</span>
          ))}
        </div>
      </div>
      <div className="grid flex-1 grid-cols-3 gap-1.5 px-3 py-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-md" style={{ background: `linear-gradient(135deg, ${[p.accent, p.accent2, p.accent][i]}88, transparent)` }} />
        ))}
      </div>
    </div>
  );
}

function FitnessPreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col">
      <Nav p={p} links={[t.name, "Programs", "Trainers"]} cta="Join now" />
      <div
        className="relative mx-3 mt-1 rounded-lg overflow-hidden"
        style={{ background: `linear-gradient(120deg, ${p.accent}, ${p.accent2})`, height: 52 }}
      >
        <div className="absolute inset-0 flex flex-col justify-center px-3" style={{ background: "linear-gradient(to right, rgba(0,0,0,0.5), transparent)" }}>
          <div style={{ ...T.h2, color: "#fff" }}>Train harder.</div>
          <div style={{ ...T.tiny, color: "rgba(255,255,255,0.85)" }}>{t.tagline}</div>
        </div>
      </div>
      <div className="grid flex-1 grid-cols-3 gap-1.5 px-3 py-2">
        {["HIIT", "Strength", "Yoga"].map((prog, i) => (
          <div key={prog} className="rounded-md p-1.5 text-center" style={{ background: paper(p, 0.06), borderTop: `2px solid ${i === 1 ? p.accent2 : p.accent}` }}>
            <div style={{ ...T.tiny, fontWeight: 800, color: ink(p, 0.9) }}>{prog}</div>
            <div style={{ ...T.tiny, color: ink(p, 0.55) }}>12 weeks</div>
            <div className="mt-1" style={{ ...T.tiny, fontWeight: 700, color: p.accent }}>From $29/mo</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function RealEstatePreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col">
      <Nav p={p} links={[t.name, "Buy", "Rent"]} cta="List property" />
      <div className="mx-3 mt-1 rounded-lg p-2" style={{ background: `linear-gradient(135deg, ${p.accent}33, ${p.accent2}22)` }}>
        <div style={{ ...T.h2, color: ink(p, 0.9) }}>Find your dream home</div>
        <div className="mt-1 flex rounded-full p-0.5" style={{ background: paper(p, 0.08) }}>
          <span className="flex-1 px-2 py-0.5" style={{ ...T.tiny, color: ink(p, 0.5) }}>Search city, neighborhood…</span>
          <span className="rounded-full px-2 py-0.5" style={{ background: p.accent, ...T.tiny, fontWeight: 700, color: "#fff" }}>Search</span>
        </div>
      </div>
      <div className="grid flex-1 grid-cols-3 gap-1.5 px-3 py-2">
        {[
          { name: "Maple Villa", price: "$850K", meta: "4bd · 3ba" },
          { name: "Oak Loft", price: "$420K", meta: "2bd · 2ba" },
          { name: "Pine House", price: "$1.2M", meta: "5bd · 4ba" },
        ].map((h, i) => (
          <div key={h.name} className="rounded-md overflow-hidden" style={{ background: paper(p, 0.05) }}>
            <div className="h-6" style={{ background: `linear-gradient(135deg, ${[p.accent, p.accent2][i % 2]}66, ${p.accent}22)` }} />
            <div className="p-1">
              <div style={{ ...T.tiny, fontWeight: 800, color: ink(p, 0.9) }}>{h.price}</div>
              <div style={{ ...T.tiny, color: ink(p, 0.6) }}>{h.name}</div>
              <div style={{ ...T.tiny, color: ink(p, 0.45) }}>{h.meta}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EducationPreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col">
      <Nav p={p} links={[t.name, "Courses", "Paths"]} cta="Enroll free" />
      <div className="px-4 pt-1.5 text-center">
        <div style={{ ...T.h1, color: ink(p, 0.95) }}>Learn <span style={{ color: p.accent }}>anything.</span></div>
        <div style={{ ...T.body, color: ink(p, 0.6) }}>{t.tagline}</div>
      </div>
      <div className="grid flex-1 grid-cols-3 gap-1.5 px-3 py-2">
        {[
          { c: "Design 101", r: "4.9", s: "12k students" },
          { c: "Code Basics", r: "4.8", s: "8k students" },
          { c: "Marketing", r: "4.9", s: "15k students" },
        ].map((course, i) => (
          <div key={course.c} className="rounded-md p-1.5" style={{ background: paper(p, 0.06) }}>
            <div className="h-5 rounded" style={{ background: `${[p.accent, p.accent2][i % 2]}44` }} />
            <div className="mt-1" style={{ ...T.tiny, fontWeight: 700, color: ink(p, 0.85) }}>{course.c}</div>
            <div style={{ ...T.tiny, color: "#eab308" }}>★ {course.r} <span style={{ color: ink(p, 0.5) }}>· {course.s}</span></div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EventsPreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col" style={{ background: `linear-gradient(180deg, ${p.accent}22, transparent 40%)` }}>
      <Nav p={p} links={[t.name, "Lineup", "Info"]} cta="Get tickets" />
      <div className="flex-1 flex flex-col items-center justify-center px-4 text-center">
        <div style={{ ...T.tiny, fontWeight: 800, letterSpacing: 1, color: p.accent }}>JUN 14 — 16 · AUSTIN, TX</div>
        <div className="mt-1" style={{ ...T.h1, fontSize: 16, color: ink(p, 0.95) }}>{t.name}</div>
        <div style={{ ...T.body, color: ink(p, 0.6) }}>{t.tagline}</div>
        <div className="mt-2"><Btn p={p} label="Get tickets — $89" /></div>
        <div className="mt-2 flex gap-2">
          {["DJ Nova", "The Waves", "Luna"].map((a) => (
            <span key={a} className="rounded-full px-2 py-0.5" style={{ background: paper(p, 0.08), ...T.tiny, color: ink(p, 0.75) }}>{a}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function BlogPreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col">
      <Nav p={p} links={[t.name, "Topics", "About"]} cta="Subscribe" />
      <div className="mx-3 mt-1 flex gap-2 rounded-lg p-2" style={{ background: paper(p, 0.05) }}>
        <div className="h-10 w-16 rounded" style={{ background: `linear-gradient(135deg, ${p.accent}, ${p.accent2})` }} />
        <div className="flex-1">
          <div style={{ ...T.tiny, fontWeight: 800, color: p.accent }}>FEATURED</div>
          <div style={{ ...T.h2, fontSize: 7, color: ink(p, 0.9) }}>{t.tagline}</div>
          <div style={{ ...T.tiny, color: ink(p, 0.5) }}>5 min read · Jan 12</div>
        </div>
      </div>
      <div className="grid flex-1 grid-cols-3 gap-1.5 px-3 py-2">
        {["Design", "Tech", "Culture"].map((cat, i) => (
          <div key={cat} className="rounded-md p-1" style={{ background: paper(p, 0.04) }}>
            <div className="h-4 rounded-sm" style={{ background: `${[p.accent, p.accent2, p.accent][i]}44` }} />
            <div className="mt-0.5" style={{ ...T.tiny, fontWeight: 700, color: p.accent }}>{cat}</div>
            <div style={{ ...T.tiny, fontWeight: 600, color: ink(p, 0.8), lineHeight: 1.2 }}>Why good design matters now</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StartupPreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col">
      <Nav p={p} links={[t.name, "Product", "Team"]} cta="Join waitlist" />
      <div className="flex flex-1 items-center gap-2 px-4">
        <div className="flex-1">
          <div className="inline-block rounded-full px-1.5 py-0.5 mb-1" style={{ background: `${p.accent}22`, ...T.tiny, fontWeight: 700, color: p.accent }}>✦ BACKED BY TOP VCS</div>
          <div style={{ ...T.h1, fontSize: 14, color: ink(p, 0.95) }}>The future of<br /><span style={{ color: p.accent }}>{t.name.toLowerCase()}</span> is here</div>
          <div className="mt-1" style={{ ...T.body, color: ink(p, 0.6) }}>{t.tagline}</div>
          <div className="mt-1.5"><Btn p={p} label="Join 10k+ waitlist" /></div>
        </div>
        <div className="w-16 rounded-lg" style={{ background: `linear-gradient(135deg, ${p.accent}66, ${p.accent2}44)`, height: 64 }} />
      </div>
      <div className="flex justify-center gap-4 py-1.5" style={{ borderTop: `1px solid ${paper(p, 0.08)}` }}>
        {[["$4M", "Raised"], ["10k", "Users"], ["40+", "Countries"]].map(([n, l]) => (
          <div key={l} className="text-center">
            <div style={{ ...T.h2, color: ink(p, 0.9) }}>{n}</div>
            <div style={{ ...T.tiny, color: ink(p, 0.5) }}>{l}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PersonalPreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col items-center px-4 pt-3 text-center">
      <div className="h-10 w-10 rounded-full" style={{ background: `linear-gradient(135deg, ${p.accent}, ${p.accent2})` }} />
      <div className="mt-1.5" style={{ ...T.h1, fontSize: 12, color: ink(p, 0.95) }}>{t.name}</div>
      <div style={{ ...T.body, color: ink(p, 0.6) }}>{t.tagline}</div>
      <div className="mt-2 flex gap-1.5">
        <Btn p={p} label="View work" />
        <Btn p={p} label="About me" ghost />
      </div>
      <div className="mt-2 flex gap-2">
        {["Twitter", "GitHub", "Dribbble"].map((s) => (
          <span key={s} style={{ ...T.tiny, color: ink(p, 0.5) }}>{s}</span>
        ))}
      </div>
    </div>
  );
}

function NonprofitPreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return (
    <div className="flex h-full flex-col">
      <Nav p={p} links={[t.name, "Mission", "Impact"]} cta="Donate" />
      <div className="flex-1 flex flex-col items-center justify-center px-4 text-center" style={{ background: `linear-gradient(180deg, ${p.accent}18, transparent)` }}>
        <div style={{ ...T.h1, fontSize: 12, color: ink(p, 0.95) }}>Every child deserves<br /><span style={{ color: p.accent }}>a future.</span></div>
        <div className="mt-1" style={{ ...T.body, color: ink(p, 0.6) }}>{t.tagline}</div>
        <div className="mt-2 flex gap-1.5">
          <Btn p={p} label="Donate now" />
          <Btn p={p} label="Our impact" ghost />
        </div>
        <div className="mt-2 w-[80%] rounded-full h-1.5" style={{ background: paper(p, 0.1) }}>
          <div className="rounded-full h-full" style={{ width: "68%", background: p.accent }} />
        </div>
        <div style={{ ...T.tiny, color: ink(p, 0.55) }}>$68,400 raised of $100k goal</div>
      </div>
    </div>
  );
}

function DefaultPreview({ t, p }: { t: WebsiteTemplate; p: WebsitePalette }) {
  return <SaasPreview t={t} p={p} />;
}

const CATEGORY_PREVIEWS: Record<string, (props: { t: WebsiteTemplate; p: WebsitePalette }) => React.ReactNode> = {
  saas: SaasPreview,
  restaurant: RestaurantPreview,
  ecommerce: EcommercePreview,
  portfolio: PortfolioPreview,
  agency: AgencyPreview,
  fitness: FitnessPreview,
  realestate: RealEstatePreview,
  education: EducationPreview,
  events: EventsPreview,
  blog: BlogPreview,
  startup: StartupPreview,
  personal: PersonalPreview,
  nonprofit: NonprofitPreview,
};

export function TemplatePreview({ t, large }: { t: WebsiteTemplate; large?: boolean }) {
  const p = t.palette;
  const Preview = CATEGORY_PREVIEWS[t.category] ?? DefaultPreview;
  return (
    <div
      className="overflow-hidden rounded-xl"
      style={{
        background: p.bg,
        height: large ? 420 : 190,
        boxShadow: "0 8px 30px rgba(0,0,0,0.35)",
        border: `1px solid ${paper(p, 0.1)}`,
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <BrowserChrome p={p} url={`${t.id}.blackwhole.online`} />
      <div style={{ height: large ? 396 : 166 }}>
        <Preview t={t} p={p} />
      </div>
    </div>
  );
}
