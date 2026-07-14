import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp, Plus, Loader2, X, Globe, ArrowRight,
  Wand2, Check, Zap, ChevronDown, ExternalLink, Bot,
  Star, Play, ChevronRight, Sparkles,
} from "lucide-react";
import { HomeBackground } from "@/components/cosmic/home-background";
import { CosmicWordmark } from "@/components/cosmic/cosmic-logo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { PluginsDialog, useConnectedPlugins, getConnectedPromptContext, PLUGINS } from "@/components/cosmic/plugins-dialog";
import { AtMentionTextarea } from "@/components/cosmic/at-mention";
import { useEnsureSetup, useRedeemReferral, useMe } from "@/hooks/use-me";
import { useAuth } from "@/hooks/use-auth";
import { createProject, listProjects } from "@/lib/projects.functions";
import { analyzePrompt } from "@/lib/agent.functions";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";

export type AIModel = "gpt-4o-mini" | "gemini-flash";

type ClarifyQuestion = { question: string; options: string[]; suggested: number };
type ClarifyState = {
  intro: string;
  questions: ClarifyQuestion[];
  answers: (string | null)[];
  pendingPrompt: string;
};

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    links: [{ rel: "canonical", href: "https://cosmicagent.lovable.app/" }],
  }),
  component: HomePage,
});

// ─── Shared constants ─────────────────────────────────────────────────────────

const SUGGESTIONS = [
  "A SaaS dashboard landing page",
  "A sleek personal portfolio",
  "A coffee shop website",
  "A startup pricing page",
];

const MENTION_OPTIONS = PLUGINS.map((p) => ({
  id: p.id, name: p.name, desc: p.desc, icon: p.icon, tint: p.tint,
}));

const MODEL_OPTIONS: { id: AIModel; label: string; sub: string }[] = [
  { id: "gpt-4o-mini",  label: "Warp Standard", sub: "Fast & capable" },
  { id: "gemini-flash", label: "Warp Turbo",    sub: "Ultra-fast" },
];

const PLACEHOLDER_PROMPTS = [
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
  { label: "SaaS Landing",    color: "#6366F1", emoji: "⚡" },
  { label: "Portfolio",        color: "#8B5CF6", emoji: "✦" },
  { label: "E-commerce",       color: "#EC4899", emoji: "🛍" },
  { label: "Restaurant Menu",  color: "#F59E0B", emoji: "🍽" },
  { label: "Startup Blog",     color: "#10B981", emoji: "✍" },
  { label: "Agency Website",   color: "#3B82F6", emoji: "🏢" },
];

// Pull from DB once real testimonials table exists.
// Schema: { name, role, quote }
const TESTIMONIALS = [
  { name: "Sarah K.",   role: "Freelance Designer",  quote: "Built my entire agency portfolio in under 3 minutes. Clients can't believe how fast I deliver now." },
  { name: "Marcus T.",  role: "SaaS Founder",         quote: "Warp replaced a $5k/month dev retainer for our marketing site. Every iteration ships in seconds." },
  { name: "Priya M.",   role: "Content Creator",      quote: "Zero coding experience. Now I have a beautiful blog I actually own and can update anytime." },
  { name: "James O.",   role: "Product Manager",      quote: "Used Warp for rapid prototype validation. What used to take a sprint takes an afternoon." },
  { name: "Amelia R.",  role: "Small Business Owner", quote: "My coffee shop site gets compliments every week. No one believes I built it myself in one sitting." },
];

const HOW_IT_WORKS = [
  { title: "Describe",  desc: "Tell Warp what you want to build — in plain English. Add context, style preferences, or just a single line." },
  { title: "Generate",  desc: "Warp builds a complete, working website in seconds. Every page, every section, ready to preview live." },
  { title: "Publish",   desc: "Click publish. Your site goes live instantly on a custom URL — shareable, searchable, and yours to own." },
];

// ─── Utility hooks ─────────────────────────────────────────────────────────────

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const h = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  return reduced;
}

function useScrolledPast(threshold: number) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const h = () => setPast(window.scrollY > threshold);
    window.addEventListener("scroll", h, { passive: true });
    h();
    return () => window.removeEventListener("scroll", h);
  }, [threshold]);
  return past;
}

// ─── RevealSection ─────────────────────────────────────────────────────────────
// Scroll-triggered "dip" — rises in, gently recedes out. Respects reduced-motion.

function RevealSection({
  children, delay = 0, className = "",
}: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: false, amount: 0.12 });
  const reduced = usePrefersReducedMotion();

  return (
    <motion.div
      ref={ref}
      initial={false}
      animate={
        inView
          ? { opacity: 1, y: 0, scale: 1 }
          : reduced
            ? { opacity: 0, y: 0, scale: 1 }
            : { opacity: 0, y: 40, scale: 0.985 }
      }
      transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1], delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ─── AnimatedPlaceholder ───────────────────────────────────────────────────────

