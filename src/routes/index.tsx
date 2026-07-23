import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence, useInView, useMotionValue, useTransform, useSpring, useScroll } from "framer-motion";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp, Plus, Loader2, X, Globe, ArrowRight,
  Wand2, Check, Zap, ChevronDown, ExternalLink, Bot,
  Star, Play, ChevronRight, Sparkles, Mail,
} from "lucide-react";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { CosmicWordmark } from "@/components/cosmic/cosmic-logo";
import { WarpWordmark } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { PluginsDialog, useConnectedPlugins, getConnectedPromptContext, PLUGINS } from "@/components/cosmic/plugins-dialog";
import { AtMentionTextarea } from "@/components/cosmic/at-mention";
import { useEnsureSetup, useRedeemReferral, useMe } from "@/hooks/use-me";
import { useAuth } from "@/hooks/use-auth";
import { createProject, listProjects } from "@/lib/projects.functions";
import { analyzePrompt } from "@/lib/agent.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export type AIModel = "gpt-4o-mini" | "gemini-flash";
type ClarifyQuestion = { question: string; options: string[]; suggested: number };
type ClarifyState = { intro: string; questions: ClarifyQuestion[]; answers: (string | null)[]; pendingPrompt: string };

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({ links: [{ rel: "canonical", href: "https://cosmicagent.lovable.app/" }] }),
  component: HomePage,
});

// ─── Constants ────────────────────────────────────────────────────────────────

const SUGGESTIONS = [
  "A SaaS dashboard landing page",
  "A sleek personal portfolio",
  "A coffee shop website",
  "A startup pricing page",
];

const MENTION_OPTIONS = PLUGINS.map((p) => ({ id: p.id, name: p.name, desc: p.desc, icon: p.icon, tint: p.tint }));
const MODEL_OPTIONS: { id: AIModel; label: string; sub: string }[] = [
  { id: "gpt-4o-mini",  label: "Warp Standard", sub: "Fast & capable" },
  { id: "gemini-flash", label: "Warp Turbo",    sub: "Ultra-fast" },
];

const PLACEHOLDER_CYCLE = [
  "A landing page for my coffee shop…",
  "A SaaS dashboard with dark mode…",
  "A personal portfolio to showcase my work…",
  "A startup pricing page with three tiers…",
  "An e-commerce store for handmade goods…",
  "A restaurant menu with online ordering…",
  "A booking system for my salon…",
  "A travel blog with photo galleries…",
  "A minimalist app landing page…",
  "A fitness studio class schedule…",
];

const TEMPLATE_CARDS = [
  { label: "SaaS Landing",   color: "#6366F1", icon: "⚡" },
  { label: "Portfolio",       color: "#8B5CF6", icon: "✦" },
  { label: "E-commerce",      color: "#EC4899", icon: "🛍" },
  { label: "Restaurant",      color: "#F59E0B", icon: "🍽" },
  { label: "Startup Blog",    color: "#10B981", icon: "✍" },
  { label: "Agency Website",  color: "#3B82F6", icon: "🏢" },
];

const PRICING_TIERS = [
  { name: "Starter", price: "$0", period: "forever", desc: "Perfect for trying things out", features: ["5 free builds", "Basic templates", "Community support", "Warp subdomain"], cta: "Start free", highlight: false },
  { name: "Pro", price: "$19", period: "/month", desc: "For makers who ship regularly", features: ["Unlimited builds", "Custom domains", "Remove Warp branding", "Priority support", "AI design system"], cta: "Go Pro", highlight: true },
  { name: "Team", price: "$49", period: "/month", desc: "For teams building together", features: ["Everything in Pro", "Team workspace", "Shared projects", "Role-based access", "Audit logs"], cta: "Start Team", highlight: false },
];

const FAQ_ITEMS = [
  { q: "Do I need to know how to code?", a: "Not at all. Warp generates complete, production-ready websites from plain English descriptions. You describe what you want, and Warp builds it — every page, component, and style." },
  { q: "How fast can I get a website live?", a: "Most builds are generated in under 30 seconds. Once you're happy with the result, one click publishes your site to a custom URL instantly." },
  { q: "Can I edit the generated code?", a: "Absolutely. Every page, component, and style is fully editable. There are no locked templates or vendor lock-in. You own everything you build." },
  { q: "What about custom domains?", a: "Pro and Team plans support custom domains. You can connect your own domain and Warp handles the SSL and deployment automatically." },
  { q: "Is there a free plan?", a: "Yes! The Starter plan gives you 5 free builds with no credit card required. You can upgrade to Pro or Team anytime for unlimited builds and premium features." },
  { q: "Can I use plugins and integrations?", a: "Warp includes a growing plugin ecosystem for analytics, forms, payments, and more. Pro and Team plans get access to all plugins, and you can connect them directly from the editor." },
];

const TESTIMONIALS = [
  { name: "Sarah K.",  role: "Freelance Designer",  quote: "Built my entire agency portfolio in under 3 minutes. Clients can't believe how fast I deliver now." },
  { name: "Marcus T.", role: "SaaS Founder",         quote: "Warp replaced a $5k/month dev retainer for our marketing site. Every iteration ships in seconds." },
  { name: "Priya M.",  role: "Content Creator",      quote: "Zero coding experience. Now I have a beautiful blog I actually own and can update anytime." },
  { name: "James O.",  role: "Product Manager",      quote: "What used to take a sprint now takes an afternoon. Rapid prototype validation is game-changing." },
  { name: "Amelia R.", role: "Small Business Owner", quote: "My coffee shop site gets compliments every week. Nobody believes I built it myself in one sitting." },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Describe it",
    desc: "Tell Warp what you want — in plain English. One sentence or a full brief, it handles both.",
    photo: "https://images.unsplash.com/photo-1499951360447-b19be8fe80f5?auto=format&fit=crop&w=1200&q=88",
  },
  {
    step: "02",
    title: "Warp builds it",
    desc: "In under 30 seconds, Warp generates a fully working website — every page, styled and ready to preview live.",
    photo: "https://images.unsplash.com/photo-1555099962-4199c345e5dd?auto=format&fit=crop&w=1200&q=88",
  },
  {
    step: "03",
    title: "Launch it",
    desc: "One click deploys to a custom URL. Share it, sell it, or keep tweaking — it's forever yours.",
    photo: "https://images.unsplash.com/photo-1432888498266-38ffec3eaf0a?auto=format&fit=crop&w=1200&q=88",
  },
];

// ─── Utilities ────────────────────────────────────────────────────────────────

function usePrefersReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setR(mq.matches);
    const h = (e: MediaQueryListEvent) => setR(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  return r;
}

function useScrolledPast(px: number) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const h = () => setPast(window.scrollY > px);
    window.addEventListener("scroll", h, { passive: true });
    h();
    return () => window.removeEventListener("scroll", h);
  }, [px]);
  return past;
}

// ─── Horizontal brand logo marquee ────────────────────────────────────────────
// Pure CSS infinite scroll — no JS timers, no layout jank.

// Clean, consistent text wordmarks in the app font — no fragile SVG paths.
const BRAND_NAMES = [
  "Google",
  "Stripe",
  "PayPal",
  "Airbnb",
  "Notion",
  "Vercel",
  "Linear",
  "Figma",
  "Shopify",
  "GitHub",
  "Slack",
  "Twilio",
  "Stripe",
  "Notion",
  "Linear",
  "Vercel",
];

// Duplicate enough times to fill the widest viewport while keeping one half-width loop.
const LOGOS_ROW = [...BRAND_NAMES, ...BRAND_NAMES, ...BRAND_NAMES, ...BRAND_NAMES];

