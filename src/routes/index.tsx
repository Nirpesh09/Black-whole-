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

// ─── Mouse-parallax animated dark background ──────────────────────────────────

function DarkMeshBackground() {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { stiffness: 40, damping: 28 });
  const springY = useSpring(mouseY, { stiffness: 40, damping: 28 });

  // Each orb moves a different fraction of the mouse offset for depth
  const x1 = useTransform(springX, (v) => v * 0.04);
  const y1 = useTransform(springY, (v) => v * 0.04);
  const x2 = useTransform(springX, (v) => v * -0.06);
  const y2 = useTransform(springY, (v) => v * -0.05);
  const x3 = useTransform(springX, (v) => v * 0.025);
  const y3 = useTransform(springY, (v) => v * 0.07);
  const x4 = useTransform(springX, (v) => v * -0.035);
  const y4 = useTransform(springY, (v) => v * -0.03);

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
      {/* Primary indigo orb — top-left, slow drift + mouse parallax */}
      <motion.div
        animate={{ scale: [1, 1.08, 0.96, 1] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
        style={{
          position: "absolute", borderRadius: "50%",
          width: "75vw", height: "75vw",
          top: "-30%", left: "-20%",
          x: x1, y: y1,
          background: "radial-gradient(circle, rgba(99,102,241,0.38) 0%, rgba(99,102,241,0.10) 45%, transparent 68%)",
          filter: "blur(45px)",
        }}
      />
      {/* Purple orb — top-right */}
      <motion.div
        animate={{ scale: [1, 0.94, 1.06, 1] }}
        transition={{ duration: 18, repeat: Infinity, ease: "easeInOut", delay: 3 }}
        style={{
          position: "absolute", borderRadius: "50%",
          width: "60vw", height: "60vw",
          top: "-18%", right: "-12%",
          x: x2, y: y2,
          background: "radial-gradient(circle, rgba(168,85,247,0.32) 0%, rgba(168,85,247,0.07) 48%, transparent 68%)",
          filter: "blur(52px)",
        }}
      />
      {/* Cyan orb — bottom-center */}
      <motion.div
        style={{
          position: "absolute", borderRadius: "50%",
          width: "50vw", height: "50vw",
          bottom: "5%", left: "25%",
          x: x3, y: y3,
          background: "radial-gradient(circle, rgba(6,182,212,0.22) 0%, transparent 62%)",
          filter: "blur(65px)",
        }}
      />
      {/* Pink accent — bottom-right */}
      <motion.div
        style={{
          position: "absolute", borderRadius: "50%",
          width: "35vw", height: "35vw",
          bottom: "20%", right: "5%",
          x: x4, y: y4,
          background: "radial-gradient(circle, rgba(244,63,94,0.14) 0%, transparent 65%)",
          filter: "blur(55px)",
        }}
      />
      {/* Fine grid */}
      <div
        style={{
          position: "absolute", inset: 0,
          backgroundImage: `
            linear-gradient(rgba(255,255,255,0.022) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.022) 1px, transparent 1px)
          `,
          backgroundSize: "64px 64px",
        }}
      />
      {/* Coarser grid overlay for depth */}
      <div
        style={{
          position: "absolute", inset: 0,
          backgroundImage: `
            linear-gradient(rgba(255,255,255,0.042) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.042) 1px, transparent 1px)
          `,
          backgroundSize: "256px 256px",
        }}
      />
      {/* Dot field */}
      <div
        style={{
          position: "absolute", inset: 0,
          backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.08) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
          backgroundPosition: "20px 20px",
        }}
      />
      {/* Vignette */}
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 0%, transparent 50%, rgba(6,6,15,0.7) 100%)" }} />
      {/* Bottom fade */}
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "35vh", background: "linear-gradient(to bottom, transparent, #06060F)" }} />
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

// ─── PUBLIC LANDING ───────────────────────────────────────────────────────────