function AnimatedPlaceholder({ visible }: { visible: boolean }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!visible) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % PLACEHOLDER_PROMPTS.length), 2200);
    return () => clearInterval(id);
  }, [visible]);
  return (
    <AnimatePresence mode="wait">
      {visible && (
        <motion.span
          key={index}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
          transition={{ duration: 0.35, ease: "easeInOut" }}
          className="pointer-events-none absolute left-0 top-0 select-none text-[16px] leading-normal text-gray-400"
        >
          {PLACEHOLDER_PROMPTS[index]}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

// ─── Auth Modal ────────────────────────────────────────────────────────────────

function AuthModal({ open, prompt, onClose }: { open: boolean; prompt: string; onClose: () => void }) {
  function handleAuth() {
    if (prompt.trim()) localStorage.setItem("warp_pending_prompt", prompt.trim());
    window.location.href = "/auth";
  }
  const preview = prompt.length > 65 ? prompt.slice(0, 65) + "…" : prompt;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-display">Your idea is saved ✦</DialogTitle>
          <DialogDescription className="text-gray-500 leading-relaxed">
            {prompt.trim()
              ? <>We've saved <span className="font-medium text-gray-700">"{preview}"</span>. Sign up and we'll start building it immediately.</>
              : "Sign up to start building — it takes 10 seconds and the first 5 builds are free."}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-1 flex flex-col gap-3">
          <button
            onClick={handleAuth}
            className="w-full rounded-xl bg-gradient-cosmic py-3 text-sm font-semibold text-white shadow-md transition-all hover:scale-[1.01] hover:shadow-lg"
          >
            Create free account
          </button>
          <button
            onClick={handleAuth}
            className="w-full rounded-xl border border-black/10 py-3 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
          >
            Sign in to existing account
          </button>
          <p className="text-center text-xs text-gray-400">
            No credit card · 5 free builds · Cancel anytime
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Public Landing Nav ────────────────────────────────────────────────────────

function LandingNav({ user, loading }: { user: object | null; loading: boolean }) {
  const scrolled = useScrolledPast(72);
  return (
    <header
      className="fixed left-0 right-0 top-0 z-50 flex items-center justify-between px-6 py-4 md:px-10"
      style={{
        background: scrolled ? "rgba(255,255,255,0.96)" : "transparent",
        boxShadow: scrolled ? "0 1px 0 rgba(0,0,0,0.06)" : "none",
        backdropFilter: scrolled ? "blur(16px)" : "none",
        WebkitBackdropFilter: scrolled ? "blur(16px)" : "none",
        transition: "background 200ms ease, box-shadow 200ms ease, backdrop-filter 200ms ease",
      }}
    >
      <Link to="/">
        <CosmicWordmark />
      </Link>

      <nav className="hidden items-center gap-0.5 sm:flex">
        {[
          { href: "#showcase",     label: "Examples" },
          { href: "#how-it-works", label: "How it works" },
          { href: "/pricing",      label: "Pricing", isLink: true },
        ].map((item) =>
          item.isLink ? (
            <Link
              key={item.label}
              to={item.href as never}
              className="rounded-full px-3.5 py-1.5 text-sm text-gray-600 transition-colors hover:text-gray-900"
            >
              {item.label}
            </Link>
          ) : (
            <a
              key={item.label}
              href={item.href}
              className="rounded-full px-3.5 py-1.5 text-sm text-gray-600 transition-colors hover:text-gray-900"
            >
              {item.label}
            </a>
          )
        )}
      </nav>

      <div className="flex items-center gap-2">
        {loading ? null : user ? (
          <UserMenu />
        ) : (
          <>
            <Link
              to="/auth"
              className="hidden rounded-full px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:text-gray-900 sm:block"
            >
              Sign In
            </Link>
            <Link
              to="/auth"
              className="rounded-full bg-gradient-cosmic px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:scale-[1.03] hover:shadow-md"
            >
              Get started free
            </Link>
          </>
        )}
      </div>
    </header>
  );
}

// ─── Hero Prompt Box (guest) ───────────────────────────────────────────────────

function HeroPromptBox({
  prompt, setPrompt, onSubmit,
}: { prompt: string; setPrompt: (v: string) => void; onSubmit: (v?: string) => void }) {
  const [focused, setFocused] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const ta = taRef.current;
    if (ta) { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 200) + "px"; }
  }, [prompt]);

  return (
    <motion.div
      animate={{
        boxShadow: focused
          ? "0 0 0 2.5px rgba(120,80,255,0.4), 0 8px 48px rgba(120,80,255,0.18)"
          : "0 4px 32px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.07)",
      }}
      transition={{ duration: 0.18 }}
      className="w-full overflow-hidden rounded-3xl bg-white/92 backdrop-blur-2xl"
    >
      <div className="flex items-end gap-3 px-5 py-4">
        <div className="relative flex-1 py-1">
          <AnimatedPlaceholder visible={!prompt && !focused} />
          <textarea
            ref={taRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSubmit(); } }}
            rows={1}
            placeholder=""
            className="max-h-[200px] min-h-[1.5rem] w-full resize-none bg-transparent text-[16px] leading-normal text-gray-800 outline-none"
          />
        </div>
        <button
          onClick={() => onSubmit()}
          disabled={!prompt.trim()}
          className="mb-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-cosmic text-white shadow-lg transition-all hover:scale-105 hover:opacity-90 disabled:scale-100 disabled:opacity-30"
          aria-label="Build"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      </div>
    </motion.div>
  );
}