function LogoMarquee() {
  return (
    <div
      className="w-full overflow-hidden"
      style={{
        maskImage: "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)",
      }}
    >
      <div className="flex w-max animate-marquee-x">
        {LOGOS_ROW.map((name, i) => (
          <div
            key={i}
            className="flex flex-none items-center px-8 sm:px-10 text-[15px] sm:text-[16px] font-semibold tracking-tight text-white/35 transition-opacity duration-200 hover:text-white/80"
          >
            {name}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Animated placeholder ─────────────────────────────────────────────────────

function AnimatedPlaceholder({ visible, dark = false }: { visible: boolean; dark?: boolean }) {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (!visible) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % PLACEHOLDER_CYCLE.length), 2400);
    return () => clearInterval(id);
  }, [visible]);
  return (
    <AnimatePresence mode="wait">
      {visible && (
        <motion.span
          key={idx}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
          transition={{ duration: 0.3, ease: "easeInOut" }}
          className={`pointer-events-none absolute left-0 top-0 select-none text-[16px] leading-normal ${dark ? "text-white/30" : "text-gray-400"}`}
        >
          {PLACEHOLDER_CYCLE[idx]}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

// ─── Scroll-reveal wrapper ────────────────────────────────────────────────────

function Reveal({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: false, amount: 0.1 });
  const reduced = usePrefersReducedMotion();
  return (
    <motion.div
      ref={ref}
      initial={false}
      animate={inView ? { opacity: 1, y: 0, scale: 1 } : reduced ? { opacity: 0 } : { opacity: 0, y: 44, scale: 0.984 }}
      transition={{ duration: 0.54, ease: [0.22, 1, 0.36, 1], delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ─── Summer lightning background (authenticated) ───────────────────────────────

type Branch = { id: number; d: string; delay: number; dur: number; strokeW: number; color: string };
type Spark  = { id: number; x: number; y: number; size: number; delay: number; dur: number; star: boolean };

function generateBranches(): Branch[] {
  const rnd = (min: number, max: number) => min + Math.random() * (max - min);
  const colors = ["#F4C430", "#FFF3B0", "#E8A020", "#FFD966", "#FFFAE0"];
  const branches: Branch[] = [];
  const origins: [number, number][] = [
    [190, 120], [160, 230], [145, 300], [170, 420],
    [195, 200], [155, 370], [180, 150],
  ];
  origins.forEach((pt, i) => {
    const [ox, oy] = pt;
    const angle = rnd(-160, -20);
    const len = rnd(60, 160);
    const rad = (angle * Math.PI) / 180;
    const mx = ox + len * 0.45 * Math.cos(rad) + rnd(-20, 20);
    const my = oy + len * 0.45 * Math.sin(rad) + rnd(-10, 10);
    const ex = ox + len * Math.cos(rad);
    const ey = oy + len * Math.sin(rad);
    branches.push({
      id: i,
      d: `M ${ox},${oy} Q ${mx},${my} ${ex},${ey}`,
      delay: rnd(0, 2.5),
      dur: rnd(1.8, 3.5),
      strokeW: rnd(0.5, 1.8),
      color: colors[Math.floor(rnd(0, colors.length))],
    });
  });
  return branches;
}

function generateSparks(n: number): Spark[] {
  return Array.from({ length: n }, (_, i) => ({
    id: i,
    x: 28 + (Math.random() - 0.5) * 50,
    y: 4 + Math.random() * 92,
    size: 1.5 + Math.random() * 5,
    delay: Math.random() * 5.8,
    dur: 1.0 + Math.random() * 2.8,
    star: Math.random() > 0.45,
  }));
}

function SummerLightningBackground() {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const branches = useState<Branch[]>(() => generateBranches())[0];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sparks = useState<Spark[]>(() => generateSparks(36))[0];

  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none" style={{ zIndex: 0, background: "#04030A" }}>

      {/* Grid */}
      <div style={{ position: "absolute", inset: 0, backgroundImage: "linear-gradient(rgba(255,255,255,0.014) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.014) 1px, transparent 1px)", backgroundSize: "72px 72px" }} />
      <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.04) 1px, transparent 1px)", backgroundSize: "36px 36px", backgroundPosition: "18px 18px" }} />

      {/* Warm amber ambient glow */}
      <div style={{ position: "absolute", top: "45%", left: "50%", transform: "translate(-50%,-50%)", width: "70vw", height: "120vh", background: "radial-gradient(ellipse, rgba(212,148,10,0.22) 0%, rgba(160,80,0,0.09) 40%, transparent 70%)", filter: "blur(90px)" }} />

      {/* ── MAIN SUMMER BOLT ── */}
      <div
        className="animate-summer-flash"
        style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "min(58vw, 500px)", height: "min(95vh, 860px)" }}
      >
        <svg viewBox="0 0 300 600" width="100%" height="100%" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <filter id="sl-glow" x="-120%" y="-45%" width="340%" height="190%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="24" result="b1"/>
              <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="b2"/>
              <feGaussianBlur in="SourceGraphic" stdDeviation="2" result="b3"/>
              <feMerge>
                <feMergeNode in="b1"/><feMergeNode in="b2"/><feMergeNode in="b3"/>
                <feMergeNode in="SourceGraphic"/>
              </feMerge>
            </filter>
            <filter id="sl-branch" x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur"/>
              <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
            <linearGradient id="sl-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"   stopColor="#FFFAE0"/>
              <stop offset="18%"  stopColor="#F5C518"/>
              <stop offset="48%"  stopColor="#CC8500"/>
              <stop offset="78%"  stopColor="#8B4D00"/>
              <stop offset="100%" stopColor="#3D1A00"/>
            </linearGradient>
          </defs>

          {/* Outer dark amber halo */}
          <path d="M 212,0 L 88,268 L 168,268 L 56,600 L 244,304 L 152,304 L 244,0 Z" fill="#CC7700" filter="url(#sl-glow)" opacity="0.28"/>

          {/* Main bolt */}
          <path d="M 204,5 L 96,260 L 164,260 L 65,592 L 237,296 L 154,296 L 237,5 Z" fill="url(#sl-grad)" filter="url(#sl-glow)" opacity="0.84"/>

          {/* Bright hot core */}
          <path d="M 192,22 L 117,244 L 158,244 L 100,548 L 220,276 L 162,276 L 220,22 Z" fill="rgba(255,248,160,0.62)"/>

          {/* Amber branches */}
          {branches.map((b) => (
            <path
              key={b.id} d={b.d} stroke="#E8A020" strokeWidth={b.strokeW}
              strokeLinecap="round" fill="none" filter="url(#sl-branch)"
              style={{ strokeDasharray: 400, animation: `arc-flash ${b.dur}s ease-in-out ${b.delay}s infinite` }}
            />
          ))}
        </svg>
      </div>

      {/* ── SPARKLE PARTICLES ── */}
      {sparks.map((s) =>
        s.star ? (
          <div key={s.id} style={{ position: "absolute", left: `${s.x}%`, top: `${s.y}%`, animation: `sparkle-twinkle ${s.dur}s ease-in-out ${s.delay}s infinite`, pointerEvents: "none" }}>
            <svg width={s.size * 5} height={s.size * 5} viewBox="-6 -6 12 12" style={{ overflow: "visible", marginLeft: -(s.size * 2.5), marginTop: -(s.size * 2.5) }}>
              <path d="M0,-5 L1,-1 L5,0 L1,1 L0,5 L-1,1 L-5,0 L-1,-1 Z" fill="#F5C518" opacity="0.90" style={{ filter: "drop-shadow(0 0 3px #F4C430)" }}/>
            </svg>
          </div>
        ) : (
          <div
            key={s.id}
            style={{
              position: "absolute", left: `${s.x}%`, top: `${s.y}%`,
              width: s.size, height: s.size, borderRadius: "50%",
              background: "radial-gradient(circle, #FFF8C0 0%, #F4C430 55%, transparent 100%)",
              boxShadow: `0 0 ${s.size * 3}px ${s.size}px rgba(244,196,48,0.35)`,
              animation: `sparkle-twinkle ${s.dur}s ease-in-out ${s.delay}s infinite`,
            }}
          />
        )
      )}

      {/* Ground flash glow */}
      <div style={{ position: "absolute", bottom: 0, left: "50%", transform: "translateX(-50%)", width: "58vw", height: "12vh", background: "radial-gradient(ellipse, rgba(220,148,15,0.38) 0%, transparent 70%)", filter: "blur(40px)", animation: "summer-flash 5s steps(1,end) 0.5s infinite" }} />

      {/* Vignette */}
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 50%, transparent 22%, rgba(4,3,10,0.90) 100%)" }} />
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "35vh", background: "linear-gradient(to bottom, transparent, #04030A)" }} />
    </div>
  );
}

// ─── Mouse-parallax animated dark background (kept for public landing) ─────────

function DarkMeshBackground() {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { stiffness: 40, damping: 28 });
  const springY = useSpring(mouseY, { stiffness: 40, damping: 28 });
  const x1 = useTransform(springX, (v) => v * 0.04);
  const y1 = useTransform(springY, (v) => v * 0.04);
  const x2 = useTransform(springX, (v) => v * -0.06);
  const y2 = useTransform(springY, (v) => v * -0.05);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      mouseX.set(e.clientX - window.innerWidth / 2);
      mouseY.set(e.clientY - window.innerHeight / 2);
    };
    window.addEventListener("mousemove", handler, { passive: true });
    return () => window.removeEventListener("mousemove", handler);
  }, [mouseX, mouseY]);

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden" style={{ background: "#06060F" }}>
      <motion.div animate={{ scale: [1, 1.08, 0.96, 1] }} transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
        style={{ position: "absolute", borderRadius: "50%", width: "75vw", height: "75vw", top: "-30%", left: "-20%", x: x1, y: y1, background: "radial-gradient(circle, rgba(99,102,241,0.38) 0%, transparent 68%)", filter: "blur(45px)" }} />
      <motion.div animate={{ scale: [1, 0.94, 1.06, 1] }} transition={{ duration: 18, repeat: Infinity, ease: "easeInOut", delay: 3 }}
        style={{ position: "absolute", borderRadius: "50%", width: "60vw", height: "60vw", top: "-18%", right: "-12%", x: x2, y: y2, background: "radial-gradient(circle, rgba(168,85,247,0.32) 0%, transparent 68%)", filter: "blur(52px)" }} />
      <div style={{ position: "absolute", inset: 0, backgroundImage: "linear-gradient(rgba(255,255,255,0.022) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.022) 1px, transparent 1px)", backgroundSize: "64px 64px" }} />
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 0%, transparent 50%, rgba(6,6,15,0.7) 100%)" }} />
    </div>
  );
}

// ─── Word-stagger hero headline ────────────────────────────────────────────────