function PublicLanding({ user, loading }: { user: object | null; loading: boolean }) {
  const [prompt, setPrompt] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [tIdx, setTIdx] = useState(0);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const saved = localStorage.getItem("warp_pending_prompt");
    if (saved) { setPrompt(saved); localStorage.removeItem("warp_pending_prompt"); }
  }, []);

  useEffect(() => {
    const id = setInterval(() => setTIdx((i) => (i + 1) % TESTIMONIALS.length), 4800);
    return () => clearInterval(id);
  }, []);

  function handleSubmit(val?: string) {
    const v = (val ?? prompt).trim();
    if (!v) return;
    localStorage.setItem("warp_pending_prompt", v);
    setAuthOpen(true);
  }

  return (
    <div style={{ background: "#06060F" }}>
      <DarkMeshBackground />
      <GuestNav user={user} loading={loading} />
      <AuthModal open={authOpen} prompt={prompt} onClose={() => setAuthOpen(false)} />

      {/* ══ HERO ═══════════════════════════════════════════════════════════ */}
      <section className="relative flex min-h-screen flex-col items-center justify-center px-4 pb-28 pt-28">

        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-[900px] text-center"
        >
          {/* Badge */}
          <motion.div
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2, duration: 0.4 }}
            className="mb-8 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium text-white/70"
            style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.10)" }}
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
            AI-powered website builder
            <span className="ml-1 rounded-full bg-indigo-500/30 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
              New
            </span>
          </motion.div>

          {/* Headline — word-by-word stagger with working gradient */}
          <h1
            className="mb-6 font-bold leading-[1.04] tracking-tight"
            style={{ fontSize: "clamp(2.6rem, 6vw, 6rem)", fontWeight: 800, letterSpacing: "-0.03em" }}
          >
            {/* Gradient line — each word carries its own gradient clip so it's always visible */}
            <span style={{ display: "block" }}>
              {["Warp", "your", "idea"].map((word, i) => (
                <motion.span
                  key={word}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 32, filter: "blur(8px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1], delay: 0.1 + i * 0.09 }}
                  style={{
                    display: "inline-block",
                    marginRight: "0.22em",
                    backgroundImage: "linear-gradient(135deg, #ffffff 20%, #a78bfa 60%, #60a5fa 100%)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    backgroundClip: "text",
                  }}
                >
                  {word}
                </motion.span>
              ))}
            </span>
            {/* White line */}
            <span style={{ display: "block" }}>
              {["into", "a", "website."].map((word, i) => (
                <motion.span
                  key={word}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 32, filter: "blur(8px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1], delay: 0.37 + i * 0.09 }}
                  style={{
                    display: "inline-block",
                    marginRight: "0.22em",
                    color: "rgba(255,255,255,0.92)",
                  }}
                >
                  {word}
                </motion.span>
              ))}
            </span>
          </h1>

          {/* Sub — animated fade-up */}
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: 0.65 }}
            className="mx-auto mb-10 max-w-[520px] leading-relaxed"
            style={{ fontSize: "clamp(1rem, 1.4vw, 1.15rem)", color: "rgba(255,255,255,0.48)", fontWeight: 400 }}
          >
            Describe anything. Warp builds it live — editable and ready to publish in under 30 seconds.
          </motion.p>

          {/* Logo marquee — trusted by teams using */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.75, duration: 0.8 }}
            className="mb-10 w-full"
          >
            <p className="mb-4 text-center text-xs font-medium uppercase tracking-[0.18em]" style={{ color: "rgba(255,255,255,0.22)" }}>
              Builds sites for teams at
            </p>
            <LogoMarquee />
          </motion.div>

          {/* Prompt box */}
          <DarkPromptBox prompt={prompt} setPrompt={setPrompt} onSubmit={handleSubmit} />

          {/* Template chips */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="mt-5 flex flex-wrap justify-center gap-2"
          >
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => setPrompt(s)}
                className="rounded-full px-4 py-1.5 text-sm text-white/55 transition-all hover:text-white/90"
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.09)" }}
              >
                {s}
              </button>
            ))}
          </motion.div>

          {/* Stats — count-up numbers driven by IntersectionObserver */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.7 }}
            className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-2"
          >
            <span className="flex items-center gap-1.5 text-sm text-white/40">
              <span className="font-semibold text-white/80">
                <CountUp target={10000} suffix="+" />
              </span>
              sites built
            </span>
            <span className="text-white/15">·</span>
            <span className="flex items-center gap-1.5 text-sm text-white/40">
              <span className="font-semibold text-white/80">&lt; 30s</span>
              average build
            </span>
            <span className="text-white/15">·</span>
            <span className="flex items-center gap-1.5 text-sm text-white/40">
              <span className="font-semibold text-white/80">
                <CountUp target={500} suffix=" credits" />
              </span>
              free to start
            </span>
          </motion.div>
        </motion.div>

        {/* Scroll indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.6 }}
          className="absolute bottom-10 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5"
        >
          <motion.div
            className="h-10 w-5 rounded-full flex items-start justify-center pt-1.5"
            style={{ border: "1.5px solid rgba(255,255,255,0.18)" }}
          >
            <motion.div
              className="h-1.5 w-1 rounded-full bg-white/60"
              animate={{ y: [0, 12, 0] }}
              transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
            />
          </motion.div>
        </motion.div>
      </section>

      {/* ══ BELOW FOLD ═════════════════════════════════════════════════════ */}
      <div style={{ background: "#FAFAF8" }}>

        {/* ── 2A: Templates ───────────────────────────────────────────── */}
        <section id="showcase" className="bg-white py-[clamp(4rem,8vw,7rem)] px-4">
          <div className="mx-auto max-w-6xl">
            <Reveal className="mb-14 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-indigo-500">Made with Warp</p>
              <h2 className="font-display font-bold tracking-tight text-gray-900" style={{ fontSize: "clamp(1.7rem,3.5vw,2.8rem)" }}>
                Real websites, built in seconds
              </h2>
              <p className="mt-3 text-gray-500">Click any template to use it as a starting prompt</p>
            </Reveal>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {TEMPLATE_CARDS.map((card, i) => (
                <Reveal key={card.label} delay={i * 0.06}>
                  <button
                    onClick={() => { setPrompt(`A ${card.label.toLowerCase()}`); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                    className="group w-full overflow-hidden rounded-2xl border border-black/7 bg-[#FAFAF8] shadow-sm"
                    style={{ transition: "transform 220ms ease, box-shadow 220ms ease" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.transform = "translateY(-6px)"; (e.currentTarget as HTMLElement).style.boxShadow = "0 16px 48px rgba(0,0,0,0.12)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = ""; (e.currentTarget as HTMLElement).style.boxShadow = ""; }}
                  >
                    <div className="relative h-44 overflow-hidden" style={{ background: `linear-gradient(135deg, ${card.color}14, ${card.color}2C)` }}>
                      <div className="absolute inset-3 overflow-hidden rounded-lg bg-white shadow-lg">
                        <div className="flex items-center gap-1 border-b bg-gray-50 px-2 py-1.5">
                          <div className="flex gap-0.5">
                            {["#FF5F57","#FEBC2E","#28C840"].map((c) => <div key={c} className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />)}
                          </div>
                          <div className="mx-auto h-1 w-14 rounded-full bg-gray-200" />
                        </div>
                        <div className="p-2 space-y-1.5">
                          <div className="h-3 w-2/3 rounded-sm" style={{ background: card.color }} />
                          <div className="h-1.5 w-full rounded-sm bg-gray-100" />
                          <div className="h-1.5 w-4/5 rounded-sm bg-gray-100" />
                          <div className="mt-2 grid grid-cols-3 gap-1">
                            {[0,1,2].map((k) => <div key={k} className="h-8 rounded-sm" style={{ background: `${card.color}20` }} />)}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between px-4 py-3.5">
                      <span className="text-sm font-semibold text-gray-800">{card.label}</span>
                      <ChevronRight className="h-4 w-4 text-gray-300 opacity-0 transition-opacity group-hover:opacity-100" />
                    </div>
                  </button>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── 2B: How it works ────────────────────────────────────────── */}
        <section id="how-it-works" className="py-[clamp(4rem,8vw,7rem)] px-4" style={{ background: "#FAFAF8" }}>
          <div className="mx-auto max-w-5xl">
            <Reveal className="mb-16 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-indigo-500">Simple process</p>
              <h2 className="font-display font-bold tracking-tight text-gray-900" style={{ fontSize: "clamp(1.7rem,3.5vw,2.8rem)" }}>
                From idea to live site in 3 steps
              </h2>
            </Reveal>
            <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
              {HOW_IT_WORKS.map((s, i) => (
                <Reveal key={s.title} delay={i * 0.11} className="flex flex-col items-center text-center">
                  <div
                    className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl font-display text-xl font-bold text-white"
                    style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)" }}
                  >
                    {s.step}
                  </div>
                  <h3 className="mb-2 text-xl font-bold text-gray-900">{s.title}</h3>
                  <p className="text-sm leading-relaxed text-gray-500 max-w-[220px]">{s.desc}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── 2C: Live example ────────────────────────────────────────── */}
        <section className="bg-white py-[clamp(4rem,8vw,7rem)] px-4">
          <div className="mx-auto max-w-5xl">
            <Reveal className="mb-14 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-indigo-500">See it live</p>
              <h2 className="font-display font-bold tracking-tight text-gray-900" style={{ fontSize: "clamp(1.7rem,3.5vw,2.8rem)" }}>
                A real site built with Warp
              </h2>
            </Reveal>
            <Reveal>
              <div className="overflow-hidden rounded-3xl shadow-2xl shadow-black/[0.08]" style={{ border: "1px solid rgba(0,0,0,0.07)" }}>
                <div className="flex items-center gap-3 border-b bg-gray-50 px-5 py-3.5">
                  <div className="flex gap-1.5">
                    {["#FF5F57","#FEBC2E","#28C840"].map((c) => <div key={c} className="h-3 w-3 rounded-full" style={{ background: c }} />)}
                  </div>
                  <div className="mx-auto flex max-w-xs flex-1 items-center gap-2 rounded-md border bg-white px-3 py-1.5 text-xs text-gray-400">
                    <Globe className="h-3 w-3 shrink-0" /><span className="truncate">studio-nova.warp.app</span>
                  </div>
                </div>
                <div
                  className="relative flex h-[420px] items-center justify-center md:h-[540px]"
                  style={{ background: "linear-gradient(135deg, #EEF2FF 0%, #F5F3FF 40%, #FDF4FF 100%)" }}
                >
                  <div className="text-center px-6 max-w-xl w-full">
                    <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl shadow-lg" style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)" }}>
                      <Sparkles className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="mb-2 font-display text-2xl font-bold text-gray-900">Studio Nova</h3>
                    <p className="mb-6 text-sm text-gray-500">Creative agency · Built by Warp in 18 seconds</p>
                    <div className="grid grid-cols-3 gap-3 mb-6">
                      {["Brand Design","Web Dev","Motion"].map((s) => (
                        <div key={s} className="rounded-xl bg-white/80 p-3 shadow-sm text-xs font-medium text-gray-700">{s}</div>
                      ))}
                    </div>
                    <button
                      onClick={() => { setPrompt("A creative agency website called Studio Nova"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                      className="rounded-full px-6 py-2.5 text-sm font-semibold text-white shadow transition-all hover:scale-105"
                      style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)" }}
                    >
                      Build something like this →
                    </button>
                  </div>
                  <div className="absolute right-5 top-5 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 shadow text-xs text-gray-600 backdrop-blur">
                    <Play className="h-3 w-3 fill-green-500 text-green-500" />Live preview
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── 2D: Testimonials ────────────────────────────────────────── */}
        <section className="py-[clamp(4rem,8vw,7rem)] px-4" style={{ background: "#FAFAF8" }}>
          <div className="mx-auto max-w-4xl">
            <Reveal className="mb-14 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-indigo-500">Real stories</p>
              <h2 className="font-display font-bold tracking-tight text-gray-900" style={{ fontSize: "clamp(1.7rem,3.5vw,2.8rem)" }}>
                Builders love Warp
              </h2>
            </Reveal>
            <Reveal>
              <div className="relative overflow-hidden rounded-3xl bg-white p-10 shadow-sm md:p-14" style={{ border: "1px solid rgba(0,0,0,0.06)" }}>
                <div className="absolute left-8 top-6 font-display text-9xl font-bold leading-none select-none" style={{ color: "rgba(99,102,241,0.07)" }}>"</div>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={tIdx}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: 0.4 }}
                    className="relative text-center"
                  >
                    <div className="mb-5 flex justify-center gap-1">
                      {Array.from({ length: 5 }).map((_, i) => <Star key={i} className="h-4 w-4 fill-amber-400 text-amber-400" />)}
                    </div>
                    <p className="mb-8 font-display leading-relaxed text-gray-800" style={{ fontSize: "clamp(1.05rem,1.8vw,1.3rem)" }}>
                      "{TESTIMONIALS[tIdx].quote}"
                    </p>
                    <div className="flex flex-col items-center">
                      <div className="mb-2 grid h-10 w-10 place-items-center rounded-full text-sm font-bold text-white" style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)" }}>
                        {TESTIMONIALS[tIdx].name.charAt(0)}
                      </div>
                      <p className="font-semibold text-gray-900">{TESTIMONIALS[tIdx].name}</p>
                      <p className="text-sm text-gray-400">{TESTIMONIALS[tIdx].role}</p>
                    </div>
                  </motion.div>
                </AnimatePresence>
                <div className="mt-10 flex justify-center gap-2">
                  {TESTIMONIALS.map((_, i) => (
                    <button key={i} onClick={() => setTIdx(i)} className="h-1.5 rounded-full transition-all duration-300" style={{ width: i === tIdx ? "1.5rem" : "0.375rem", background: i === tIdx ? "#6366F1" : "#E5E7EB" }} />
                  ))}
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── 2E: Final CTA ───────────────────────────────────────────── */}
        <section className="bg-white py-[clamp(5rem,10vw,9rem)] px-4">
          <div className="mx-auto max-w-2xl text-center">
            <Reveal>
              <h2 className="mb-4 font-display font-bold tracking-tight text-gray-900" style={{ fontSize: "clamp(2rem,4.5vw,3.75rem)" }}>
                Ready to build yours?
              </h2>
              <p className="mb-10 text-gray-500" style={{ fontSize: "clamp(1rem,1.3vw,1.1rem)" }}>
                No coding. No templates to wrestle. Just describe — and watch it appear.
              </p>
              <CtaBox onSubmit={(v) => { setPrompt(v); handleSubmit(v); }} />
              <p className="mt-5 text-xs text-gray-400">Free to start · No credit card required · Live in under 30 seconds</p>
            </Reveal>
          </div>
        </section>

        {/* ── Footer ──────────────────────────────────────────────────── */}
        <footer className="border-t border-black/6 py-10 px-4">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 sm:flex-row sm:justify-between">
            <CosmicWordmark />
            <p className="text-sm text-gray-400">© {new Date().getFullYear()} Warp · AI website builder</p>
            <div className="flex gap-4 text-sm text-gray-400">
              <Link to="/auth" search={{ redirect: undefined }} className="hover:text-gray-700">Sign in</Link>
              <Link to="/auth" search={{ redirect: undefined }} className="hover:text-gray-700">Sign up</Link>
            </div>
          </div>
        </footer>
      </div>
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
    <div className="relative min-h-screen">
      <DarkMeshBackground />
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