// ─── CTA Prompt Box (bottom of page) ─────────────────────────────────────────

function CtaPromptBox({ onSubmit }: { onSubmit: (v: string) => void }) {
  const [prompt, setPrompt] = useState("");
  const [focused, setFocused] = useState(false);

  return (
    <motion.div
      animate={{
        boxShadow: focused
          ? "0 0 0 2.5px rgba(120,80,255,0.4), 0 8px 48px rgba(120,80,255,0.18)"
          : "0 4px 32px rgba(0,0,0,0.10), 0 0 0 1px rgba(0,0,0,0.07)",
      }}
      transition={{ duration: 0.18 }}
      className="w-full overflow-hidden rounded-3xl bg-white"
    >
      <div className="flex items-end gap-3 px-5 py-4">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (prompt.trim()) onSubmit(prompt); } }}
          rows={2}
          placeholder="Describe what you want to build…"
          className="max-h-[160px] min-h-[3rem] w-full resize-none bg-transparent text-[16px] text-gray-800 outline-none placeholder:text-gray-400"
        />
        <button
          onClick={() => { if (prompt.trim()) onSubmit(prompt); }}
          disabled={!prompt.trim()}
          className="mb-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-cosmic text-white shadow-lg transition-all hover:scale-105 hover:opacity-90 disabled:scale-100 disabled:opacity-30"
          aria-label="Build"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      </div>
    </motion.div>
  );
}

// ─── PUBLIC LANDING PAGE ───────────────────────────────────────────────────────