function WordStagger({ text, gradient = false, delay = 0, reduced = false }: {
  text: string; gradient?: boolean; delay?: number; reduced?: boolean;
}) {
  const words = text.split(" ");
  return (
    <>
      {words.map((word, i) => (
        <motion.span
          key={word + i}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 36, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.62, ease: [0.22, 1, 0.36, 1], delay: delay + i * 0.085 }}
          style={{ display: "inline-block", marginRight: "0.25em" }}
          className={gradient ? "bg-clip-text text-transparent" : ""}
        >
          {word}
        </motion.span>
      ))}
    </>
  );
}

// ─── Count-up stat ─────────────────────────────────────────────────────────────

function CountUp({ target, suffix = "", prefix = "", duration = 1.8 }: {
  target: number; suffix?: string; prefix?: string; duration?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const [display, setDisplay] = useState(0);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (!inView) return;
    if (reduced) { setDisplay(target); return; }
    const start = performance.now();
    let raf: number;
    function step(now: number) {
      const p = Math.min(1, (now - start) / (duration * 1000));
      // ease-out cubic
      const ease = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(ease * target));
      if (p < 1) raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [inView, target, duration, reduced]);

  return <span ref={ref}>{prefix}{display.toLocaleString()}{suffix}</span>;
}

// ─── Guest Nav ────────────────────────────────────────────────────────────────

function GuestNav({ user, loading }: { user: object | null; loading: boolean }) {
  const scrolled = useScrolledPast(80);
  return (
    <header
      className="fixed left-0 right-0 top-0 z-50 flex items-center justify-between px-6 py-4 md:px-12"
      style={{
        background: scrolled ? "rgba(6,6,15,0.92)" : "transparent",
        borderBottom: scrolled ? "1px solid rgba(255,255,255,0.07)" : "none",
        backdropFilter: scrolled ? "blur(20px)" : "none",
        transition: "background 220ms ease, border 220ms ease",
      }}
    >
      <Link to="/"><CosmicWordmark /></Link>

      <nav className="hidden items-center gap-0.5 sm:flex">
        {[{ href: "#showcase", label: "Examples" }, { href: "#how-it-works", label: "How it works" }].map((item) => (
          <a key={item.label} href={item.href}
            className="rounded-full px-3.5 py-1.5 text-sm text-white/60 transition-colors hover:text-white">
            {item.label}
          </a>
        ))}
        <Link to="/pricing" className="rounded-full px-3.5 py-1.5 text-sm text-white/60 transition-colors hover:text-white">
          Pricing
        </Link>
      </nav>

      <div className="flex items-center gap-2">
        {loading ? null : user ? <UserMenu /> : (
          <>
            <Link to="/auth" search={{ redirect: undefined }} className="hidden rounded-full px-4 py-2 text-sm font-medium text-white/70 transition-colors hover:text-white sm:block">
              Sign In
            </Link>
            <Link to="/auth" search={{ redirect: undefined }} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-900 shadow transition-all hover:bg-white/90 hover:scale-[1.02]">
              Get started free
            </Link>
          </>
        )}
      </div>
    </header>
  );
}

// ─── Auth modal ───────────────────────────────────────────────────────────────

function AuthModal({ open, prompt, onClose }: { open: boolean; prompt: string; onClose: () => void }) {
  function go() {
    if (prompt.trim()) localStorage.setItem("warp_pending_prompt", prompt.trim());
    window.location.href = "/auth";
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-display">Your idea is saved ✦</DialogTitle>
          <DialogDescription className="leading-relaxed text-gray-500">
            {prompt.trim()
              ? <>Saved: <span className="font-medium text-gray-700">"{prompt.slice(0, 60)}{prompt.length > 60 ? "…" : ""}"</span>. Sign up and we'll start building immediately.</>
              : "Sign up to start building — first 5 builds are free."}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-1 flex flex-col gap-3">
          <button onClick={go} className="w-full rounded-xl bg-gradient-cosmic py-3 text-sm font-semibold text-white shadow transition-all hover:scale-[1.01]">
            Create free account
          </button>
          <button onClick={go} className="w-full rounded-xl border border-black/10 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50">
            Sign in to existing account
          </button>
          <p className="text-center text-xs text-gray-400">No credit card · 5 free builds · Cancel anytime</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Dark prompt box (hero) ───────────────────────────────────────────────────

function DarkPromptBox({ prompt, setPrompt, onSubmit, busy = false }: {
  prompt: string; setPrompt: (v: string) => void; onSubmit: () => void; busy?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = taRef.current;
    if (el) { el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight, 200) + "px"; }
  }, [prompt]);

  return (
    <motion.div
      animate={{
        boxShadow: focused
          ? "0 0 0 2px rgba(99,102,241,0.55), 0 8px 60px rgba(99,102,241,0.22), 0 0 120px rgba(99,102,241,0.08)"
          : "0 0 0 1px rgba(255,255,255,0.10), 0 4px 32px rgba(0,0,0,0.4)",
      }}
      transition={{ duration: 0.2 }}
      style={{
        background: "rgba(255,255,255,0.04)",
        borderRadius: 20,
        overflow: "hidden",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
      }}
    >
      <div className="flex items-end gap-3 px-5 py-4">
        <div className="relative flex-1 py-1">
          <AnimatedPlaceholder visible={!prompt && !focused} dark />
          <textarea
            ref={taRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSubmit(); } }}
            rows={1}
            placeholder=""
            disabled={busy}
            className="max-h-[200px] min-h-[1.5rem] w-full resize-none bg-transparent text-[16px] leading-normal text-white/90 outline-none placeholder:text-white/30"
          />
        </div>
        <button
          onClick={onSubmit}
          disabled={!prompt.trim() || busy}
          className="mb-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-gray-900 shadow-lg transition-all hover:scale-105 hover:bg-white/90 disabled:scale-100 disabled:opacity-30"
          aria-label="Build"
        >
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
        </button>
      </div>
    </motion.div>
  );
}

// ─── Parallax photo helper ────────────────────────────────────────────────────

function ParallaxPhoto({ src, alt, style, className }: { src: string; alt: string; style?: React.CSSProperties; className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: containerRef, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["-14%", "14%"]);
  return (
    <div ref={containerRef} style={{ overflow: "hidden", position: "relative", ...style }} className={className}>
      <motion.img
        src={src} alt={alt}
        style={{ y, position: "absolute", inset: "-14% 0", width: "100%", height: "128%", objectFit: "cover", objectPosition: "center" }}
        loading="lazy"
      />
    </div>
  );
}

// ─── Magnetic button wrapper ──────────────────────────────────────────────────

function MagneticButton({ children, style, className }: { children: React.ReactNode; style?: React.CSSProperties; className?: string }) {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 420, damping: 28 });
  const sy = useSpring(my, { stiffness: 420, damping: 28 });
  return (
    <motion.div
      style={{ x: sx, y: sy, display: "inline-block", ...style }}
      className={className}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left - r.width / 2) * 0.52);
        my.set((e.clientY - r.top - r.height / 2) * 0.52);
      }}
      onMouseLeave={() => { mx.set(0); my.set(0); }}
    >
      {children}
    </motion.div>
  );
}

// ─── PUBLIC LANDING ───────────────────────────────────────────────────────────

