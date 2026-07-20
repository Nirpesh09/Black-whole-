import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence, useInView, useMotionValue, useTransform, useSpring } from "framer-motion";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp, Plus, Loader2, X, Globe, ArrowRight,
  Wand2, Check, Zap, ChevronDown, ExternalLink, Bot,
  Star, Play, ChevronRight, Sparkles,
} from "lucide-react";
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

const TESTIMONIALS = [
  { name: "Sarah K.",  role: "Freelance Designer",  quote: "Built my entire agency portfolio in under 3 minutes. Clients can't believe how fast I deliver now." },
  { name: "Marcus T.", role: "SaaS Founder",         quote: "Warp replaced a $5k/month dev retainer for our marketing site. Every iteration ships in seconds." },
  { name: "Priya M.",  role: "Content Creator",      quote: "Zero coding experience. Now I have a beautiful blog I actually own and can update anytime." },
  { name: "James O.",  role: "Product Manager",      quote: "What used to take a sprint now takes an afternoon. Rapid prototype validation is game-changing." },
  { name: "Amelia R.", role: "Small Business Owner", quote: "My coffee shop site gets compliments every week. Nobody believes I built it myself in one sitting." },
];

const HOW_IT_WORKS = [
  { step: "01", title: "Describe",  desc: "Tell Warp what you want — in plain English. One sentence or a full brief, it handles both." },
  { step: "02", title: "Generate", desc: "Warp builds a complete, working website in under 30 seconds. Every page, ready to preview live." },
  { step: "03", title: "Publish",  desc: "Click publish. Your site goes live instantly on a custom URL — shareable, editable, yours forever." },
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

// ─── Lightning bolt background (authenticated) ─────────────────────────────────

type Branch = { id: number; d: string; delay: number; dur: number; strokeW: number; color: string };

function generateBranches(): Branch[] {
  // Random seed per page-load — every refresh gives a fresh bolt pattern
  const rnd = (min: number, max: number) => min + Math.random() * (max - min);
  const colors = ["#FFE566", "#FFF176", "#93C5FD", "#C4B5FD", "#FFFFFF"];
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

function LightningBackground() {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const branches = useState<Branch[]>(() => generateBranches())[0];

  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none" style={{ zIndex: 0, background: "#06060F" }}>

      {/* Dark mesh + grid */}
      <div style={{ position: "absolute", inset: 0, backgroundImage: "linear-gradient(rgba(255,255,255,0.018) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.018) 1px, transparent 1px)", backgroundSize: "72px 72px" }} />
      <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.06) 1px, transparent 1px)", backgroundSize: "36px 36px", backgroundPosition: "18px 18px" }} />

      {/* Deep indigo ambient glow behind bolt */}
      <div className="animate-bolt-glow" style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "70vw", height: "120vh", background: "radial-gradient(ellipse, rgba(99,102,241,0.22) 0%, rgba(124,58,237,0.10) 40%, transparent 70%)", filter: "blur(60px)" }} />

      {/* ── MAIN LIGHTNING BOLT SVG ── */}
      <div
        className="animate-bolt-flicker"
        style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: "min(55vw, 480px)", height: "min(90vh, 800px)" }}
      >
        <svg viewBox="0 0 300 580" width="100%" height="100%" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <filter id="bolt-glow" x="-80%" y="-30%" width="260%" height="160%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="14" result="blur1" />
              <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur2" />
              <feMerge>
                <feMergeNode in="blur1" />
                <feMergeNode in="blur2" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="arc-glow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="bolt-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"   stopColor="#FFE566" />
              <stop offset="35%"  stopColor="#FFF9C4" />
              <stop offset="70%"  stopColor="#FFE566" />
              <stop offset="100%" stopColor="#FFA500" />
            </linearGradient>
            <linearGradient id="bolt-outer" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"   stopColor="#7C3AED" />
              <stop offset="50%"  stopColor="#6366F1" />
              <stop offset="100%" stopColor="#4F46E5" />
            </linearGradient>
          </defs>

          {/* Outer purple halo bolt (wider, more blur) */}
          <path
            d="M 210,0 L 85,265 L 165,265 L 55,580 L 235,290 L 145,290 L 235,0 Z"
            fill="url(#bolt-outer)"
            filter="url(#bolt-glow)"
            opacity="0.55"
          />

          {/* Core bright yellow bolt */}
          <path
            d="M 200,8 L 92,258 L 158,258 L 65,568 L 228,282 L 148,282 L 228,8 Z"
            fill="url(#bolt-grad)"
            filter="url(#bolt-glow)"
            opacity="0.90"
          />

          {/* Hot white core highlight */}
          <path
            d="M 185,30 L 110,240 L 155,240 L 95,490 L 210,268 L 158,268 L 215,30 Z"
            fill="rgba(255,255,255,0.55)"
            opacity="0.7"
          />

          {/* Random branches */}
          {branches.map((b) => (
            <path
              key={b.id}
              d={b.d}
              stroke={b.color}
              strokeWidth={b.strokeW}
              strokeLinecap="round"
              fill="none"
              filter="url(#arc-glow)"
              style={{
                strokeDasharray: 400,
                animation: `arc-flash ${b.dur}s ease-in-out ${b.delay}s infinite`,
              }}
            />
          ))}
        </svg>
      </div>

      {/* Electric pulse rings */}
      {[0, 0.8, 1.6].map((delay) => (
        <div
          key={delay}
          style={{
            position: "absolute",
            top: "50%", left: "50%",
            width: "180px", height: "500px",
            borderRadius: "50%",
            border: "1.5px solid rgba(255,220,50,0.25)",
            transformOrigin: "top left",
            animation: `electric-ring 2.4s ease-out ${delay}s infinite`,
          }}
        />
      ))}

      {/* Vignette edges */}
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 50%, transparent 30%, rgba(6,6,15,0.82) 100%)" }} />
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "30vh", background: "linear-gradient(to bottom, transparent, #06060F)" }} />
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