function PublicLanding({ user, loading }: { user: object | null; loading: boolean }) {
  const [prompt, setPrompt] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [testimonialIdx, setTestimonialIdx] = useState(0);
  const reduced = usePrefersReducedMotion();

  // Restore saved prompt (from a previous visit that triggered the modal)
  useEffect(() => {
    const saved = localStorage.getItem("warp_pending_prompt");
    if (saved) { setPrompt(saved); localStorage.removeItem("warp_pending_prompt"); }
  }, []);

  // Testimonial auto-cycle
  useEffect(() => {
    const id = setInterval(() => setTestimonialIdx((i) => (i + 1) % TESTIMONIALS.length), 4500);
    return () => clearInterval(id);
  }, []);

  function handleSubmit(value?: string) {
    const text = (value ?? prompt).trim();
    if (!text) return;
    localStorage.setItem("warp_pending_prompt", text);
    setAuthOpen(true);
  }

  return (
    <div className="min-h-screen" style={{ background: "#FAFAF8" }}>
      <LandingNav user={user} loading={loading} />
      <AuthModal open={authOpen} prompt={prompt} onClose={() => setAuthOpen(false)} />

      {/* ══════════ HERO ══════════════════════════════════════════════════════ */}
      <section className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 pb-24 pt-24">
        <HomeBackground entered />

        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 32 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-[860px] text-center"
        >
          {/* Badge */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.15, duration: 0.4 }}
            className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-white/80 px-4 py-1.5 text-sm font-medium text-primary backdrop-blur"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI-powered website builder
          </motion.div>

          {/* Headline */}
          <h1
            className="mb-5 font-display font-bold leading-[1.06] tracking-tight text-gray-900"
            style={{
              fontSize: "clamp(2.6rem, 5.5vw, 5.5rem)",
              textShadow: "0 2px 28px rgba(255,255,255,0.85)",
            }}
          >
            Build your dream website
            <br />
            <span className="text-gradient-cosmic">in seconds</span>
          </h1>

          {/* Sub */}
          <p
            className="mx-auto mb-10 max-w-[520px] text-balance leading-relaxed text-gray-600"
            style={{
              fontSize: "clamp(1rem, 1.3vw, 1.15rem)",
              textShadow: "0 1px 4px rgba(255,255,255,0.9)",
            }}
          >
            Describe what you want. Warp builds it — live, editable, and ready to publish.
            No code. No templates. Just you and an idea.
          </p>

          {/* Prompt box */}
          <HeroPromptBox prompt={prompt} setPrompt={setPrompt} onSubmit={handleSubmit} />

          {/* Template chips */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="mt-5 flex flex-wrap justify-center gap-2"
          >
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => setPrompt(s)}
                className="rounded-full border border-black/10 bg-white/80 px-4 py-1.5 text-sm text-gray-600 shadow-sm backdrop-blur transition-all hover:border-black/15 hover:bg-white hover:text-gray-900 hover:shadow-md"
              >
                {s}
              </button>
            ))}
          </motion.div>

          {/* Stats strip */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
            className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-xs text-gray-500"
            style={{ textShadow: "0 1px 3px rgba(255,255,255,0.8)" }}
          >
            {[
              { value: "10,000+", label: "sites built" },
              { value: "< 30s",   label: "average build time" },
              { value: "Free",    label: "to start" },
            ].map((s) => (
              <span key={s.label} className="flex items-center gap-1.5">
                <span className="font-semibold text-gray-800">{s.value}</span>
                {s.label}
              </span>
            ))}
          </motion.div>
        </motion.div>

        {/* Scroll nudge */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.4 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1"
        >
          <span
            className="text-xs text-gray-500"
            style={{ textShadow: "0 1px 3px rgba(255,255,255,0.8)" }}
          >
            See examples
          </span>
          <motion.div
            animate={{ y: [0, 6, 0] }}
            transition={{ repeat: Infinity, duration: 1.7, ease: "easeInOut" }}
          >
            <ChevronDown className="h-4 w-4 text-gray-400" />
          </motion.div>
        </motion.div>
      </section>

      {/* ══════════ BELOW-FOLD ════════════════════════════════════════════════ */}
      <div>

        {/* ── 2A: Template gallery ───────────────────────────────────────── */}
        <section
          id="showcase"
          className="bg-white py-[clamp(4rem,8vw,7rem)] px-4"
        >
          <div className="mx-auto max-w-6xl">
            <RevealSection className="mb-14 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Made with Warp
              </p>
              <h2
                className="font-display font-bold tracking-tight text-gray-900"
                style={{ fontSize: "clamp(1.75rem, 3.5vw, 2.75rem)" }}
              >
                Real websites, built in seconds
              </h2>
              <p className="mt-3 text-gray-500" style={{ fontSize: "clamp(0.9rem,1.2vw,1.05rem)" }}>
                Click any template to use it as your starting point
              </p>
            </RevealSection>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {TEMPLATE_CARDS.map((card, i) => (
                <RevealSection key={card.label} delay={i * 0.06}>
                  <button
                    onClick={() => { setPrompt(`A ${card.label.toLowerCase()}`); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                    className="group w-full overflow-hidden rounded-2xl border border-black/7 bg-[#FAFAF8] shadow-sm transition-all duration-200 hover:-translate-y-1.5 hover:shadow-xl"
                    style={{ transition: "transform 220ms ease, box-shadow 220ms ease" }}
                  >
                    {/* Mini site mockup */}
                    <div
                      className="relative h-44 overflow-hidden"
                      style={{
                        background: `linear-gradient(135deg, ${card.color}12 0%, ${card.color}28 100%)`,
                      }}
                    >
                      {/* Browser chrome miniature */}
                      <div className="absolute inset-3 overflow-hidden rounded-lg bg-white shadow-lg">
                        <div className="flex items-center gap-1 border-b border-gray-100 bg-gray-50 px-2 py-1.5">
                          <div className="flex gap-0.5">
                            <div className="h-1.5 w-1.5 rounded-full bg-red-300" />
                            <div className="h-1.5 w-1.5 rounded-full bg-yellow-300" />
                            <div className="h-1.5 w-1.5 rounded-full bg-green-300" />
                          </div>
                          <div className="mx-auto h-1 w-16 rounded-full bg-gray-200" />
                        </div>
                        <div className="p-2 space-y-1.5">
                          <div className="h-3 w-2/3 rounded-sm" style={{ background: card.color }} />
                          <div className="h-1.5 w-full rounded-sm bg-gray-100" />
                          <div className="h-1.5 w-4/5 rounded-sm bg-gray-100" />
                          <div className="mt-2 grid grid-cols-3 gap-1">
                            {[1, 2, 3].map((k) => (
                              <div key={k} className="h-8 rounded-sm" style={{ background: `${card.color}20` }} />
                            ))}
                          </div>
                        </div>
                      </div>
                      {/* Emoji badge */}
                      <div
                        className="absolute bottom-4 right-4 grid h-8 w-8 place-items-center rounded-lg text-lg shadow-md"
                        style={{ background: card.color }}
                      >
                        <span style={{ filter: "brightness(0) invert(1)" }}>{card.emoji}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between px-4 py-3.5">
                      <span className="text-sm font-semibold text-gray-800">{card.label}</span>
                      <ChevronRight className="h-4 w-4 text-gray-400 opacity-0 transition-opacity group-hover:opacity-100" />
                    </div>
                  </button>
                </RevealSection>
              ))}
            </div>
          </div>
        </section>

        {/* ── 2B: How it works ───────────────────────────────────────────── */}
        <section
          id="how-it-works"
          className="py-[clamp(4rem,8vw,7rem)] px-4"
          style={{ background: "#FAFAF8" }}
        >
          <div className="mx-auto max-w-5xl">
            <RevealSection className="mb-16 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Simple by design
              </p>
              <h2
                className="font-display font-bold tracking-tight text-gray-900"
                style={{ fontSize: "clamp(1.75rem, 3.5vw, 2.75rem)" }}
              >
                From idea to live site in 3 steps
              </h2>
            </RevealSection>

            <div className="grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-6">
              {HOW_IT_WORKS.map((step, i) => (
                <RevealSection key={step.title} delay={i * 0.11} className="flex flex-col items-center text-center">
                  {/* Step number */}
                  <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-cosmic shadow-lg shadow-primary/20">
                    <span className="font-display text-2xl font-bold text-white">{i + 1}</span>
                  </div>
                  {/* Connector line (desktop only) */}
                  <h3 className="mb-3 text-lg font-semibold text-gray-900">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-gray-500 max-w-[240px]">{step.desc}</p>
                </RevealSection>
              ))}
            </div>
          </div>
        </section>

        {/* ── 2C: Live example ───────────────────────────────────────────── */}
        <section className="bg-white py-[clamp(4rem,8vw,7rem)] px-4">
          <div className="mx-auto max-w-5xl">
            <RevealSection className="mb-14 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                See it in action
              </p>
              <h2
                className="font-display font-bold tracking-tight text-gray-900"
                style={{ fontSize: "clamp(1.75rem, 3.5vw, 2.75rem)" }}
              >
                A real site built with Warp
              </h2>
              <p className="mt-3 text-gray-500">
                Interactive — click around inside the preview
              </p>
            </RevealSection>

            <RevealSection>
              <div className="overflow-hidden rounded-3xl border border-black/8 shadow-2xl shadow-black/[0.08]">
                {/* Browser chrome */}
                <div className="flex items-center gap-3 border-b border-black/6 bg-gray-50 px-5 py-3.5">
                  <div className="flex gap-1.5">
                    <div className="h-3 w-3 rounded-full bg-[#FF5F57]" />
                    <div className="h-3 w-3 rounded-full bg-[#FEBC2E]" />
                    <div className="h-3 w-3 rounded-full bg-[#28C840]" />
                  </div>
                  <div className="mx-auto flex max-w-xs flex-1 items-center gap-2 rounded-md border border-black/8 bg-white px-3 py-1.5 text-xs text-gray-400">
                    <Globe className="h-3 w-3 shrink-0" />
                    <span className="truncate">studio-nova.warp.app</span>
                  </div>
                </div>
                {/* Demo content */}
                <div
                  className="relative flex h-[460px] items-center justify-center md:h-[560px]"
                  style={{
                    background: "linear-gradient(135deg, #EEF2FF 0%, #F5F3FF 40%, #FDF4FF 100%)",
                  }}
                >
                  {/* Mockup mini-site inside the browser */}
                  <div className="w-full max-w-xl px-6 py-8 text-center">
                    <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-cosmic shadow-lg">
                      <Sparkles className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="mb-2 font-display text-2xl font-bold text-gray-900">Studio Nova</h3>
                    <p className="mb-6 text-sm text-gray-500">Creative agency · Built by Warp in 18 seconds</p>
                    <div className="grid grid-cols-3 gap-3 mb-6">
                      {["Brand Design", "Web Dev", "Motion"].map((s) => (
                        <div key={s} className="rounded-xl bg-white/80 p-3 shadow-sm text-xs font-medium text-gray-700">{s}</div>
                      ))}
                    </div>
                    <button
                      onClick={() => handleSubmit("A creative agency website called Studio Nova")}
                      className="rounded-full bg-gradient-cosmic px-6 py-2.5 text-sm font-semibold text-white shadow transition-all hover:scale-105 hover:shadow-md"
                    >
                      Build something like this
                    </button>
                  </div>
                  {/* Play badge */}
                  <div className="absolute right-6 top-6 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 shadow text-xs text-gray-600 backdrop-blur">
                    <Play className="h-3 w-3 fill-green-500 text-green-500" />
                    Live preview
                  </div>
                </div>
              </div>
            </RevealSection>
          </div>
        </section>

        {/* ── 2D: Testimonials ───────────────────────────────────────────── */}
        <section
          className="py-[clamp(4rem,8vw,7rem)] px-4"
          style={{ background: "#FAFAF8" }}
        >
          <div className="mx-auto max-w-4xl">
            <RevealSection className="mb-14 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Builders love Warp
              </p>
              <h2
                className="font-display font-bold tracking-tight text-gray-900"
                style={{ fontSize: "clamp(1.75rem, 3.5vw, 2.75rem)" }}
              >
                Real stories from real builders
              </h2>
            </RevealSection>

            <RevealSection>
              <div className="relative overflow-hidden rounded-3xl border border-black/7 bg-white p-10 shadow-sm md:p-14">
                {/* Decorative quote mark */}
                <div
                  className="absolute left-8 top-8 font-display text-8xl font-bold leading-none select-none"
                  style={{ color: "rgba(99,102,241,0.08)" }}
                >
                  "
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={testimonialIdx}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -16 }}
                    transition={{ duration: 0.38 }}
                    className="relative text-center"
                  >
                    {/* Stars */}
                    <div className="mb-6 flex justify-center gap-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className="h-4 w-4 fill-amber-400 text-amber-400" />
                      ))}
                    </div>

                    <p
                      className="mb-8 font-display leading-relaxed text-gray-800"
                      style={{ fontSize: "clamp(1.05rem, 1.8vw, 1.3rem)" }}
                    >
                      "{TESTIMONIALS[testimonialIdx].quote}"
                    </p>

                    <div className="flex flex-col items-center gap-1">
                      {/* Avatar initial */}
                      <div className="mb-2 grid h-10 w-10 place-items-center rounded-full bg-gradient-cosmic text-sm font-bold text-white">
                        {TESTIMONIALS[testimonialIdx].name.charAt(0)}
                      </div>
                      <p className="font-semibold text-gray-900">{TESTIMONIALS[testimonialIdx].name}</p>
                      <p className="text-sm text-gray-400">{TESTIMONIALS[testimonialIdx].role}</p>
                    </div>
                  </motion.div>
                </AnimatePresence>

                {/* Dots */}
                <div className="mt-10 flex justify-center gap-2">
                  {TESTIMONIALS.map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setTestimonialIdx(i)}
                      className="h-1.5 rounded-full transition-all duration-300"
                      style={{
                        width: i === testimonialIdx ? "1.5rem" : "0.375rem",
                        background: i === testimonialIdx ? "var(--color-primary)" : "#E5E7EB",
                      }}
                      aria-label={`Testimonial ${i + 1}`}
                    />
                  ))}
                </div>
              </div>
            </RevealSection>
          </div>
        </section>

        {/* ── 2E: Final CTA ──────────────────────────────────────────────── */}
        <section className="bg-white py-[clamp(5rem,10vw,9rem)] px-4">
          <div className="mx-auto max-w-2xl text-center">
            <RevealSection>
              <h2
                className="mb-4 font-display font-bold tracking-tight text-gray-900"
                style={{ fontSize: "clamp(2rem, 4.5vw, 3.75rem)" }}
              >
                Ready to build yours?
              </h2>
              <p className="mb-10 text-gray-500" style={{ fontSize: "clamp(1rem, 1.3vw, 1.1rem)" }}>
                No coding. No templates to wrestle. Just describe — and watch it appear.
              </p>
              <CtaPromptBox onSubmit={(v) => { setPrompt(v); handleSubmit(v); }} />
              <p className="mt-5 text-xs text-gray-400">
                Free to start · No credit card required · Live in under 30 seconds
              </p>
            </RevealSection>
          </div>
        </section>

        {/* ── Footer ─────────────────────────────────────────────────────── */}
        <footer className="border-t border-black/6 py-10 px-4">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 sm:flex-row sm:justify-between">
            <CosmicWordmark />
            <p className="text-sm text-gray-400">
              © {new Date().getFullYear()} Warp · AI-powered website builder
            </p>
            <div className="flex gap-4 text-sm text-gray-400">
              <Link to="/auth" className="hover:text-gray-700">Sign in</Link>
              <Link to="/auth" className="hover:text-gray-700">Sign up</Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