const FEATURES = [
  { icon: "⚡", title: "Build in seconds", desc: "Describe any website in plain English. Warp generates a complete, working site in under 30 seconds.", photo: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=600&q=80" },
  { icon: "✦", title: "Fully editable", desc: "Every page, component, and style is yours to tweak. No locked templates, no vendor lock-in.", photo: "https://images.unsplash.com/photo-1547658719-da2b51169166?auto=format&fit=crop&w=600&q=80" },
  { icon: "🌐", title: "Instant publishing", desc: "One click and your site goes live on a custom URL — shareable, SEO-ready, and always fast.", photo: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=600&q=80" },
  { icon: "🔌", title: "Plugin ecosystem", desc: "Connect analytics, forms, payments, and more with built-in plugins that drop right into your build.", photo: "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=600&q=80" },
  { icon: "🎨", title: "AI design system", desc: "Warp picks fonts, palettes, and layouts that match your brand — then lets you override everything.", photo: "https://images.unsplash.com/photo-1561070791-2526d30994b5?auto=format&fit=crop&w=600&q=80" },
  { icon: "📱", title: "Mobile-first always", desc: "Every site is responsive by default. Looks great on any screen without extra work.", photo: "https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?auto=format&fit=crop&w=600&q=80" },
];

function PublicLanding({ user, loading }: { user: object | null; loading: boolean }) {
  const [prompt, setPrompt] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [tIdx, setTIdx] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const saved = localStorage.getItem("warp_pending_prompt");
    if (saved) { setPrompt(saved); localStorage.removeItem("warp_pending_prompt"); }
  }, []);

  useEffect(() => {
    const id = setInterval(() => setTIdx((i) => (i + 1) % TESTIMONIALS.length), 4800);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", h, { passive: true });
    return () => window.removeEventListener("scroll", h);
  }, []);

  function handleSubmit(val?: string) {
    const v = (val ?? prompt).trim();
    if (!v) return;
    localStorage.setItem("warp_pending_prompt", v);
    setAuthOpen(true);
  }

  return (
    <div style={{ background: "#F5F4F0", color: "#0D0C14", fontFamily: "var(--font-sans)" }}>
      <AuthModal open={authOpen} prompt={prompt} onClose={() => setAuthOpen(false)} />

      {/* ── NAV ── */}
      <header style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 50, background: scrolled ? "rgba(245,244,240,0.96)" : "transparent", borderBottom: scrolled ? "1px solid rgba(0,0,0,0.08)" : "none", backdropFilter: scrolled ? "blur(14px)" : "none", transition: "all 220ms ease", padding: "0 clamp(1.5rem,5vw,4rem)", display: "flex", alignItems: "center", justifyContent: "space-between", height: 64 }}>
        <Link to="/"><WarpWordmark /></Link>
        <nav style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {[{ href: "#features", label: "Features" }, { href: "#how-it-works", label: "How it works" }].map((item) => (
            <a key={item.label} href={item.href} style={{ padding: "8px 14px", borderRadius: 999, fontSize: 14, color: "rgba(13,12,20,0.55)", textDecoration: "none", transition: "color 150ms" }} onMouseEnter={(e) => (e.currentTarget.style.color = "#0D0C14")} onMouseLeave={(e) => (e.currentTarget.style.color = "rgba(13,12,20,0.55)")}>{item.label}</a>
          ))}
          <Link to="/pricing" style={{ padding: "8px 14px", borderRadius: 999, fontSize: 14, color: "rgba(13,12,20,0.55)", textDecoration: "none" }}>Pricing</Link>
        </nav>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {loading ? null : user ? <UserMenu /> : (<>
            <Link to="/auth" search={{ redirect: undefined }} style={{ padding: "8px 16px", borderRadius: 999, fontSize: 14, fontWeight: 500, color: "rgba(13,12,20,0.62)", textDecoration: "none" }}>Sign in</Link>
            <MagneticButton>
              <Link to="/auth" search={{ redirect: undefined }} style={{ padding: "9px 20px", borderRadius: 999, fontSize: 14, fontWeight: 700, background: "#0D0C14", color: "#F5F4F0", textDecoration: "none", display: "inline-block" }}>Get started free</Link>
            </MagneticButton>
          </>)}
        </div>
      </header>

      {/* ══ HERO ════════════════════════════════════════════════════════════════ */}
      <section style={{ minHeight: "100svh", background: "#F5F4F0", position: "relative", overflow: "hidden", display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ position: "absolute", top: "-20%", right: "-8%", width: "60%", height: "130%", background: "radial-gradient(ellipse at 70% 40%, rgba(79,70,229,0.09) 0%, rgba(124,58,237,0.04) 45%, transparent 70%)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", bottom: "8%", left: "-5%", width: "35%", height: "50%", background: "radial-gradient(ellipse, rgba(16,185,129,0.04) 0%, transparent 60%)", pointerEvents: "none" }} />

        <div style={{ maxWidth: 1240, margin: "0 auto", width: "100%", padding: "100px clamp(1.5rem,5vw,4rem) 80px", display: "flex", alignItems: "center", gap: "clamp(36px,5vw,80px)" }}>
          {/* LEFT */}
          <div style={{ flex: "1 1 480px", maxWidth: 580 }}>
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08, duration: 0.5 }} style={{ display: "inline-flex", alignItems: "center", gap: 7, marginBottom: 28, padding: "7px 16px", borderRadius: 999, background: "rgba(0,0,0,0.06)", fontSize: 13, fontWeight: 600, color: "rgba(13,12,20,0.66)" }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#22C55E", display: "inline-block" }} />
              <CountUp target={10000} suffix="+" /> builders have shipped with Warp
            </motion.div>

            {/* ── PROOF STRIP — photo cards before the headline ── */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.18 }}
              style={{ display: "flex", gap: 10, marginBottom: 32, userSelect: "none", overflow: "visible" }}
            >
              {[
                { src: "https://images.unsplash.com/photo-1547658719-da2b51169166?auto=format&fit=crop&w=400&q=80", label: "Portfolio", dy: 0 },
                { src: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=400&q=80", label: "SaaS", dy: -8 },
                { src: "https://images.unsplash.com/photo-1561070791-2526d30994b5?auto=format&fit=crop&w=400&q=80", label: "Brand", dy: 4 },
              ].map((card, ci) => (
                <motion.div
                  key={card.label}
                  initial={{ opacity: 0, y: 28, scale: 0.92 }}
                  animate={{ opacity: 1, y: card.dy, scale: 1 }}
                  transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1], delay: 0.26 + ci * 0.10 }}
                  whileHover={{ y: card.dy - 6, scale: 1.04, zIndex: 10 }}
                  style={{ position: "relative", flex: "0 0 auto", width: 108, borderRadius: 12, overflow: "hidden", boxShadow: "0 8px 28px rgba(0,0,0,0.14), 0 2px 6px rgba(0,0,0,0.08)", border: "1px solid rgba(0,0,0,0.07)", cursor: "default" }}
                >
                  <img src={card.src} alt={card.label} style={{ width: "100%", height: 76, objectFit: "cover", display: "block" }} loading="eager" />
                  <div style={{ padding: "5px 8px 7px", background: "#fff", display: "flex", alignItems: "center", gap: 5 }}>
                    <span style={{ width: 5, height: 5, borderRadius: "50%", background: "#22C55E", display: "inline-block", flexShrink: 0 }} />
                    <span style={{ fontSize: 10, fontWeight: 700, color: "rgba(13,12,20,0.55)", letterSpacing: "0.02em" }}>{card.label}</span>
                  </div>
                </motion.div>
              ))}
              {/* "30s" badge */}
              <motion.div
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1], delay: 0.58 }}
                style={{ alignSelf: "center", marginLeft: 4, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: 64, height: 64, borderRadius: "50%", background: "#0D0C14", boxShadow: "0 6px 24px rgba(13,12,20,0.22)", flexShrink: 0 }}
              >
                <span style={{ fontSize: 18, fontWeight: 900, color: "#F5F4F0", letterSpacing: "-0.05em", lineHeight: 1 }}>30s</span>
                <span style={{ fontSize: 8, fontWeight: 700, color: "rgba(245,244,240,0.45)", letterSpacing: "0.10em", textTransform: "uppercase", marginTop: 2 }}>build</span>
              </motion.div>
            </motion.div>

            <h1 style={{ fontSize: "clamp(3.4rem,6vw,5.8rem)", fontWeight: 900, lineHeight: 0.96, letterSpacing: "-0.055em", color: "#0D0C14", marginBottom: 32 }}>
              {[
                { text: "Make websites", accent: false },
                { text: "at light speed,", accent: false },
                { text: "with precision.", accent: true },
              ].map((line, li) => (
                <motion.span
                  key={li}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 52, filter: "blur(14px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 0.84, ease: [0.22, 1, 0.36, 1], delay: 0.14 + li * 0.16 }}
                  style={{ display: "block", ...(line.accent ? { background: "linear-gradient(92deg, #4F46E5 0%, #7C3AED 48%, #C026D3 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" } : {}) }}
                >
                  {line.text}
                </motion.span>
              ))}
            </h1>

            <motion.p initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: 0.58 }} style={{ fontSize: "clamp(1rem,1.3vw,1.15rem)", lineHeight: 1.72, color: "rgba(13,12,20,0.52)", marginBottom: 44, maxWidth: 460 }}>
              Describe any website in plain English. Warp generates a fully working, editable, publishable site in under 30 seconds — no code, no templates.
            </motion.p>

            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: 0.72 }} style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
              <MagneticButton>
                <Link to="/auth" search={{ redirect: undefined }} style={{ padding: "15px 32px", borderRadius: 999, fontSize: 15, fontWeight: 700, background: "#0D0C14", color: "#F5F4F0", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 9, boxShadow: "0 8px 32px rgba(0,0,0,0.20)" }}>
                  Start free <ArrowRight style={{ width: 16, height: 16 }} />
                </Link>
              </MagneticButton>
              <motion.a href="#how-it-works" whileHover={{ x: 5 }} style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 15, fontWeight: 600, color: "#0D0C14", textDecoration: "none" }}>
                <Play style={{ width: 14, height: 14, fill: "#0D0C14" }} /> Watch it build <ChevronRight style={{ width: 15, height: 15 }} />
              </motion.a>
            </motion.div>
          </div>

          {/* RIGHT: 4K photo */}
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: 72, rotateY: -6 }}
            animate={{ opacity: 1, x: 0, rotateY: 0 }}
            transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1], delay: 0.22 }}
            className="hidden lg:block"
            style={{ flex: "1 1 420px", maxWidth: 540, perspective: 1000 }}
          >
            <motion.div animate={{ y: [0, -12, 0] }} transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }} style={{ borderRadius: 20, overflow: "hidden", boxShadow: "0 48px 120px rgba(0,0,0,0.14), 0 16px 40px rgba(0,0,0,0.08)", border: "1px solid rgba(0,0,0,0.06)" }}>
              <img src="https://images.unsplash.com/photo-1467232004584-a241de8bcf5d?auto=format&fit=crop&w=1200&q=95" alt="Beautiful workspace" style={{ width: "100%", height: 380, objectFit: "cover", display: "block" }} loading="eager" />
              <div style={{ padding: "12px 18px", background: "#F5F4F0", borderTop: "1px solid rgba(0,0,0,0.06)", display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#22C55E", display: "inline-block" }} />
                <span style={{ fontSize: 12, color: "rgba(0,0,0,0.42)", fontWeight: 500 }}>Built with Warp in 18 seconds</span>
              </div>
            </motion.div>
          </motion.div>
        </div>

        <motion.div animate={{ y: [0, 8, 0] }} transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }} style={{ position: "absolute", bottom: 28, left: "50%", transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, opacity: 0.30 }}>
          <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.20em", textTransform: "uppercase", color: "#0D0C14" }}>scroll</span>
          <ChevronDown style={{ width: 14, height: 14, color: "#0D0C14" }} />
        </motion.div>
      </section>

      {/* ══ LOGO MARQUEE ════════════════════════════════════════════════════════ */}
      <section style={{ background: "#ECEAE4", borderTop: "1px solid rgba(0,0,0,0.07)", borderBottom: "1px solid rgba(0,0,0,0.07)", padding: "20px 0" }}>
        <p style={{ textAlign: "center", fontSize: 11, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(13,12,20,0.30)", marginBottom: 14 }}>Trusted by builders at</p>
        <div className="w-full overflow-hidden" style={{ maskImage: "linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)", WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)" }}>
          <div className="flex w-max animate-marquee-x">
            {LOGOS_ROW.map((name, i) => (<div key={i} style={{ padding: "0 36px", fontSize: 14, fontWeight: 700, color: "rgba(13,12,20,0.24)", letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>{name}</div>))}
          </div>
        </div>
      </section>

      {/* ══ FULL-BLEED PHOTO ════════════════════════════════════════════════════ */}
      <section style={{ position: "relative", height: "60vh", overflow: "hidden" }}>
        <ParallaxPhoto src="https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=2400&q=88" alt="The future of web" style={{ position: "absolute", inset: 0 }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(135deg, rgba(6,4,18,0.90) 0%, rgba(28,16,56,0.72) 55%, rgba(6,4,18,0.84) 100%)" }} />
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", padding: "0 clamp(2rem,6vw,6rem)" }}>
          <div style={{ maxWidth: 860 }}>
            <Reveal>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.20em", textTransform: "uppercase", color: "rgba(255,255,255,0.35)", marginBottom: 20 }}>The vision</p>
              <h2 style={{ fontSize: "clamp(1.8rem,4vw,3.8rem)", fontWeight: 900, color: "#fff", lineHeight: 1.14, letterSpacing: "-0.04em", marginBottom: 40, maxWidth: 680 }}>
                "The future of the web is instant — ideas shipped in seconds, not months."
              </h2>
              <div style={{ display: "flex", gap: 40, flexWrap: "wrap" }}>
                {([["30s", "avg build time"], ["10,000+", "sites shipped"], ["99%", "no-code success"]] as const).map(([num, label]) => (
                  <div key={label}>
                    <div style={{ fontSize: "clamp(1.8rem,3vw,2.8rem)", fontWeight: 900, color: "#fff", letterSpacing: "-0.05em" }}>{num}</div>
                    <div style={{ fontSize: 12, color: "rgba(255,255,255,0.38)", fontWeight: 500, marginTop: 4 }}>{label}</div>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ══ FEATURES ════════════════════════════════════════════════════════════ */}
      <section id="features" style={{ background: "#0D0C14", padding: "clamp(5rem,10vw,9rem) clamp(1.5rem,5vw,4rem)" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <Reveal>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.20em", textTransform: "uppercase", color: "rgba(255,255,255,0.28)", marginBottom: 14 }}>Why Warp</p>
            <h2 style={{ fontSize: "clamp(2.2rem,4vw,3.8rem)", fontWeight: 900, letterSpacing: "-0.045em", color: "#fff", marginBottom: 72, maxWidth: 540, lineHeight: 1.08 }}>
              Everything to ship.<br/>Nothing to learn.
            </h2>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px,1fr))", gap: 3 }}>
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={i * 0.07}>
                <motion.div whileHover={{ y: -5, boxShadow: "0 20px 60px rgba(0,0,0,0.40)" }} transition={{ duration: 0.22 }} style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)", overflow: "hidden", cursor: "default", height: "100%" }}>
                  <div style={{ height: 176, overflow: "hidden", position: "relative" }}>
                    <img src={f.photo} alt={f.title} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", transition: "transform 500ms cubic-bezier(0.22,1,0.36,1)" }} onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.transform = "scale(1.08)")} onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.transform = "scale(1)")} loading="lazy" />
                    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, transparent 35%, rgba(13,12,20,0.65) 100%)" }} />
                    <div style={{ position: "absolute", bottom: 12, left: 16, fontSize: 22 }}>{f.icon}</div>
                  </div>
                  <div style={{ padding: "20px 24px 26px" }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: "#fff", marginBottom: 8, letterSpacing: "-0.025em" }}>{f.title}</h3>
                    <p style={{ fontSize: 13.5, color: "rgba(255,255,255,0.42)", lineHeight: 1.65 }}>{f.desc}</p>
                  </div>
                </motion.div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ══ HOW IT WORKS (alternating photo + text) ═════════════════════════════ */}
      <section id="how-it-works" style={{ background: "#F5F4F0", overflow: "hidden" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "clamp(5rem,10vw,9rem) clamp(1.5rem,5vw,4rem) 3rem" }}>
          <Reveal>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.20em", textTransform: "uppercase", color: "rgba(13,12,20,0.28)", marginBottom: 14 }}>Process</p>
            <h2 style={{ fontSize: "clamp(2.2rem,4vw,3.8rem)", fontWeight: 900, letterSpacing: "-0.045em", color: "#0D0C14", lineHeight: 1.08 }}>
              Idea to live site.<br/>Three steps, under a minute.
            </h2>
          </Reveal>
        </div>

        {HOW_IT_WORKS.map((s, i) => (
          <div key={s.step} style={{ borderTop: "1px solid rgba(0,0,0,0.07)" }}>
            <div style={{ maxWidth: 1200, margin: "0 auto", display: "flex", alignItems: "stretch", flexDirection: i % 2 === 0 ? "row" : "row-reverse" }}>
              <motion.div
                initial={reduced ? { opacity: 0 } : { opacity: 0, x: i % 2 === 0 ? -80 : 80 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                style={{ flex: "0 0 50%" }}
                className="hidden lg:block"
              >
                <ParallaxPhoto src={s.photo} alt={s.title} style={{ height: "clamp(300px,40vw,520px)", width: "100%" }} />
              </motion.div>
              <motion.div
                initial={reduced ? { opacity: 0 } : { opacity: 0, x: i % 2 === 0 ? 80 : -80 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.10 }}
                style={{ flex: "1 1 50%", padding: "clamp(2.5rem,5vw,5.5rem) clamp(2rem,5vw,5rem)", display: "flex", flexDirection: "column", justifyContent: "center" }}
              >
                <div style={{ fontSize: "clamp(6rem,9vw,10rem)", fontWeight: 900, letterSpacing: "-0.07em", color: "rgba(13,12,20,0.05)", lineHeight: 1, marginBottom: 20, userSelect: "none" }}>{s.step}</div>
                <h3 style={{ fontSize: "clamp(1.6rem,2.6vw,2.4rem)", fontWeight: 800, color: "#0D0C14", marginBottom: 18, letterSpacing: "-0.04em" }}>{s.title}</h3>
                <p style={{ fontSize: "clamp(1rem,1.25vw,1.10rem)", color: "rgba(13,12,20,0.50)", lineHeight: 1.78, maxWidth: 420 }}>{s.desc}</p>
              </motion.div>
            </div>
          </div>
        ))}
      </section>

      {/* ══ TESTIMONIALS ════════════════════════════════════════════════════════ */}
      <section style={{ background: "#0D0C14", padding: "clamp(5rem,10vw,9rem) clamp(1.5rem,5vw,4rem)" }}>
        <div style={{ maxWidth: 760, margin: "0 auto", textAlign: "center" }}>
          <Reveal>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.20em", textTransform: "uppercase", color: "rgba(255,255,255,0.28)", marginBottom: 52 }}>What builders say</p>
          </Reveal>
          <AnimatePresence mode="wait">
            <motion.div key={tIdx} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.40 }}>
              <div style={{ display: "flex", justifyContent: "center", gap: 4, marginBottom: 28 }}>
                {Array.from({ length: 5 }).map((_, j) => <Star key={j} style={{ width: 16, height: 16, fill: "#F59E0B", color: "#F59E0B" }} />)}
              </div>
              <blockquote style={{ fontSize: "clamp(1.2rem,2.2vw,1.6rem)", fontWeight: 600, color: "rgba(255,255,255,0.86)", lineHeight: 1.52, letterSpacing: "-0.02em", marginBottom: 36 }}>
                "{TESTIMONIALS[tIdx].quote}"
              </blockquote>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <div style={{ width: 40, height: 40, borderRadius: "50%", background: "linear-gradient(135deg,#4F46E5,#7C3AED)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 700, color: "#fff", marginBottom: 4 }}>
                  {TESTIMONIALS[tIdx].name.charAt(0)}
                </div>
                <span style={{ fontSize: 15, fontWeight: 600, color: "#fff" }}>{TESTIMONIALS[tIdx].name}</span>
                <span style={{ fontSize: 13, color: "rgba(255,255,255,0.36)" }}>{TESTIMONIALS[tIdx].role}</span>
              </div>
            </motion.div>
          </AnimatePresence>
          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 40 }}>
            {TESTIMONIALS.map((_, j) => (
              <button key={j} onClick={() => setTIdx(j)} style={{ width: j === tIdx ? 24 : 6, height: 6, borderRadius: 999, background: j === tIdx ? "#4F46E5" : "rgba(255,255,255,0.16)", border: "none", cursor: "pointer", transition: "all 300ms" }} />
            ))}
          </div>
        </div>
      </section>

      {/* ══ PRICING PREVIEW ═════════════════════════════════════════════════════ */}
      <section id="pricing" style={{ background: "#F5F4F0", padding: "clamp(5rem,10vw,9rem) clamp(1.5rem,5vw,4rem)" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <Reveal>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.20em", textTransform: "uppercase", color: "rgba(13,12,20,0.28)", marginBottom: 14, textAlign: "center" }}>Pricing</p>
            <h2 style={{ fontSize: "clamp(2.2rem,4vw,3.8rem)", fontWeight: 900, letterSpacing: "-0.045em", color: "#0D0C14", textAlign: "center", marginBottom: 16, lineHeight: 1.08 }}>
              Simple, honest pricing.
            </h2>
            <p style={{ fontSize: "clamp(1rem,1.3vw,1.14rem)", color: "rgba(13,12,20,0.48)", textAlign: "center", marginBottom: 64, maxWidth: 480, margin: "0 auto 64px" }}>
              Start free. Upgrade when you need more. Cancel anytime.
            </p>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24, maxWidth: 960, margin: "0 auto" }}>
            {PRICING_TIERS.map((tier, i) => (
              <Reveal key={tier.name} delay={i * 0.08}>
                <motion.div
                  whileHover={{ y: -6, boxShadow: tier.highlight ? "0 24px 70px rgba(79,70,229,0.22)" : "0 20px 60px rgba(0,0,0,0.10)" }}
                  transition={{ duration: 0.22 }}
                  style={{
                    background: tier.highlight ? "#0D0C14" : "#fff",
                    borderRadius: 20,
                    padding: "36px 32px",
                    border: tier.highlight ? "1px solid rgba(79,70,229,0.3)" : "1px solid rgba(0,0,0,0.07)",
                    boxShadow: tier.highlight ? "0 16px 50px rgba(79,70,229,0.15)" : "0 4px 24px rgba(0,0,0,0.05)",
                    position: "relative",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  {tier.highlight && (
                    <div style={{ position: "absolute", top: -13, left: "50%", transform: "translateX(-50%)", background: "linear-gradient(92deg, #4F46E5, #7C3AED)", color: "#fff", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", padding: "5px 16px", borderRadius: 999, whiteSpace: "nowrap" }}>
                      Most popular
                    </div>
                  )}
                  <h3 style={{ fontSize: 18, fontWeight: 800, color: tier.highlight ? "#fff" : "#0D0C14", marginBottom: 6, letterSpacing: "-0.03em" }}>{tier.name}</h3>
                  <p style={{ fontSize: 13, color: tier.highlight ? "rgba(255,255,255,0.45)" : "rgba(13,12,20,0.42)", marginBottom: 24 }}>{tier.desc}</p>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 4, marginBottom: 28 }}>
                    <span style={{ fontSize: "clamp(2.2rem,4vw,3rem)", fontWeight: 900, color: tier.highlight ? "#fff" : "#0D0C14", letterSpacing: "-0.05em" }}>{tier.price}</span>
                    <span style={{ fontSize: 14, color: tier.highlight ? "rgba(255,255,255,0.40)" : "rgba(13,12,20,0.36)" }}>{tier.period}</span>
                  </div>
                  <ul style={{ listStyle: "none", padding: 0, margin: "0 0 32px", flex: 1, display: "flex", flexDirection: "column", gap: 12 }}>
                    {tier.features.map((f) => (
                      <li key={f} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: tier.highlight ? "rgba(255,255,255,0.72)" : "rgba(13,12,20,0.60)" }}>
                        <Check style={{ width: 16, height: 16, flexShrink: 0, color: tier.highlight ? "#818CF8" : "#22C55E" }} />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <Link
                    to="/auth"
                    search={{ redirect: undefined }}
                    style={{
                      display: "block",
                      textAlign: "center",
                      padding: "13px 24px",
                      borderRadius: 999,
                      fontSize: 14,
                      fontWeight: 700,
                      textDecoration: "none",
                      background: tier.highlight ? "linear-gradient(92deg, #4F46E5, #7C3AED)" : "#0D0C14",
                      color: "#F5F4F0",
                      transition: "all 200ms",
                    }}
                  >
                    {tier.cta}
                  </Link>
                </motion.div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={0.3}>
            <p style={{ textAlign: "center", marginTop: 36, fontSize: 13, color: "rgba(13,12,20,0.36)" }}>
              Need something custom? <Link to="/pricing" style={{ color: "#4F46E5", fontWeight: 600, textDecoration: "none" }}>See full pricing details →</Link>
            </p>
          </Reveal>
        </div>
      </section>

      {/* ══ FAQ ═════════════════════════════════════════════════════════════════ */}
      <section id="faq" style={{ background: "#0D0C14", padding: "clamp(5rem,10vw,9rem) clamp(1.5rem,5vw,4rem)" }}>
        <div style={{ maxWidth: 760, margin: "0 auto" }}>
          <Reveal>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.20em", textTransform: "uppercase", color: "rgba(255,255,255,0.28)", marginBottom: 14, textAlign: "center" }}>FAQ</p>
            <h2 style={{ fontSize: "clamp(2.2rem,4vw,3.8rem)", fontWeight: 900, letterSpacing: "-0.045em", color: "#fff", textAlign: "center", marginBottom: 64, lineHeight: 1.08 }}>
              Questions, answered.
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <Accordion type="single" collapsible className="w-full">
              {FAQ_ITEMS.map((item, i) => (
                <AccordionItem key={i} value={`item-${i}`} style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                  <AccordionTrigger style={{ fontSize: "clamp(1rem,1.5vw,1.15rem)", fontWeight: 600, color: "rgba(255,255,255,0.88)", padding: "20px 0", textAlign: "left" }}>
                    {item.q}
                  </AccordionTrigger>
                  <AccordionContent style={{ fontSize: "clamp(0.9rem,1.2vw,1rem)", color: "rgba(255,255,255,0.50)", lineHeight: 1.72, paddingBottom: 20 }}>
                    {item.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
        </div>
      </section>

      {/* ══ FINAL CTA ═══════════════════════════════════════════════════════════ */}
      <section style={{ background: "#F5F4F0", padding: "clamp(6rem,12vw,11rem) clamp(1.5rem,5vw,4rem)" }}>
        <div style={{ maxWidth: 720, margin: "0 auto", textAlign: "center" }}>
          <Reveal>
            <h2 style={{ fontSize: "clamp(2.8rem,6vw,5.5rem)", fontWeight: 900, letterSpacing: "-0.055em", color: "#0D0C14", lineHeight: 1.0, marginBottom: 28 }}>
              Your website,<br />in seconds.
            </h2>
            <p style={{ fontSize: "clamp(1rem,1.3vw,1.14rem)", color: "rgba(13,12,20,0.48)", marginBottom: 44, lineHeight: 1.68 }}>
              No credit card. No coding. Five free builds to start — live in under 30 seconds.
            </p>
            <div style={{ display: "flex", gap: 14, justifyContent: "center", flexWrap: "wrap" }}>
              <MagneticButton>
                <Link to="/auth" search={{ redirect: undefined }} style={{ padding: "17px 40px", borderRadius: 999, fontSize: 16, fontWeight: 800, background: "#0D0C14", color: "#F5F4F0", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 10, boxShadow: "0 8px 36px rgba(0,0,0,0.22)" }}>
                  Start building free <ArrowRight style={{ width: 18, height: 18 }} />
                </Link>
              </MagneticButton>
            </div>
            <p style={{ marginTop: 22, fontSize: 12, color: "rgba(13,12,20,0.30)", letterSpacing: "0.02em" }}>Free to start · No credit card · Live in under 30 seconds</p>
          </Reveal>
        </div>
      </section>

      {/* ── FOOTER ──────────────────────────────────────────────────────────── */}
      <footer style={{ borderTop: "1px solid rgba(0,0,0,0.08)", padding: "48px clamp(1.5rem,5vw,4rem) 28px", background: "#F5F4F0" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          {/* Newsletter band */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 32, paddingBottom: 40, borderBottom: "1px solid rgba(0,0,0,0.08)", marginBottom: 32 }}>
            <div style={{ maxWidth: 420 }}>
              <h3 style={{ fontSize: "clamp(1.4rem,2.5vw,1.8rem)", fontWeight: 800, color: "#0D0C14", marginBottom: 8, letterSpacing: "-0.03em" }}>
                Get build tips in your inbox
              </h3>
              <p style={{ fontSize: 14, color: "rgba(13,12,20,0.48)", lineHeight: 1.6 }}>
                Weekly ideas, new templates, and product updates. No spam, unsubscribe anytime.
              </p>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); const input = (e.currentTarget.elements[0] as HTMLInputElement); if (input?.value.trim()) { toast.success("Subscribed! Check your inbox."); input.value = ""; } }} style={{ display: "flex", gap: 8, flex: "1 1 320px", maxWidth: 420 }}>
              <div style={{ position: "relative", flex: 1 }}>
                <Mail style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", width: 18, height: 18, color: "rgba(13,12,20,0.30)" }} />
                <input
                  type="email"
                  required
                  placeholder="you@example.com"
                  style={{ width: "100%", padding: "14px 16px 14px 44px", borderRadius: 999, border: "1px solid rgba(0,0,0,0.10)", background: "#fff", fontSize: 14, color: "#0D0C14", outline: "none", transition: "border 200ms" }}
                  onFocus={(e) => (e.currentTarget.style.borderColor = "#4F46E5")}
                  onBlur={(e) => (e.currentTarget.style.borderColor = "rgba(0,0,0,0.10)")}
                />
              </div>
              <button type="submit" style={{ padding: "14px 28px", borderRadius: 999, fontSize: 14, fontWeight: 700, background: "#0D0C14", color: "#F5F4F0", border: "none", cursor: "pointer", whiteSpace: "nowrap", transition: "all 200ms" }}
                onMouseEnter={(e) => (e.currentTarget.style.transform = "scale(1.02)")}
                onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}>
                Subscribe
              </button>
            </form>
          </div>

          {/* Footer links */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
            <WarpWordmark />
            <p style={{ fontSize: 13, color: "rgba(13,12,20,0.34)" }}>© {new Date().getFullYear()} Warp · AI website builder</p>
            <div style={{ display: "flex", gap: 20, fontSize: 13, color: "rgba(13,12,20,0.42)" }}>
              <Link to="/auth" search={{ redirect: undefined }} style={{ color: "inherit", textDecoration: "none" }}>Sign in</Link>
              <Link to="/auth" search={{ redirect: undefined }} style={{ color: "inherit", textDecoration: "none" }}>Sign up free</Link>
              <Link to="/pricing" style={{ color: "inherit", textDecoration: "none" }}>Pricing</Link>
              <a href="#faq" style={{ color: "inherit", textDecoration: "none" }}>FAQ</a>
              <a href="#features" style={{ color: "inherit", textDecoration: "none" }}>Features</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

function CtaBox({ onSubmit }: { onSubmit: (v: string) => void }) {
  const [v, setV] = useState("");
  const [focused, setFocused] = useState(false);
  return (
    <motion.div
      animate={{ boxShadow: focused ? "0 0 0 2.5px rgba(99,102,241,0.4), 0 8px 48px rgba(99,102,241,0.12)" : "0 4px 32px rgba(0,0,0,0.08), 0 0 0 1px rgba(0,0,0,0.06)" }}
      transition={{ duration: 0.18 }}
      className="overflow-hidden rounded-3xl bg-white"
    >
      <div className="flex items-end gap-3 px-5 py-4">
        <textarea value={v} onChange={(e) => setV(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (v.trim()) onSubmit(v); } }}
          rows={2} placeholder="Describe what you want to build…"
          className="max-h-[160px] min-h-[3rem] w-full resize-none bg-transparent text-[16px] text-gray-800 outline-none placeholder:text-gray-400"
        />
        <button onClick={() => { if (v.trim()) onSubmit(v); }} disabled={!v.trim()}
          className="mb-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-cosmic text-white shadow-lg transition-all hover:scale-105 disabled:opacity-30"
          aria-label="Build"><ArrowUp className="h-5 w-5" /></button>
      </div>
    </motion.div>
  );
}

// ─── AUTHENTICATED HOME ───────────────────────────────────────────────────────

function AuthenticatedHome() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const ensure = useEnsureSetup();
  const create = useServerFn(createProject);
  const analyze = useServerFn(analyzePrompt);
  const { data: me } = useMe(!!user);
  const projectsQ = useQuery({ queryKey: ["projects"], queryFn: () => listProjects(), enabled: !!user });

  const [prompt, setPrompt]         = useState("");
  const [focused, setFocused]       = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [analyzing, setAnalyzing]   = useState(false);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [pluginsOpen, setPluginsOpen] = useState(false);
  const [modelOpen, setModelOpen]   = useState(false);
  const [selectedModel, setSelectedModel] = useState<AIModel>("gpt-4o-mini");
  const [clarifying, setClarifying] = useState<ClarifyState | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const taRef   = useRef<HTMLTextAreaElement>(null);
  const redeemReferral = useRedeemReferral();
  const { connected, toggle, connectedList } = useConnectedPlugins();
  const credits = me?.credits?.balance ?? null;
  const currentModel = MODEL_OPTIONS.find((m) => m.id === selectedModel) ?? MODEL_OPTIONS[0];
  const busy = submitting || analyzing;

  useEffect(() => {
    const stored = localStorage.getItem("cosmic_model") as AIModel | null;
    if (stored && MODEL_OPTIONS.some((m) => m.id === stored)) setSelectedModel(stored);
    const saved = localStorage.getItem("warp_pending_prompt");
    if (saved) { setPrompt(saved); localStorage.removeItem("warp_pending_prompt"); }
  }, []);

  useEffect(() => {
    if (!user) return;
    (async () => {
      await ensure().catch(() => {});
      try {
        const code = localStorage.getItem("cosmic_ref_code");
        if (code) {
          const res = await redeemReferral(code);
          localStorage.removeItem("cosmic_ref_code");
          if (res.ok) toast.success(`+${res.bonus} credits from referral!`);
        }
      } catch { /* ignore */ }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    const ta = taRef.current;
    if (ta) { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 200) + "px"; }
  }, [prompt]);

  function selectModel(id: AIModel) { setSelectedModel(id); localStorage.setItem("cosmic_model", id); setModelOpen(false); }

  function buildResolvedPrompt(raw: string) {
    let resolved = raw;
    for (const p of PLUGINS) {
      const re = new RegExp(`@${p.name}\\b`, "gi");
      if (re.test(resolved)) resolved = resolved.replace(re, `${p.name} (${p.promptHint})`);
    }
    const ctx = getConnectedPromptContext(connected);
    const att = attachments.length ? `[Attachments: ${attachments.join(", ")}]` : "";
    return [resolved, att, ctx].filter(Boolean).join("\n\n");
  }

  async function navigateToWorkspace(fullPrompt: string) {
    setSubmitting(true);
    try {
      const project = await create({ data: { prompt: fullPrompt } });
      navigate({ to: "/workspace/$projectId", params: { projectId: project.id }, search: { fresh: true } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start project");
      setSubmitting(false);
    }
  }

  const submit = useCallback(async (text?: string) => {
    const value = (text ?? prompt).trim();
    if (!value || busy) return;
    setClarifying(null);
    setAnalyzing(true);
    try {
      const res = await analyze({ data: { prompt: value, model: selectedModel } });
      queryClient.invalidateQueries({ queryKey: ["me"] });
      const spent = (res.submitCost ?? 0) + (res.analysisCost ?? 0);
      if (spent > 0) toast.success(`−${spent} credits (submit + analysis)`);
      if (res.needsClarification && res.questions.length > 0) {
        setClarifying({ intro: res.intro, questions: res.questions, answers: res.questions.map(() => null), pendingPrompt: value });
        setAnalyzing(false);
        return;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.startsWith("INSUFFICIENT_CREDITS")) {
        const [, need, have] = msg.split(":");
        setAnalyzing(false);
        toast.error(`Not enough credits — need ${need}, you have ${have}.`);
        return;
      }
    }
    setAnalyzing(false);
    await navigateToWorkspace(buildResolvedPrompt(value));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, busy, selectedModel, connected, attachments]);

  function selectAnswer(qi: number, opt: string) {
    if (!clarifying) return;
    setClarifying({ ...clarifying, answers: clarifying.answers.map((a, i) => i === qi ? opt : a) });
  }
  function autoAnswer() {
    if (!clarifying) return;
    setClarifying({ ...clarifying, answers: clarifying.questions.map((q) => q.options[q.suggested]) });
  }
  async function buildWithAnswers() {
    if (!clarifying) return;
    const answers = clarifying.questions.map((q, i) => ({ q: q.question, a: clarifying.answers[i] ?? q.options[q.suggested] }));
    const ctx = answers.map((x) => `- ${x.q}: ${x.a}`).join("\n");
    const full = buildResolvedPrompt(`${clarifying.pendingPrompt}\n\nUser preferences:\n${ctx}`);
    setClarifying(null);
    await navigateToWorkspace(full);
  }
  function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length) { setAttachments((p) => [...p, ...files.map((f) => f.name)].slice(0, 5)); toast.success(`${files.length} file(s) attached`); }
    e.target.value = "";
  }

  return (
    <div className="relative min-h-screen" style={{ zIndex: 1 }}>
      <SummerLightningBackground />
      <header className="fixed top-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 items-center justify-between gap-4 rounded-full border border-white/10 bg-white/8 px-5 py-2.5 shadow-lg shadow-black/20 backdrop-blur-xl">
        <Link to="/"><CosmicWordmark /></Link>
        <nav className="hidden items-center gap-1 sm:flex">
          <Link to="/pricing" className="rounded-full px-3 py-1.5 text-sm text-white/60 transition-colors hover:bg-white/10 hover:text-white">Pricing</Link>
          <Link to="/showcase" className="rounded-full px-3 py-1.5 text-sm text-white/60 transition-colors hover:bg-white/10 hover:text-white">Showcase</Link>
          <button onClick={() => setPluginsOpen(true)} className="rounded-full px-3 py-1.5 text-sm text-white/60 transition-colors hover:bg-white/10 hover:text-white">Plugins</button>
        </nav>
        <div className="flex items-center gap-2">
          {credits !== null && (
            <span className="flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              <Zap className="h-3 w-3" /> {credits}
            </span>
          )}
          <UserMenu />
        </div>
      </header>
      <PluginsDialog open={pluginsOpen} onOpenChange={setPluginsOpen} connected={connected} onToggle={toggle} />
      <main id="main-content" className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-4 pb-20 pt-24">
        <motion.div initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="w-full text-center">
          <h1 className="mb-4 font-display text-[clamp(3.2rem,11vw,7.5rem)] font-700 leading-none tracking-tight text-gradient-cosmic drop-shadow-[0_2px_24px_rgba(140,90,255,0.25)]">Warp</h1>
          <p className="mx-auto mb-10 max-w-lg text-balance text-lg leading-relaxed text-white/55">Warp your idea into a website — in seconds.</p>
          <motion.div animate={{ boxShadow: focused ? "0 0 0 2px rgba(120,80,255,0.45), 0 8px 50px rgba(120,80,255,0.18)" : "0 0 0 1px rgba(255,255,255,0.08), 0 8px 40px rgba(0,0,0,0.35)" }} transition={{ duration: 0.2 }} className="overflow-hidden rounded-3xl border border-white/10 bg-white/6 backdrop-blur-2xl" style={{ backgroundColor: "rgba(255,255,255,0.06)" }}>
            {connectedList.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-4 pt-3">
                {connectedList.map((p) => { const Icon = p.icon; return (
                  <span key={p.id} className="flex items-center gap-1 rounded-full bg-white/15 pl-2 pr-1.5 py-0.5 text-[11px] text-white/80">
                    <Icon className="h-3 w-3" />{p.name}
                    <button onClick={() => toggle(p.id)} className="ml-0.5 rounded-full p-0.5 hover:bg-white/20"><X className="h-2.5 w-2.5" /></button>
                  </span>
                ); })}
              </div>
            )}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-4 pt-2">
                {attachments.map((a, i) => (
                  <span key={i} className="flex items-center gap-1 rounded-md bg-white/15 px-2 py-1 text-xs text-white/80">
                    {a}<button onClick={() => setAttachments((p) => p.filter((_, idx) => idx !== i))}><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-end gap-3 px-4 py-3">
              <div className="relative flex-1 py-1">
                <AnimatedPlaceholder visible={!prompt && !focused} dark />
                <AtMentionTextarea textareaRef={taRef} value={prompt} onChange={setPrompt} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
                  rows={1} placeholder="" className="max-h-[200px] min-h-[1.5rem] w-full resize-none bg-transparent text-[16px] text-white/90 outline-none placeholder:text-white/40" options={MENTION_OPTIONS} />
              </div>
              <button onClick={() => submit()} disabled={!prompt.trim() || busy} className="mb-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-cosmic text-white shadow-lg transition-all hover:scale-105 hover:opacity-90 disabled:scale-100 disabled:opacity-30" aria-label="Build">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
              </button>
            </div>
            <div className="flex items-center gap-1 border-t border-white/10 px-3 py-2">
              <input ref={fileRef} type="file" multiple accept="image/*,.pdf,.txt,.md" className="hidden" onChange={onFiles} />
              <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-white/45 transition-colors hover:bg-white/10 hover:text-white/80" aria-label="Attach"><Plus className="h-3.5 w-3.5" /> Attach</button>
              <button onClick={() => setPluginsOpen(true)} className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-white/45 transition-colors hover:bg-white/10 hover:text-white/80">
                Plugins {connectedList.length > 0 && <span className="rounded-full bg-primary/20 px-1 text-[9px] text-primary">{connectedList.length}</span>}
              </button>
              <div className="ml-auto relative">
                <button onClick={() => setModelOpen((o) => !o)} className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-white/45 transition-colors hover:bg-white/10 hover:text-white/80">
                  {currentModel.label} <ChevronDown className="h-3 w-3" />
                </button>
                <AnimatePresence>
                  {modelOpen && (
                    <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }} transition={{ duration: 0.14 }} className="absolute bottom-full right-0 mb-1.5 z-50 w-48 rounded-2xl border border-white/10 bg-[#0F0F18] p-1.5 shadow-xl">
                      {MODEL_OPTIONS.map((m) => (
                        <button key={m.id} onClick={() => selectModel(m.id)} className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/8 ${selectedModel === m.id ? "text-white" : "text-white/55"}`}>
                          <div><div className="text-sm font-medium">{m.label}</div><div className="text-[11px] text-white/40">{m.sub}</div></div>
                          {selectedModel === m.id && <div className="h-1.5 w-1.5 rounded-full bg-primary" />}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
          <AnimatePresence>
            {clarifying && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25 }} className="mt-3 rounded-3xl border border-white/10 bg-[#0F0F18]/90 p-5 text-left shadow-sm backdrop-blur-2xl">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <p className="text-sm leading-relaxed text-white/65">{clarifying.intro}</p>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={autoAnswer} className="flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/25"><Wand2 className="h-3.5 w-3.5" /> Auto-answer</button>
                    <button onClick={() => setClarifying(null)} className="grid h-7 w-7 place-items-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-white"><X className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
                <div className="space-y-4">
                  {clarifying.questions.map((q, qi) => (
                    <div key={qi}>
                      <p className="mb-2 text-sm font-medium text-white/90">{q.question}</p>
                      <div className="flex flex-wrap gap-2">
                        {q.options.map((opt, oi) => {
                          const selected = clarifying.answers[qi] === opt;
                          const suggested = oi === q.suggested && clarifying.answers[qi] === null;
                          return (
                            <button key={oi} onClick={() => selectAnswer(qi, opt)} className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-all ${selected ? "border-primary/40 bg-primary/15 text-primary" : suggested ? "border-white/15 bg-white/8 text-white/80" : "border-white/10 bg-transparent text-white/55 hover:border-white/20 hover:text-white"}`}>
                              {selected && <Check className="h-3 w-3 shrink-0 text-primary" />}{opt}
                              {suggested && !selected && <span className="rounded-full bg-white/10 px-1.5 text-[9px] text-white/50">suggested</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex items-center justify-between">
                  <p className="text-xs text-white/40">{clarifying.answers.every((a) => a !== null) ? "All answered — ready!" : `${clarifying.answers.filter((a) => a !== null).length} / ${clarifying.questions.length} answered`}</p>
                  <button onClick={buildWithAnswers} disabled={submitting} className="flex items-center gap-2 rounded-full bg-gradient-cosmic px-5 py-2 text-sm font-semibold text-white transition-all hover:scale-105 hover:shadow-lg disabled:scale-100 disabled:opacity-50">
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}Build Now
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {!clarifying && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="mt-5 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => { setPrompt(s); submit(s); }} disabled={busy} className="rounded-full border border-white/10 bg-white/6 px-4 py-1.5 text-sm text-white/60 shadow-sm backdrop-blur transition-colors hover:border-white/18 hover:bg-white/10 hover:text-white disabled:opacity-40">{s}</button>
              ))}
            </motion.div>
          )}
          {!clarifying && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }} className="mt-6 flex justify-center">
              <Link to="/agent" className="group flex items-center gap-2 rounded-full border border-primary/25 bg-white/6 px-4 py-2 text-sm font-medium text-white/80 shadow-sm backdrop-blur transition-all hover:border-primary/40 hover:bg-white/10 hover:shadow-md">
                <Bot className="h-4 w-4 text-primary" />Create your automation with Superagent
                <span className="rounded-full bg-gradient-cosmic px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">New</span>
                <ArrowRight className="h-3.5 w-3.5 text-primary transition-transform group-hover:translate-x-0.5" />
              </Link>
            </motion.div>
          )}
        </motion.div>
        {projectsQ.data && projectsQ.data.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.3 }} className="mt-16 w-full">
            <div className="mb-4 flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-widest text-white/45">Recent</p>
              <Link to="/showcase" className="flex items-center gap-1 text-xs text-white/45 transition-colors hover:text-white">Showcase <ExternalLink className="h-3 w-3" /></Link>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {projectsQ.data.slice(0, 6).map((p) => (
                <Link key={p.id} to="/workspace/$projectId" params={{ projectId: p.id }} search={{}} className="group rounded-2xl border border-white/8 bg-white/6 p-4 shadow-sm backdrop-blur-md transition-all hover:border-white/14 hover:bg-white/10 hover:shadow-md" style={{ backgroundColor: "rgba(255,255,255,0.06)" }}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-semibold text-white/90">{p.name}</h3>
                    {p.published ? <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400 border border-emerald-500/20"><Globe className="h-2.5 w-2.5" />Live</span>
                      : <span className="shrink-0 rounded-full bg-white/8 px-2 py-0.5 text-[10px] capitalize text-white/50">{p.status}</span>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-white/45">{p.prompt || "No description"}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[11px] text-white/35">@{me?.profile?.display_name ?? "you"}</span>
                    <span className="flex items-center gap-1 text-xs text-primary opacity-0 transition-opacity group-hover:opacity-100">Open <ArrowRight className="h-3 w-3" /></span>
                  </div>
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </main>
    </div>
  );
}

// ─── ENTRY ────────────────────────────────────────────────────────────────────

function HomePage() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: "#06060F" }}>
        <Loader2 className="h-8 w-8 animate-spin text-white/30" />
      </div>
    );
  }
  if (user) return <AuthenticatedHome />;
  return <PublicLanding user={null} loading={false} />;
}