// ─── PUBLIC LANDING (rocket.new style) ────────────────────────────────────────

const FEATURES = [
  { icon: "⚡", title: "Build in seconds", desc: "Describe any website in plain English. Warp generates a complete, working site in under 30 seconds." },
  { icon: "✦", title: "Fully editable", desc: "Every page, component, and style is yours to tweak. No locked templates, no vendor lock-in." },
  { icon: "🌐", title: "Instant publishing", desc: "One click and your site goes live on a custom URL — shareable, SEO-ready, and always fast." },
  { icon: "🔌", title: "Plugin ecosystem", desc: "Connect analytics, forms, payments, and more with built-in plugins that drop right into your build." },
  { icon: "🎨", title: "AI design system", desc: "Warp picks fonts, palettes, and layouts that match your brand — then lets you override everything." },
  { icon: "📱", title: "Mobile-first always", desc: "Every site is responsive by default. Looks great on any screen without extra work." },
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
    <div style={{ background: "#F7F6F2", color: "#111010", fontFamily: "var(--font-sans)" }}>
      <AuthModal open={authOpen} prompt={prompt} onClose={() => setAuthOpen(false)} />

      {/* ── NAV ─────────────────────────────────────────────────────────── */}
      <header
        style={{
          position: "fixed", top: 0, left: 0, right: 0, zIndex: 50,
          background: scrolled ? "rgba(247,246,242,0.95)" : "transparent",
          borderBottom: scrolled ? "1px solid rgba(0,0,0,0.08)" : "none",
          backdropFilter: scrolled ? "blur(12px)" : "none",
          transition: "all 200ms ease",
          padding: "0 clamp(1.5rem, 5vw, 4rem)",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          height: 64,
        }}
      >
        <Link to="/"><WarpWordmark /></Link>
        <nav style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {[{ href: "#features", label: "Features" }, { href: "#how-it-works", label: "How it works" }].map((item) => (
            <a key={item.label} href={item.href}
              style={{ padding: "8px 14px", borderRadius: 999, fontSize: 14, color: "rgba(17,16,16,0.60)", textDecoration: "none", transition: "color 150ms" }}
              onMouseEnter={(e) => (e.currentTarget.style.color = "#111010")}
              onMouseLeave={(e) => (e.currentTarget.style.color = "rgba(17,16,16,0.60)")}
            >
              {item.label}
            </a>
          ))}
          <Link to="/pricing"
            style={{ padding: "8px 14px", borderRadius: 999, fontSize: 14, color: "rgba(17,16,16,0.60)", textDecoration: "none", transition: "color 150ms" }}
          >Pricing</Link>
        </nav>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {loading ? null : user ? <UserMenu /> : (
            <>
              <Link to="/auth" search={{ redirect: undefined }}
                style={{ padding: "8px 16px", borderRadius: 999, fontSize: 14, fontWeight: 500, color: "rgba(17,16,16,0.65)", textDecoration: "none" }}>
                Sign in
              </Link>
              <Link to="/auth" search={{ redirect: undefined }}
                style={{ padding: "9px 20px", borderRadius: 999, fontSize: 14, fontWeight: 600, background: "#111010", color: "#F7F6F2", textDecoration: "none", transition: "opacity 150ms" }}
                onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.opacity = "0.85")}
                onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.opacity = "1")}
              >
                Get started free
              </Link>
            </>
          )}
        </div>
      </header>

      {/* ══ HERO ═══════════════════════════════════════════════════════════ */}
      <section style={{ minHeight: "100svh", display: "flex", flexDirection: "column", padding: "80px clamp(1.5rem,5vw,4rem) 0", position: "relative", overflow: "hidden", background: "#F7F6F2" }}>
        {/* Hero abstract gradient blob */}
        <div style={{ position: "absolute", top: "-10%", right: "-5%", width: "55%", height: "130%", background: "radial-gradient(ellipse at 60% 40%, rgba(99,102,241,0.10) 0%, rgba(124,58,237,0.06) 40%, transparent 70%)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", bottom: "0", left: "0", right: "0", height: "1px", background: "rgba(0,0,0,0.08)" }} />

        <div style={{ flex: 1, display: "flex", alignItems: "center", maxWidth: 1200, margin: "0 auto", width: "100%", gap: 60, paddingBottom: 80 }}>
          {/* LEFT — copy */}
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            style={{ flex: "1 1 540px", maxWidth: 620 }}
          >
            {/* Stats pill */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 28, fontSize: 13, color: "rgba(17,16,16,0.55)", fontWeight: 500 }}
            >
              <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: "#22C55E" }} />
              <CountUp target={10000} suffix="+" /> builders have shipped with Warp
            </motion.div>

            <h1 style={{ fontSize: "clamp(3rem,6vw,5.5rem)", fontWeight: 800, lineHeight: 1.02, letterSpacing: "-0.04em", color: "#0C0B0B", marginBottom: 28 }}>
              <motion.span
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, ease: [0.22,1,0.36,1], delay: 0.05 }}
                style={{ display: "block" }}
              >
                Most AI tools help
              </motion.span>
              <motion.span
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, ease: [0.22,1,0.36,1], delay: 0.18 }}
                style={{ display: "block" }}
              >
                you build faster.
              </motion.span>
              <motion.span
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, ease: [0.22,1,0.36,1], delay: 0.31 }}
                style={{ display: "block", color: "#4F46E5" }}
              >
                Warp builds it for you.
              </motion.span>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.45 }}
              style={{ fontSize: "clamp(1rem,1.3vw,1.15rem)", lineHeight: 1.65, color: "rgba(17,16,16,0.55)", marginBottom: 40, maxWidth: 480 }}
            >
              Describe any website in plain English. Warp generates a fully working, editable, publishable site in under 30 seconds — no code, no templates.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.58 }}
              style={{ display: "flex", gap: 12, flexWrap: "wrap" }}
            >
              <Link to="/auth" search={{ redirect: undefined }}
                style={{ padding: "14px 28px", borderRadius: 999, fontSize: 15, fontWeight: 700, background: "#111010", color: "#F7F6F2", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 8, transition: "transform 150ms, box-shadow 150ms", boxShadow: "0 4px 20px rgba(0,0,0,0.18)" }}
                onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.transform = "translateY(-1px)"; el.style.boxShadow = "0 8px 28px rgba(0,0,0,0.25)"; }}
                onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = "0 4px 20px rgba(0,0,0,0.18)"; }}
              >
                Start free <ArrowRight style={{ width: 16, height: 16 }} />
              </Link>
              <a href="#how-it-works"
                style={{ padding: "14px 28px", borderRadius: 999, fontSize: 15, fontWeight: 600, background: "transparent", color: "#111010", textDecoration: "none", border: "1.5px solid rgba(17,16,16,0.18)", display: "inline-flex", alignItems: "center", gap: 8, transition: "border-color 150ms" }}
                onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "rgba(17,16,16,0.45)")}
                onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "rgba(17,16,16,0.18)")}
              >
                <Play style={{ width: 14, height: 14, fill: "#111010" }} /> See it in action
              </a>
            </motion.div>
          </motion.div>

          {/* RIGHT — visual mockup */}
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
            style={{ flex: "1 1 420px", maxWidth: 520, display: "none" }}
            className="lg:block"
          >
            <div style={{ borderRadius: 24, overflow: "hidden", border: "1px solid rgba(0,0,0,0.09)", boxShadow: "0 32px 80px rgba(0,0,0,0.12), 0 8px 20px rgba(0,0,0,0.06)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", background: "#F5F5F3", borderBottom: "1px solid rgba(0,0,0,0.07)" }}>
                <div style={{ display: "flex", gap: 5 }}>
                  {["#FF5F57","#FEBC2E","#28C840"].map((c) => <div key={c} style={{ width: 10, height: 10, borderRadius: "50%", background: c }} />)}
                </div>
                <div style={{ flex: 1, height: 22, background: "#EBEBEA", borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ fontSize: 10, color: "rgba(0,0,0,0.4)" }}>my-portfolio.warp.app</span>
                </div>
              </div>
              <div style={{ background: "linear-gradient(160deg,#0C0B1A 0%,#1A0A2E 60%,#0A1628 100%)", padding: "32px 24px 24px", minHeight: 320 }}>
                <div style={{ marginBottom: 20 }}>
                  <div style={{ width: 48, height: 48, borderRadius: 12, background: "linear-gradient(135deg,#6366F1,#8B5CF6)", marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Sparkles style={{ width: 22, height: 22, color: "#fff" }} />
                  </div>
                  <div style={{ height: 18, width: "55%", background: "rgba(255,255,255,0.85)", borderRadius: 4, marginBottom: 10 }} />
                  <div style={{ height: 10, width: "80%", background: "rgba(255,255,255,0.22)", borderRadius: 3, marginBottom: 6 }} />
                  <div style={{ height: 10, width: "65%", background: "rgba(255,255,255,0.22)", borderRadius: 3 }} />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 20 }}>
                  {["#6366F1","#8B5CF6","#EC4899"].map((c, i) => (
                    <div key={i} style={{ height: 72, borderRadius: 12, background: `${c}22`, border: `1px solid ${c}44` }} />
                  ))}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <div style={{ padding: "10px 20px", borderRadius: 999, background: "#6366F1", fontSize: 11, color: "#fff", fontWeight: 600 }}>View work</div>
                  <div style={{ padding: "10px 20px", borderRadius: 999, background: "rgba(255,255,255,0.10)", fontSize: 11, color: "rgba(255,255,255,0.7)", fontWeight: 500 }}>Contact</div>
                </div>
              </div>
              <div style={{ background: "#F7F6F2", padding: "12px 16px", borderTop: "1px solid rgba(0,0,0,0.07)", display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#22C55E" }} />
                <span style={{ fontSize: 11, color: "rgba(0,0,0,0.45)", fontWeight: 500 }}>Built with Warp in 18 seconds</span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ══ LOGO MARQUEE ═══════════════════════════════════════════════════ */}
      <section style={{ background: "#EFEDE8", borderTop: "1px solid rgba(0,0,0,0.07)", borderBottom: "1px solid rgba(0,0,0,0.07)", padding: "20px 0" }}>
        <p style={{ textAlign: "center", fontSize: 11, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: "rgba(17,16,16,0.35)", marginBottom: 14 }}>
          Trusted by builders at
        </p>
        <div className="w-full overflow-hidden" style={{ maskImage: "linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)", WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)" }}>
          <div className="flex w-max animate-marquee-x">
            {LOGOS_ROW.map((name, i) => (
              <div key={i} style={{ padding: "0 36px", fontSize: 14, fontWeight: 700, color: "rgba(17,16,16,0.28)", letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>{name}</div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ FEATURES ═══════════════════════════════════════════════════════ */}
      <section id="features" style={{ background: "#111010", padding: "clamp(5rem,10vw,9rem) clamp(1.5rem,5vw,4rem)" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <Reveal>
            <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(255,255,255,0.35)", marginBottom: 16 }}>Why Warp</p>
            <h2 style={{ fontSize: "clamp(2rem,4vw,3.5rem)", fontWeight: 800, letterSpacing: "-0.04em", color: "#fff", marginBottom: 64, maxWidth: 560, lineHeight: 1.1 }}>
              Everything you need.<br />Nothing you don't.
            </h2>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px,1fr))", gap: 2 }}>
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={i * 0.07}>
                <div
                  style={{ padding: "32px 28px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)", transition: "background 200ms" }}
                  onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.07)")}
                  onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.04)")}
                >
                  <div style={{ fontSize: 28, marginBottom: 16 }}>{f.icon}</div>
                  <h3 style={{ fontSize: 17, fontWeight: 700, color: "#fff", marginBottom: 10, letterSpacing: "-0.02em" }}>{f.title}</h3>
                  <p style={{ fontSize: 14, color: "rgba(255,255,255,0.45)", lineHeight: 1.6 }}>{f.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ══ HOW IT WORKS ════════════════════════════════════════════════════ */}
      <section id="how-it-works" style={{ background: "#F7F6F2", padding: "clamp(5rem,10vw,9rem) clamp(1.5rem,5vw,4rem)" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <Reveal>
            <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(17,16,16,0.35)", marginBottom: 16 }}>Process</p>
            <h2 style={{ fontSize: "clamp(2rem,4vw,3.5rem)", fontWeight: 800, letterSpacing: "-0.04em", color: "#0C0B0B", marginBottom: 72, lineHeight: 1.1 }}>
              From idea to live site<br />in three steps.
            </h2>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px,1fr))", gap: 40 }}>
            {HOW_IT_WORKS.map((s, i) => (
              <Reveal key={s.step} delay={i * 0.12}>
                <div>
                  <div style={{ fontSize: 56, fontWeight: 900, letterSpacing: "-0.06em", color: "rgba(17,16,16,0.08)", lineHeight: 1, marginBottom: 16 }}>{s.step}</div>
                  <h3 style={{ fontSize: 20, fontWeight: 700, color: "#0C0B0B", marginBottom: 10, letterSpacing: "-0.03em" }}>{s.title}</h3>
                  <p style={{ fontSize: 15, color: "rgba(17,16,16,0.50)", lineHeight: 1.6 }}>{s.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ══ TESTIMONIALS ════════════════════════════════════════════════════ */}
      <section style={{ background: "#0C0B0B", padding: "clamp(5rem,10vw,9rem) clamp(1.5rem,5vw,4rem)" }}>
        <div style={{ maxWidth: 800, margin: "0 auto", textAlign: "center" }}>
          <Reveal>
            <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(255,255,255,0.30)", marginBottom: 48 }}>What builders say</p>
          </Reveal>
          <AnimatePresence mode="wait">
            <motion.div
              key={tIdx}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.38 }}
            >
              <div style={{ display: "flex", justifyContent: "center", gap: 4, marginBottom: 28 }}>
                {Array.from({ length: 5 }).map((_, i) => <Star key={i} style={{ width: 16, height: 16, fill: "#F59E0B", color: "#F59E0B" }} />)}
              </div>
              <blockquote style={{ fontSize: "clamp(1.2rem,2.2vw,1.6rem)", fontWeight: 600, color: "rgba(255,255,255,0.88)", lineHeight: 1.5, letterSpacing: "-0.02em", marginBottom: 32 }}>
                "{TESTIMONIALS[tIdx].quote}"
              </blockquote>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <div style={{ width: 40, height: 40, borderRadius: "50%", background: "linear-gradient(135deg,#6366F1,#8B5CF6)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 700, color: "#fff", marginBottom: 4 }}>
                  {TESTIMONIALS[tIdx].name.charAt(0)}
                </div>
                <span style={{ fontSize: 15, fontWeight: 600, color: "#fff" }}>{TESTIMONIALS[tIdx].name}</span>
                <span style={{ fontSize: 13, color: "rgba(255,255,255,0.38)" }}>{TESTIMONIALS[tIdx].role}</span>
              </div>
            </motion.div>
          </AnimatePresence>
          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 40 }}>
            {TESTIMONIALS.map((_, i) => (
              <button key={i} onClick={() => setTIdx(i)} style={{ width: i === tIdx ? 24 : 6, height: 6, borderRadius: 999, background: i === tIdx ? "#6366F1" : "rgba(255,255,255,0.18)", border: "none", cursor: "pointer", transition: "all 300ms" }} />
            ))}
          </div>
        </div>
      </section>

      {/* ══ FINAL CTA ═══════════════════════════════════════════════════════ */}
      <section style={{ background: "#F7F6F2", padding: "clamp(6rem,12vw,10rem) clamp(1.5rem,5vw,4rem)" }}>
        <div style={{ maxWidth: 700, margin: "0 auto", textAlign: "center" }}>
          <Reveal>
            <h2 style={{ fontSize: "clamp(2.5rem,5vw,4.5rem)", fontWeight: 900, letterSpacing: "-0.05em", color: "#0C0B0B", lineHeight: 1.05, marginBottom: 24 }}>
              Ready to build<br />your website?
            </h2>
            <p style={{ fontSize: "clamp(1rem,1.3vw,1.15rem)", color: "rgba(17,16,16,0.50)", marginBottom: 40, lineHeight: 1.6 }}>
              No credit card. No coding. Five free builds to start — yours in seconds.
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
              <Link to="/auth" search={{ redirect: undefined }}
                style={{ padding: "15px 36px", borderRadius: 999, fontSize: 16, fontWeight: 700, background: "#111010", color: "#F7F6F2", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 8, boxShadow: "0 4px 20px rgba(0,0,0,0.18)" }}
              >
                Start building free <ArrowRight style={{ width: 16, height: 16 }} />
              </Link>
            </div>
            <p style={{ marginTop: 20, fontSize: 12, color: "rgba(17,16,16,0.35)" }}>Free to start · No credit card required · Live in under 30 seconds</p>
          </Reveal>
        </div>
      </section>

      {/* ── Footer ──────────────────────────────────────────────────── */}
      <footer style={{ borderTop: "1px solid rgba(0,0,0,0.08)", padding: "28px clamp(1.5rem,5vw,4rem)", background: "#F7F6F2" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
          <WarpWordmark />
          <p style={{ fontSize: 13, color: "rgba(17,16,16,0.38)" }}>© {new Date().getFullYear()} Warp · AI website builder</p>
          <div style={{ display: "flex", gap: 20, fontSize: 13, color: "rgba(17,16,16,0.45)" }}>
            <Link to="/auth" search={{ redirect: undefined }} style={{ color: "inherit", textDecoration: "none" }}>Sign in</Link>
            <Link to="/auth" search={{ redirect: undefined }} style={{ color: "inherit", textDecoration: "none" }}>Sign up free</Link>
            <Link to="/pricing" style={{ color: "inherit", textDecoration: "none" }}>Pricing</Link>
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
      <LightningBackground />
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