// ─── AUTHENTICATED HOME ────────────────────────────────────────────────────────
// Preserved exactly — the full builder experience for logged-in users.

function AuthenticatedHome() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const ensure = useEnsureSetup();
  const create = useServerFn(createProject);
  const analyze = useServerFn(analyzePrompt);
  const { data: me } = useMe(!!user);
  const projectsQ = useQuery({
    queryKey: ["projects"],
    queryFn: () => listProjects(),
    enabled: !!user,
  });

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
    // Restore prompt saved before auth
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

  function selectModel(id: AIModel) {
    setSelectedModel(id);
    localStorage.setItem("cosmic_model", id);
    setModelOpen(false);
  }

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
      <HomeBackground entered />

      {/* Floating pill navbar */}
      <header className="fixed top-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 items-center justify-between gap-4 rounded-full border border-black/8 bg-white/80 px-5 py-2.5 shadow-sm backdrop-blur-xl">
        <Link to="/">
          <CosmicWordmark />
        </Link>
        <nav role="navigation" aria-label="Main navigation" className="hidden items-center gap-1 sm:flex">
          <Link to="/pricing" className="rounded-full px-3 py-1.5 text-sm text-gray-500 transition-colors hover:bg-black/5 hover:text-gray-800">Pricing</Link>
          <Link to="/showcase" className="rounded-full px-3 py-1.5 text-sm text-gray-500 transition-colors hover:bg-black/5 hover:text-gray-800">Showcase</Link>
          <button onClick={() => setPluginsOpen(true)} className="rounded-full px-3 py-1.5 text-sm text-gray-500 transition-colors hover:bg-black/5 hover:text-gray-800">Plugins</button>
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
        <motion.div
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="w-full text-center"
        >
          <h1 className="mb-4 font-display text-[clamp(3.2rem,11vw,7.5rem)] font-700 leading-none tracking-tight text-gradient-cosmic drop-shadow-[0_2px_24px_rgba(140,90,255,0.25)]">
            Warp
          </h1>
          <p className="mx-auto mb-10 max-w-lg text-balance text-lg leading-relaxed text-gray-700 drop-shadow-[0_1px_3px_rgba(255,255,255,0.8)]">
            Warp your idea into a website — in seconds.
          </p>

          {/* Prompt box */}
          <motion.div
            animate={{
              boxShadow: focused
                ? "0 0 0 2px rgba(120,80,255,0.45), 0 8px 50px rgba(120,80,255,0.18)"
                : "0 2px 24px rgba(0,0,0,0.10), 0 0 0 1px rgba(0,0,0,0.07)",
            }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden rounded-3xl bg-white/88 backdrop-blur-2xl"
            style={{ backgroundColor: "rgba(255,255,255,0.88)" }}
          >
            {connectedList.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-4 pt-3">
                {connectedList.map((p) => {
                  const Icon = p.icon;
                  return (
                    <span key={p.id} className="flex items-center gap-1 rounded-full bg-white/15 pl-2 pr-1.5 py-0.5 text-[11px] text-white/80">
                      <Icon className="h-3 w-3" />{p.name}
                      <button onClick={() => toggle(p.id)} className="ml-0.5 rounded-full p-0.5 hover:bg-white/20"><X className="h-2.5 w-2.5" /></button>
                    </span>
                  );
                })}
              </div>
            )}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-4 pt-2">
                {attachments.map((a, i) => (
                  <span key={i} className="flex items-center gap-1 rounded-md bg-white/15 px-2 py-1 text-xs text-white/80">
                    {a}
                    <button onClick={() => setAttachments((p) => p.filter((_, idx) => idx !== i))}><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-end gap-3 px-4 py-3">
              <div className="relative flex-1 py-1">
                <AnimatedPlaceholder visible={!prompt && !focused} />
                <AtMentionTextarea
                  textareaRef={taRef}
                  value={prompt}
                  onChange={setPrompt}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
                  rows={1}
                  placeholder=""
                  className="max-h-[200px] min-h-[1.5rem] w-full resize-none bg-transparent text-[16px] text-gray-800 outline-none placeholder:text-gray-400"
                  options={MENTION_OPTIONS}
                />
              </div>
              <button
                onClick={() => submit()}
                disabled={!prompt.trim() || busy}
                className="mb-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-cosmic text-white shadow-lg transition-all hover:scale-105 hover:opacity-90 disabled:scale-100 disabled:opacity-30"
                aria-label="Build"
              >
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
              </button>
            </div>
            <div className="flex items-center gap-1 border-t border-black/6 px-3 py-2">
              <input ref={fileRef} type="file" multiple accept="image/*,.pdf,.txt,.md" className="hidden" onChange={onFiles} />
              <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-gray-400 transition-colors hover:bg-black/5 hover:text-gray-700" aria-label="Attach">
                <Plus className="h-3.5 w-3.5" /> Attach
              </button>
              <button onClick={() => setPluginsOpen(true)} className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-gray-400 transition-colors hover:bg-black/5 hover:text-gray-700">
                Plugins {connectedList.length > 0 && <span className="rounded-full bg-primary/15 px-1 text-[9px] text-primary">{connectedList.length}</span>}
              </button>
              <div className="ml-auto relative">
                <button onClick={() => setModelOpen((o) => !o)} className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-gray-400 transition-colors hover:bg-black/5 hover:text-gray-700">
                  {currentModel.label} <ChevronDown className="h-3 w-3" />
                </button>
                <AnimatePresence>
                  {modelOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ duration: 0.14 }}
                      className="absolute bottom-full right-0 mb-1.5 z-50 w-48 rounded-2xl border border-black/8 bg-white p-1.5 shadow-xl"
                    >
                      {MODEL_OPTIONS.map((m) => (
                        <button key={m.id} onClick={() => selectModel(m.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-gray-50 ${selectedModel === m.id ? "text-gray-900" : "text-gray-500"}`}
                        >
                          <div>
                            <div className="text-sm font-medium">{m.label}</div>
                            <div className="text-[11px] text-gray-400">{m.sub}</div>
                          </div>
                          {selectedModel === m.id && <div className="h-1.5 w-1.5 rounded-full bg-primary" />}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>

          {/* Clarification panel */}
          <AnimatePresence>
            {clarifying && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="mt-3 rounded-3xl border border-black/7 bg-white/88 p-5 text-left shadow-sm backdrop-blur-2xl"
                style={{ backgroundColor: "rgba(255,255,255,0.88)" }}
              >
                <div className="mb-4 flex items-start justify-between gap-3">
                  <p className="text-sm leading-relaxed text-gray-600">{clarifying.intro}</p>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={autoAnswer} className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20">
                      <Wand2 className="h-3.5 w-3.5" /> Auto-answer
                    </button>
                    <button onClick={() => setClarifying(null)} className="grid h-7 w-7 place-items-center rounded-full text-gray-400 transition-colors hover:bg-black/5 hover:text-gray-700">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="space-y-4">
                  {clarifying.questions.map((q, qi) => (
                    <div key={qi}>
                      <p className="mb-2 text-sm font-medium text-gray-800">{q.question}</p>
                      <div className="flex flex-wrap gap-2">
                        {q.options.map((opt, oi) => {
                          const selected = clarifying.answers[qi] === opt;
                          const suggested = oi === q.suggested && clarifying.answers[qi] === null;
                          return (
                            <button key={oi} onClick={() => selectAnswer(qi, opt)}
                              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-all ${
                                selected ? "border-primary/50 bg-primary/10 text-primary"
                                : suggested ? "border-black/15 bg-black/5 text-gray-700"
                                : "border-black/10 bg-transparent text-gray-500 hover:border-black/20 hover:text-gray-800"
                              }`}
                            >
                              {selected && <Check className="h-3 w-3 shrink-0 text-primary" />}
                              {opt}
                              {suggested && !selected && <span className="rounded-full bg-black/8 px-1.5 text-[9px] text-gray-500">suggested</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex items-center justify-between">
                  <p className="text-xs text-gray-400">
                    {clarifying.answers.every((a) => a !== null)
                      ? "All answered — ready!"
                      : `${clarifying.answers.filter((a) => a !== null).length} / ${clarifying.questions.length} answered`}
                  </p>
                  <button onClick={buildWithAnswers} disabled={submitting}
                    className="flex items-center gap-2 rounded-full bg-gradient-cosmic px-5 py-2 text-sm font-semibold text-white transition-all hover:scale-105 hover:shadow-lg disabled:scale-100 disabled:opacity-50"
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
                    Build Now
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Suggestion chips */}
          {!clarifying && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.35 }}
              className="mt-5 flex flex-wrap justify-center gap-2"
            >
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => { setPrompt(s); submit(s); }}
                  disabled={busy}
                  className="rounded-full border border-black/10 bg-white/75 px-4 py-1.5 text-sm text-gray-600 shadow-sm backdrop-blur transition-colors hover:border-black/15 hover:bg-white hover:text-gray-900 disabled:opacity-40"
                >
                  {s}
                </button>
              ))}
            </motion.div>
          )}

          {/* Superagent CTA */}
          {!clarifying && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45 }}
              className="mt-6 flex justify-center"
            >
              <Link
                to="/agent"
                className="group flex items-center gap-2 rounded-full border border-primary/20 bg-white/80 px-4 py-2 text-sm font-medium text-gray-700 shadow-sm backdrop-blur transition-all hover:border-primary/40 hover:bg-white hover:shadow-md"
              >
                <Bot className="h-4 w-4 text-primary" />
                Create your automation with Superagent
                <span className="rounded-full bg-gradient-cosmic px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">New</span>
                <ArrowRight className="h-3.5 w-3.5 text-primary transition-transform group-hover:translate-x-0.5" />
              </Link>
            </motion.div>
          )}
        </motion.div>

        {/* Recent projects */}
        {projectsQ.data && projectsQ.data.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="mt-16 w-full"
          >
            <div className="mb-4 flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-widest text-gray-500 drop-shadow-[0_1px_2px_rgba(255,255,255,0.8)]">Recent</p>
              <Link to="/showcase" className="flex items-center gap-1 text-xs text-gray-500 transition-colors hover:text-gray-800">
                Showcase <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {projectsQ.data.slice(0, 6).map((p) => (
                <Link
                  key={p.id}
                  to="/workspace/$projectId"
                  params={{ projectId: p.id }}
                  search={{}}
                  className="group rounded-2xl border border-black/8 bg-white/85 p-4 shadow-sm backdrop-blur-md transition-all hover:border-black/12 hover:bg-white hover:shadow-md"
                  style={{ backgroundColor: "rgba(255,255,255,0.85)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-semibold text-gray-800">{p.name}</h3>
                    {p.published
                      ? <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-600 border border-emerald-200"><Globe className="h-2.5 w-2.5" />Live</span>
                      : <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] capitalize text-gray-500">{p.status}</span>
                    }
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-gray-500">{p.prompt || "No description"}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[11px] text-gray-400">@{me?.profile?.display_name ?? "you"}</span>
                    <span className="flex items-center gap-1 text-xs text-primary opacity-0 transition-opacity group-hover:opacity-100">
                      Open <ArrowRight className="h-3 w-3" />
                    </span>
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

// ─── ROUTE ENTRY POINT ─────────────────────────────────────────────────────────

function HomePage() {
  const { user, loading } = useAuth();

  // While auth loads, show a minimal loading state
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <HomeBackground entered={false} />
        <Loader2 className="h-8 w-8 animate-spin text-white/40" />
      </div>
    );
  }

  // Authenticated: show the builder home (prompt + projects)
  if (user) return <AuthenticatedHome />;

  // Guest: show the full public landing page
  return <PublicLanding user={null} loading={false} />;
}
