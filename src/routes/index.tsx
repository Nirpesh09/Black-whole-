import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp, Plus, Loader2, X, Globe, ArrowRight,
  Wand2, Check, Zap, ChevronDown, ExternalLink, Bot,
  Star, Monitor, Smartphone, Layout, LayoutGrid, Sparkles,
  RefreshCw, Home, FolderOpen, Github, Trophy, Plug,
} from "lucide-react";
import { CountUp } from "@/components/dashboard/count-up";
import { WhatsNewBell } from "@/components/rewards/WhatsNewBell";
import { BroadcastPopup } from "@/components/rewards/BroadcastPopup";
import { BadgeUnlockWatcher } from "@/components/rewards/BadgeUnlockWatcher";
import { touchActivity } from "@/lib/rewards.functions";
import { GithubDialog } from "@/components/github/GithubDialog";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { UserMenu } from "@/components/cosmic/user-menu";
import { PluginsDialog, useConnectedPlugins, getConnectedPromptContext, PLUGINS } from "@/components/cosmic/plugins-dialog";
import { AtMentionTextarea } from "@/components/cosmic/at-mention";
import { detectUrls } from "@/components/agent/ComposerPlus";
import { useEnsureSetup, useRedeemReferral, useMe } from "@/hooks/use-me";
import { useAuth } from "@/hooks/use-auth";
import { createProject, listProjects } from "@/lib/projects.functions";
import { analyzePrompt } from "@/lib/agent.functions";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { HeroBackground } from "@/components/ui/prisma-hero";
import { AetherBackground } from "@/components/ui/aether-hero";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { AdBanner } from "@/components/ads/AdUnit";
import { WARP_MODELS, DEFAULT_MODEL_ID, canUseModel } from "@/lib/ai-models";
import { MODEL_STORAGE_KEY } from "@/components/agent/ModelPicker";
import { ProviderModal } from "@/components/agent/ProviderModal";
import { WarpLogo } from "@/components/WarpLogo";


export type AIModel = string;
type ClarifyQuestion = { question: string; options: string[]; suggested: number };
type ClarifyState = { intro: string; questions: ClarifyQuestion[]; answers: (string | null)[]; pendingPrompt: string };

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Warp — AI Website Builder" },
      { name: "description", content: "Turn an idea into a polished, production-ready website with Warp." },
      { property: "og:title", content: "Warp — AI Website Builder" },
      { property: "og:description", content: "Turn an idea into a polished, production-ready website with Warp." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://warpai.lovable.app/" }],
  }),
  component: HomePage,
});

// ─── Design tokens (Replit-style warm palette) ────────────────────────────────

const C = {
  bg:        "#F2EDE7",
  bgAlt:     "#EAE4DD",
  white:     "#FFFFFF",
  text:      "#1C1917",
  muted:     "#6B6560",
  border:    "#DDD7D0",
  orange:    "#F25B2A",
  orangeHov: "#D94E22",
  dark:      "#1C1917",
} as const;

// ─── Constants ────────────────────────────────────────────────────────────────

const SUGGESTIONS = [
  "A SaaS dashboard landing page",
  "A sleek personal portfolio",
  "A coffee shop website",
  "A startup pricing page",
];

const MENTION_OPTIONS = PLUGINS.map((p) => ({ id: p.id, name: p.name, desc: p.desc, icon: p.icon, tint: p.tint }));

const MODEL_OPTIONS: { id: AIModel; label: string; sub: string; locked: boolean }[] =
  WARP_MODELS.map((model) => ({
    id: model.id,
    label: model.label,
    sub: model.hint,
    locked: model.locked,
  }));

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

const CATEGORY_CHIPS = [
  { label: "Website",    icon: Monitor },
  { label: "Mobile",     icon: Smartphone },
  { label: "Design",     icon: Layout },
  { label: "Portfolio",  icon: LayoutGrid },
  { label: "E-commerce", icon: Sparkles },
];

const PRICING_TIERS = [
  { name: "Starter", price: "$0",  period: "forever",  desc: "Perfect for trying things out",     features: ["5 free builds", "Basic templates", "Community support", "Warp subdomain"],                          cta: "Start free",  highlight: false },
  { name: "Pro",     price: "$19", period: "/month",   desc: "For makers who ship regularly",      features: ["Unlimited builds", "Custom domains", "Remove Warp branding", "Priority support", "AI design system"], cta: "Go Pro",      highlight: true  },
  { name: "Team",    price: "$49", period: "/month",   desc: "For teams building together",        features: ["Everything in Pro", "Team workspace", "Shared projects", "Role-based access", "Audit logs"],          cta: "Start Team",  highlight: false },
];

const FAQ_ITEMS = [
  { q: "Do I need to know how to code?",       a: "Not at all. Warp generates complete, production-ready websites from plain English descriptions. You describe what you want, and Warp builds it — every page, component, and style." },
  { q: "How fast can I get a website live?",   a: "Most builds are generated in under 30 seconds. Once you're happy with the result, one click publishes your site to a custom URL instantly." },
  { q: "Can I edit the generated code?",       a: "Absolutely. Every page, component, and style is fully editable. There are no locked templates or vendor lock-in. You own everything you build." },
  { q: "What about custom domains?",           a: "Pro and Team plans support custom domains. You can connect your own domain and Warp handles the SSL and deployment automatically." },
  { q: "Is there a free plan?",                a: "Yes! The Starter plan gives you 5 free builds with no credit card required. You can upgrade to Pro or Team anytime." },
];

const TESTIMONIALS = [
  { name: "Sarah K.",  role: "Freelance Designer",  quote: "Built my entire agency portfolio in under 3 minutes. Clients can't believe how fast I deliver now." },
  { name: "Marcus T.", role: "SaaS Founder",         quote: "Warp replaced a $5k/month dev retainer for our marketing site. Every iteration ships in seconds." },
  { name: "Priya M.",  role: "Content Creator",      quote: "Zero coding experience. Now I have a beautiful blog I actually own and can update anytime." },
  { name: "James O.",  role: "Product Manager",      quote: "What used to take a sprint now takes an afternoon. Rapid prototype validation is game-changing." },
];

const HOW_IT_WORKS = [
  { step: "01", title: "Describe it",    tag: "Plain English in",     desc: "Tell Warp what you want in plain English. One sentence or a full brief, it handles both.",                                                 photo: "https://images.unsplash.com/photo-1499951360447-b19be8fe80f5?auto=format&fit=crop&crop=entropy&w=1600&q=90" },
  { step: "02", title: "Warp builds it", tag: "Full site in 30s",     desc: "In under 30 seconds, a fully working website is generated — every page, styled and ready to preview live.",                              photo: "https://images.unsplash.com/photo-1555099962-4199c345e5dd?auto=format&fit=crop&crop=entropy&w=1600&q=90" },
  { step: "03", title: "Launch it",      tag: "Live on your domain", desc: "One click deploys to a custom URL. Share it, sell it, or keep tweaking — it's forever yours.",                                           photo: "https://images.unsplash.com/photo-1432888498266-38ffec3eaf0a?auto=format&fit=crop&crop=entropy&w=1600&q=90" },
];

const EXAMPLE_PROMPTS = [
  "A landing page for a coffee shop with online ordering",
  "A SaaS dashboard with analytics and dark mode",
  "A personal portfolio for a UX designer",
  "A startup pricing page with three tiers",
  "A restaurant website with photo gallery",
];

const SHOWCASE_STATS: { value: number; suffix: string; label: string; tint: string; decimals?: number }[] = [
  { value: 128000, suffix: "+", label: "Sites shipped", tint: "#F25B2A" },
  { value: 30, suffix: "s", label: "Avg. build time", tint: "#34D399" },
  { value: 98, suffix: "%", label: "Builder satisfaction", tint: "#FBBF24" },
  { value: 4.9, suffix: "/5", label: "Average rating", tint: "#A78BFA", decimals: 1 },
];

const COMPANIES = ["Atlassian", "Boeing", "ClickUp", "Coinbase", "Duolingo", "Google", "Gusto", "Spotify", "Shopify", "Stripe", "Vercel", "Linear", "Figma", "Notion", "GitHub", "Airbnb"];
const LOGOS_ROW = [...COMPANIES, ...COMPANIES, ...COMPANIES];

// Real brand logos (official monochrome SVGs from the Simple Icons CDN).
// If a logo image fails to load, the name falls back to styled text so the
// wall never shows a broken image.
const LOGO_MARKS: Record<string, { slug: string; weight?: number; tracking?: string }> = {
  "Atlassian": { slug: "atlassian", weight: 700, tracking: "-0.03em" },
  "Boeing":    { slug: "boeing",    weight: 800, tracking: "0.02em" },
  "ClickUp":   { slug: "clickup",   weight: 700, tracking: "-0.03em" },
  "Coinbase":  { slug: "coinbase",  weight: 500, tracking: "0.00em" },
  "Duolingo":  { slug: "duolingo",  weight: 800, tracking: "-0.02em" },
  "Google":    { slug: "google",    weight: 500, tracking: "0.00em" },
  "Gusto":    { slug: "gusto",     weight: 700, tracking: "-0.02em" },
  "Spotify":   { slug: "spotify",   weight: 700, tracking: "-0.02em" },
  "Shopify":   { slug: "shopify",   weight: 700, tracking: "-0.02em" },
  "Stripe":    { slug: "stripe",    weight: 700, tracking: "-0.03em" },
  "Vercel":    { slug: "vercel",    weight: 600, tracking: "-0.01em" },
  "Linear":    { slug: "linear",     weight: 600, tracking: "-0.02em" },
  "Figma":     { slug: "figma",     weight: 600, tracking: "-0.03em" },
  "Notion":    { slug: "notion",    weight: 600, tracking: "0.01em" },
  "GitHub":    { slug: "github",    weight: 600, tracking: "-0.02em" },
  "Airbnb":    { slug: "airbnb",    weight: 700, tracking: "-0.02em" },
};

// ─── Utilities ────────────────────────────────────────────────────────────────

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

// ─── Animated placeholder ─────────────────────────────────────────────────────

function AnimatedPlaceholder({ visible, dark = false }: { visible: boolean; dark?: boolean }) {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (!visible) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % PLACEHOLDER_CYCLE.length), 2600);
    return () => clearInterval(id);
  }, [visible]);
  return (
    <AnimatePresence mode="wait">
      {visible && (
        <motion.span
          key={idx}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.22 }}
          style={{
            pointerEvents: "none", position: "absolute", left: 0, top: 0,
            fontSize: 15, lineHeight: 1.6, userSelect: "none",
            color: dark ? "rgba(255,255,255,0.35)" : "#9CA3AF",
          }}
        >
          {PLACEHOLDER_CYCLE[idx]}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

// ─── Rotating hero headline ────────────────────────────────────────────────────

const HERO_MESSAGES = [
  {
    text: "What will you build today?",
    className: "hero-message hero-message--orbit",
    initial: { opacity: 0, y: 26, scale: 0.96, filter: "blur(10px)" },
    animate: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" },
    exit: { opacity: 0, y: -20, scale: 1.02, filter: "blur(10px)" },
  },
  {
    text: "Build it completely 100% free",
    className: "hero-message hero-message--free",
    initial: { opacity: 0, x: -34, rotate: -1.5, filter: "blur(8px)" },
    animate: { opacity: 1, x: 0, rotate: 0, filter: "blur(0px)" },
    exit: { opacity: 0, x: 34, rotate: 1.5, filter: "blur(8px)" },
  },
  {
    text: "Change your life",
    className: "hero-message hero-message--change",
    initial: { opacity: 0, y: 0, scale: 0.82, filter: "blur(4px)" },
    animate: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" },
    exit: { opacity: 0, scale: 1.12, filter: "blur(6px)" },
  },
  {
    text: "Creativity runs on Warp",
    className: "hero-message hero-message--warp",
    initial: { opacity: 0, y: 30, skewY: 3, filter: "blur(10px)" },
    animate: { opacity: 1, y: 0, skewY: 0, filter: "blur(0px)" },
    exit: { opacity: 0, y: -26, skewY: -3, filter: "blur(10px)" },
  },
] as const;

function RotatingHeroHeadline() {
  const [index, setIndex] = useState(0);
  const prefersReducedMotion = useRef(false);

  useEffect(() => {
    prefersReducedMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion.current) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % HERO_MESSAGES.length), 3400);
    return () => window.clearInterval(timer);
  }, []);

  const message = HERO_MESSAGES[index];
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.h1
        key={index}
        initial={message.initial}
        animate={message.animate}
        exit={message.exit}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        aria-live="polite"
        className={message.className}
      >
        {message.text}
      </motion.h1>
    </AnimatePresence>
  );
}

// ─── Scroll-reveal ────────────────────────────────────────────────────────────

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

// ─── Google icon ──────────────────────────────────────────────────────────────

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.99 10.99 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  );
}

// ─── Warp nav logomark (light bg) ─────────────────────────────────────────────

function WarpNavLogo() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
      <WarpLogo size={30} animated={false} />
      <span style={{ fontSize: 17, fontWeight: 800, color: C.text, letterSpacing: "-0.3px" }}>Warp</span>
    </div>
  );
}

function AnimatedHeroLogo() {
  return (
    <motion.div
      className="warp-logo-stage"
      initial={{ opacity: 0, scale: 0.74, rotateX: 22 }}
      animate={{ opacity: 1, scale: 1, rotateX: 0 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Warp"
    >
      <div className="warp-logo-aura" />
      <div className="warp-logo-orbit warp-logo-orbit-outer"><i /><i /></div>
      <div className="warp-logo-orbit warp-logo-orbit-inner"><i /></div>
      <motion.div
        className="warp-logo-glass"
        animate={{ y: [0, -7, 0], rotateY: [-2, 2, -2] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
      >
        <WarpLogo size={118} animated />
        <span className="warp-logo-glint" />
      </motion.div>
    </motion.div>
  );
}

// ─── Auth Modal — Replit-style split panel ─────��──────────────────────────────

function AuthModal({ open, prompt, onClose }: { open: boolean; prompt: string; onClose: () => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const navigate = useNavigate();

  function savePrompt() {
    if (prompt.trim()) localStorage.setItem("warp_pending_prompt", prompt.trim());
  }

  async function handleGoogle() {
    savePrompt();
    setGoogleLoading(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
      if (result.error) { toast.error("Google sign-in failed."); setGoogleLoading(false); return; }
      if (result.redirected) return;
      onClose();
      navigate({ to: "/" });
    } catch {
      toast.error("Google sign-in failed.");
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) return;
    savePrompt();
    setLoading(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: { emailRedirectTo: window.location.origin, data: { display_name: name.trim() || email.split("@")[0] } },
        });
        if (error) throw error;
        const { data: sess } = await supabase.auth.getSession();
        if (!sess.session) {
          toast.success("Check your email to confirm your account, then sign in.");
          setMode("signin"); setLoading(false); return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      onClose();
      navigate({ to: "/" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
      setLoading(false);
    }
  }

  const inp: React.CSSProperties = {
    width: "100%", padding: "10px 12px", border: `1px solid ${C.border}`,
    borderRadius: 8, fontSize: 14, color: C.text, background: C.white,
    outline: "none", boxSizing: "border-box", transition: "border-color 150ms",
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="p-0 overflow-hidden gap-0"
        style={{ maxWidth: 820, width: "95vw", borderRadius: 16, border: "none", boxShadow: "0 24px 80px rgba(0,0,0,0.18)" }}
      >
        <div style={{ display: "flex", minHeight: 500 }}>
          {/* ── LEFT: Form ── */}
          <div style={{ flex: "0 0 360px", padding: "40px 36px", display: "flex", flexDirection: "column", background: C.white }}>
            <Link to="/" onClick={onClose} style={{ textDecoration: "none", marginBottom: 28, display: "inline-flex" }}>
              <WarpNavLogo />
            </Link>

            <h2 style={{ fontSize: 20, fontWeight: 700, color: C.text, marginBottom: 4 }}>
              {mode === "signin" ? "Log in to your account" : "Create your account"}
            </h2>
            <p style={{ fontSize: 13, color: C.muted, marginBottom: 22 }}>
              {mode === "signin" ? "Welcome back to Warp." : "First 5 builds are free — no credit card needed."}
            </p>

            {/* Google */}
            <button
              type="button" onClick={handleGoogle} disabled={googleLoading}
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, width: "100%", padding: "10px 16px", border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 14, fontWeight: 500, color: C.text, background: C.white, cursor: "pointer", marginBottom: 16, transition: "border-color 150ms, box-shadow 150ms" }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#999"; e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.07)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.boxShadow = "none"; }}
            >
              {googleLoading ? <Loader2 style={{ width: 16, height: 16 }} className="animate-spin" /> : <GoogleIcon />}
              Continue with Google
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <div style={{ flex: 1, height: 1, background: C.border }} />
              <span style={{ fontSize: 12, color: C.muted }}>or</span>
              <div style={{ flex: 1, height: 1, background: C.border }} />
            </div>

            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {mode === "signup" && (
                <input type="text" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} style={inp}
                  onFocus={(e) => (e.currentTarget.style.borderColor = C.orange)}
                  onBlur={(e) => (e.currentTarget.style.borderColor = C.border)} />
              )}
              <input type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} style={inp}
                onFocus={(e) => (e.currentTarget.style.borderColor = C.orange)}
                onBlur={(e) => (e.currentTarget.style.borderColor = C.border)} />
              <input type="password" required placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} style={inp}
                onFocus={(e) => (e.currentTarget.style.borderColor = C.orange)}
                onBlur={(e) => (e.currentTarget.style.borderColor = C.border)} />
              {mode === "signin" && (
                <div style={{ textAlign: "right" }}>
                  <a href="/auth" style={{ fontSize: 12, color: C.orange, textDecoration: "none" }}>Forgot password?</a>
                </div>
              )}
              <button type="submit" disabled={loading}
                style={{ padding: "11px", borderRadius: 8, background: C.orange, color: "#fff", fontSize: 14, fontWeight: 600, border: "none", cursor: "pointer", opacity: loading ? 0.72 : 1, transition: "opacity 150ms, background 150ms" }}
                onMouseEnter={(e) => !loading && (e.currentTarget.style.background = C.orangeHov)}
                onMouseLeave={(e) => (e.currentTarget.style.background = C.orange)}>
                {loading ? <Loader2 style={{ width: 14, height: 14, display: "inline", verticalAlign: "middle" }} className="animate-spin" /> : mode === "signin" ? "Log In" : "Create Account"}
              </button>
            </form>

            <p style={{ marginTop: 20, fontSize: 13, color: C.muted, textAlign: "center" }}>
              {mode === "signin" ? "New to Warp? " : "Already have an account? "}
              <button type="button" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
                style={{ color: C.orange, fontWeight: 600, background: "none", border: "none", cursor: "pointer", fontSize: 13 }}>
                {mode === "signin" ? "Sign up" : "Log in"}
              </button>
            </p>
          </div>

          {/* ── RIGHT: Photo panel ── */}
          <div className="hidden sm:block" style={{ flex: 1, position: "relative", overflow: "hidden" }}>
            <img
              src="https://images.unsplash.com/photo-1467232004584-a241de8bcf5d?auto=format&fit=crop&w=900&q=88"
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(0,0,0,0.10) 0%, rgba(0,0,0,0.60) 100%)" }} />
            <div style={{ position: "absolute", bottom: 36, left: 32, right: 32 }}>
              <p style={{ color: "rgba(255,255,255,0.65)", fontSize: 15, marginBottom: 10 }}>Creativity runs on</p>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 9, background: C.orange, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M4 5L6 11L8 7.5L10 11L12 5" stroke="white" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </div>
                <span style={{ fontSize: 22, fontWeight: 800, color: "#fff", letterSpacing: "-0.4px" }}>Warp</span>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── PUBLIC LANDING — Replit-style ───────────────────────────────────────────

function PublicLanding({ user, loading: authLoading }: { user: object | null; loading: boolean }) {
  const [prompt, setPrompt] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [githubOpen, setGithubOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [exampleIdx, setExampleIdx] = useState(0);
  const [tIdx, setTIdx] = useState(0);
  const scrolled = useScrolledPast(60);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem("warp_pending_prompt");
    if (saved) { setPrompt(saved); localStorage.removeItem("warp_pending_prompt"); }
  }, []);

  useEffect(() => {
    const id = setInterval(() => setTIdx((i) => (i + 1) % TESTIMONIALS.length), 4800);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const ta = taRef.current;
    if (ta) { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 180) + "px"; }
  }, [prompt]);

  function handleSubmit() {
    if (!prompt.trim()) return;
    localStorage.setItem("warp_pending_prompt", prompt.trim());
    setAuthOpen(true);
  }

  function tryExample() {
    const next = (exampleIdx + 1) % EXAMPLE_PROMPTS.length;
    setExampleIdx(next);
    setPrompt(EXAMPLE_PROMPTS[next]);
    taRef.current?.focus();
  }

  const navLink: React.CSSProperties = {
    padding: "6px 12px", borderRadius: 8, fontSize: 14, color: C.muted,
    textDecoration: "none", transition: "color 120ms",
  };

  return (
    <div style={{ background: C.bg, color: C.text, minHeight: "100vh", fontFamily: "var(--font-sans)" }}>
      <AuthModal open={authOpen} prompt={prompt} onClose={() => setAuthOpen(false)} />
      <GithubDialog open={githubOpen} onOpenChange={setGithubOpen} />

      {/* ══ NAV ═══════════════════════════════════════════════════════════════════ */}
      <header style={{
        position: "fixed", top: 0, left: 0, right: 0, zIndex: 50,
        background: scrolled ? "rgba(242,237,231,0.72)" : "transparent",
        borderBottom: scrolled ? `1px solid ${C.border}` : "none",
        backdropFilter: scrolled ? "blur(18px) saturate(160%)" : "none",
        WebkitBackdropFilter: scrolled ? "blur(18px) saturate(160%)" : "none",
        boxShadow: scrolled ? "inset 0 -1px 0 rgba(255,255,255,0.55), 0 8px 32px rgba(0,0,0,0.08)" : "none",
        transition: "all 200ms ease",
      }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", padding: "0 24px", height: 58, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
          <Link to="/" style={{ textDecoration: "none" }}><WarpNavLogo /></Link>

          <nav className="hidden md:flex" style={{ alignItems: "center", gap: 2 }}>
            {[
              { href: "#how-it-works", label: "How it works" },
              { href: "#features",     label: "Features"     },
              { href: "#pricing",      label: "Pricing"      },
              { href: "/docs",         label: "Docs"         },
              { href: "/faq",          label: "FAQ"          },
              { href: "/contact",      label: "Contact"      },
            ].map((item) => (
              <a key={item.label} href={item.href} style={navLink}
                onMouseEnter={(e) => (e.currentTarget.style.color = C.text)}
                onMouseLeave={(e) => (e.currentTarget.style.color = C.muted)}>
                {item.label}
              </a>
            ))}
            <a href="/agent" style={{ ...navLink, display: "flex", alignItems: "center", gap: 6 }}
              onMouseEnter={(e) => (e.currentTarget.style.color = C.text)}
              onMouseLeave={(e) => (e.currentTarget.style.color = C.muted)}>
              Agent
              <span style={{ background: C.orange, color: "#fff", fontSize: 10, fontWeight: 700, borderRadius: 999, padding: "2px 7px" }}>New</span>
            </a>
          </nav>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {!authLoading && user && (
              <button
                onClick={() => setGithubOpen(true)}
                className="hidden sm:flex"
                style={{ alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 8, fontSize: 14, fontWeight: 500, border: `1px solid ${C.border}`, background: "transparent", color: C.muted, cursor: "pointer" }}
              >
                <Github size={15} /> Connect GitHub
              </button>
            )}
            {authLoading ? null : user ? <UserMenu /> : (
              <>
                <Link to="/auth" search={{ redirect: undefined }}
                  style={{ padding: "7px 14px", borderRadius: 8, fontSize: 14, fontWeight: 500, color: C.muted, textDecoration: "none", transition: "color 120ms" }}
                  className="hidden sm:block"
                  onMouseEnter={(e) => (e.currentTarget.style.color = C.text)}
                  onMouseLeave={(e) => (e.currentTarget.style.color = C.muted)}>
                  Log in
                </Link>
                <button onClick={() => setAuthOpen(true)}
                  style={{ padding: "7px 16px", borderRadius: 8, fontSize: 14, fontWeight: 600, border: `1.5px solid ${C.orange}`, color: C.orange, background: "transparent", cursor: "pointer", transition: "all 150ms" }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = C.orange; e.currentTarget.style.color = "#fff"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = C.orange; }}>
                  Create account
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ══ HERO ══════════════════════════════════════════════════════════════════ */}
      <section style={{ position: "relative", minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "96px 24px 72px", textAlign: "center", overflow: "hidden" }}>
        {/* Prisma video background */}
        <HeroBackground />

        <AnimatedHeroLogo />

        <div style={{ position: "relative", zIndex: 1, width: "100%", minHeight: "clamp(5.4rem, 13vw, 7rem)", display: "grid", placeItems: "center", marginBottom: 14 }}>
          <RotatingHeroHeadline />
        </div>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.48, delay: 0.12 }}
          style={{ position: "relative", zIndex: 1, fontSize: 18, color: "rgba(255,255,255,0.72)", marginBottom: 36, maxWidth: 460, lineHeight: 1.6 }}
        >
          Turn ideas into websites in minutes — no coding needed
        </motion.p>

        {/* Prompt box */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.48, delay: 0.2 }}
          style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 660 }}
        >
          <div style={{
            // Frosted glass: translucent fill + heavy backdrop blur + light rim
            background: "linear-gradient(135deg, rgba(255,255,255,0.10), rgba(255,255,255,0.04)) , rgba(15,13,11,0.38)",
            backdropFilter: "blur(24px) saturate(150%)",
            WebkitBackdropFilter: "blur(24px) saturate(150%)",
            border: `1px solid ${detectUrls(prompt).length > 0 ? "#16A34A" : focused ? C.orange : "rgba(255,255,255,0.22)"}`,
            borderRadius: 16,
            boxShadow: focused
              ? `0 0 0 3px rgba(242,91,42,0.18), inset 0 1px 0 rgba(255,255,255,0.18), 0 4px 24px rgba(0,0,0,0.35)`
              : "inset 0 1px 0 rgba(255,255,255,0.14), 0 4px 24px rgba(0,0,0,0.30)",
            transition: "border-color 180ms, box-shadow 180ms",
            overflow: "hidden",
          }}>
            {detectUrls(prompt).length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, padding: "12px 18px 0" }}>
                {detectUrls(prompt).map((u) => (
                  <span key={u} style={{ display: "flex", alignItems: "center", gap: 5, borderRadius: 999, background: "rgba(22,163,74,0.18)", color: "#4ADE80", padding: "3px 10px", fontSize: 12, fontWeight: 500 }}>
                    <Globe style={{ width: 11, height: 11 }} />{u}
                  </span>
                ))}
              </div>
            )}
            <div style={{ padding: "16px 18px 4px" }}>
              <div style={{ position: "relative", minHeight: 24 }}>

                <AnimatedPlaceholder visible={!prompt && !focused} dark />
                <textarea
                  ref={taRef}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSubmit(); } }}
                  rows={1}
                  style={{ width: "100%", resize: "none", background: "transparent", outline: "none", fontSize: 15, color: "#FFFFFF", lineHeight: 1.6, maxHeight: 180, border: "none", padding: 0, display: "block", fontFamily: "inherit" }}
                />
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 14px 12px" }}>
              <button style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 10px", borderRadius: 7, border: "1px solid rgba(255,255,255,0.18)", background: "transparent", fontSize: 13, color: "rgba(255,255,255,0.55)", cursor: "pointer", transition: "all 130ms" }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.4)"; e.currentTarget.style.color = "rgba(255,255,255,0.85)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.18)"; e.currentTarget.style.color = "rgba(255,255,255,0.55)"; }}>
                <Plus style={{ width: 14, height: 14 }} /> Attach
              </button>
              <button
                onClick={handleSubmit}
                disabled={!prompt.trim()}
                style={{ width: 38, height: 38, borderRadius: "50%", background: prompt.trim() ? C.orange : "rgba(255,255,255,0.12)", border: "none", cursor: prompt.trim() ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", transition: "background 150ms" }}
                onMouseEnter={(e) => prompt.trim() && (e.currentTarget.style.background = C.orangeHov)}
                onMouseLeave={(e) => prompt.trim() && (e.currentTarget.style.background = C.orange)}
              >
                <ArrowRight style={{ width: 18, height: 18, color: prompt.trim() ? "#fff" : "rgba(255,255,255,0.4)" }} />
              </button>
            </div>
          </div>

          {/* Category chips */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 18, flexWrap: "wrap" }}>
            {CATEGORY_CHIPS.map((chip) => {
              const Icon = chip.icon;
              return (
                <button
                  key={chip.label}
                  onClick={() => { setPrompt(`Build me a ${chip.label.toLowerCase()}`); setFocused(true); taRef.current?.focus(); }}
                  style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "10px 14px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.20)", background: "linear-gradient(135deg, rgba(255,255,255,0.08), rgba(255,255,255,0.02))", backdropFilter: "blur(18px) saturate(140%)", WebkitBackdropFilter: "blur(18px) saturate(140%)", cursor: "pointer", minWidth: 68, transition: "all 130ms", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.10)" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = C.orange; (e.currentTarget as HTMLElement).style.boxShadow = "0 2px 12px rgba(0,0,0,0.3)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "rgba(255,255,255,0.18)"; (e.currentTarget as HTMLElement).style.boxShadow = "none"; }}
                >
                  <div style={{ width: 30, height: 30, borderRadius: 8, background: "rgba(255,255,255,0.10)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Icon style={{ width: 15, height: 15, color: "rgba(255,255,255,0.65)" }} />
                  </div>
                  <span style={{ fontSize: 12, color: "rgba(255,255,255,0.65)", fontWeight: 500 }}>{chip.label}</span>
                </button>
              );
            })}
          </div>

          {/* Try example prompt */}
          <button
            onClick={tryExample}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 14, fontSize: 13, color: "rgba(255,255,255,0.50)", background: "none", border: "none", cursor: "pointer", transition: "color 130ms" }}
            onMouseEnter={(e) => (e.currentTarget.style.color = "rgba(255,255,255,0.85)")}
            onMouseLeave={(e) => (e.currentTarget.style.color = "rgba(255,255,255,0.50)")}
          >
            <RefreshCw style={{ width: 12, height: 12 }} />
            Try an example prompt
          </button>
        </motion.div>
      </section>

      {/* ══ SHOWCASE STATS — animated proof band ═══════════════════════════════ */}
      <section style={{ position: "relative", background: C.dark, padding: "56px 24px", overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(120deg, rgba(242,91,42,0.14), rgba(167,139,250,0.10), rgba(52,211,153,0.10))", backgroundSize: "220% 220%", animation: "mesh-shift 12s ease-in-out infinite" }} />
        <div style={{ position: "relative", maxWidth: 1100, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 28, textAlign: "center" }}>
          {SHOWCASE_STATS.map((stat, i) => (
            <Reveal key={stat.label} delay={i * 0.09}>
              <motion.div
                whileHover={{ y: -4, scale: 1.03 }}
                transition={{ type: "spring", stiffness: 300, damping: 20 }}
                style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "14px 10px", borderRadius: 16, border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.03)" }}
              >
                <span style={{ fontSize: "clamp(1.9rem,4vw,2.6rem)", fontWeight: 800, letterSpacing: "-0.03em", color: stat.tint, textShadow: `0 0 26px ${stat.tint}55` }}>
                  <CountUp
                    value={stat.value}
                    duration={1.4}
                    format={(n) => `${stat.decimals ? n.toFixed(stat.decimals) : Math.round(n).toLocaleString()}${stat.suffix}`}
                  />
                </span>
                <span style={{ fontSize: 13, fontWeight: 500, color: "rgba(255,255,255,0.55)", letterSpacing: "0.01em" }}>{stat.label}</span>
              </motion.div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ══ COMPANY LOGOS — professional wordmark wall ═════════════════════════ */}
      <section style={{ background: C.bgAlt, borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}`, padding: "34px 0 38px" }}>
        <p style={{ textAlign: "center", fontSize: 11, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(28,25,23,0.40)", marginBottom: 22 }}>
          Trusted by builders at
        </p>
        <div style={{ overflow: "hidden", maskImage: "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)", WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)" }}>
          <div className="flex w-max animate-marquee-x" style={{ gap: 0 }}>
            {LOGOS_ROW.map((name, i) => {
              const mark = LOGO_MARKS[name];
              return (
                <div
                  key={i}
                  style={{
                    display: "flex", alignItems: "center", gap: 10,
                    padding: "0 44px", whiteSpace: "nowrap",
                    color: "rgba(28,25,23,0.45)",
                    transition: "color 160ms, opacity 160ms",
                    cursor: "default",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = "rgba(28,25,23,0.9)")}
                  onMouseLeave={(e) => (e.currentTarget.style.color = "rgba(28,25,23,0.45)")}
                >
                  {mark && (
                    <img
                      src={`https://cdn.simpleicons.org/${mark.slug}/28251d`}
                      alt=""
                      loading="lazy"
                      width={20}
                      height={20}
                      style={{ width: 20, height: 20, objectFit: "contain", display: "block", opacity: 0.75, filter: "grayscale(100%)" }}
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                    />
                  )}
                  <span style={{ fontSize: 17, lineHeight: 1, fontWeight: mark?.weight ?? 700, letterSpacing: mark?.tracking ?? "-0.02em" }}>
                    {name}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══ AD (below hero, before How it works) ═════════════════════════════════ */}
      <div style={{ maxWidth: 1160, margin: "0 auto", padding: "28px 24px 0" }}>
        <AdBanner slot="1234567890" />
      </div>



      {/* ══ HOW IT WORKS ══════════════════════════════════════════════════════════ */}
      <section id="how-it-works" style={{ padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 1160, margin: "0 auto" }}>
          <Reveal>
            <p style={{ textAlign: "center", fontSize: 11, fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase", color: "rgba(28,25,23,0.32)", marginBottom: 10 }}>How it works</p>
            <h2 style={{ textAlign: "center", fontSize: "clamp(1.9rem,4vw,2.8rem)", fontWeight: 800, letterSpacing: "-0.04em", color: C.text, marginBottom: 52 }}>
              Idea to <span className="text-gradient-brand">live site.</span> Three steps.
            </h2>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(292px, 1fr))", gap: 22 }}>
            {HOW_IT_WORKS.map((s, i) => (
              <Reveal key={s.step} delay={i * 0.1}>
                <div className="group"
                  style={{ position: "relative", background: C.white, border: `1px solid ${C.border}`, borderRadius: 18, overflow: "hidden", height: "100%", transition: "transform 260ms ease, box-shadow 260ms ease, border-color 260ms ease" }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.boxShadow = "0 24px 52px -20px rgba(28,25,23,0.42), 0 4px 14px -6px rgba(28,25,23,0.14)";
                    e.currentTarget.style.borderColor = "rgba(28,25,23,0.16)";
                    e.currentTarget.style.transform = "translateY(-6px)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = "none";
                    e.currentTarget.style.borderColor = C.border;
                    e.currentTarget.style.transform = "translateY(0)";
                  }}>
                  {/* Premium image plate — cinematic scrim, glass step chip, slow zoom on hover */}
                  <div style={{ position: "relative", height: 232, overflow: "hidden", background: C.bgAlt }}>
                    <img
                      src={s.photo}
                      alt={s.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-[900ms] ease-out group-hover:scale-[1.07]"
                    />
                    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(14,12,11,0.84) 0%, rgba(14,12,11,0.34) 44%, rgba(14,12,11,0.02) 80%)" }} />
                    <span style={{ position: "absolute", top: 14, left: 14, display: "inline-flex", alignItems: "center", padding: "5px 11px", borderRadius: 999, background: "rgba(255,255,255,0.16)", border: "1px solid rgba(255,255,255,0.30)", backdropFilter: "blur(12px) saturate(150%)", WebkitBackdropFilter: "blur(12px) saturate(150%)", color: "#fff", fontSize: 11, fontWeight: 700, letterSpacing: "0.10em", textTransform: "uppercase" }}>
                      Step {s.step}
                    </span>
                    <span style={{ position: "absolute", bottom: 14, left: 16, right: 16, color: "#fff", fontSize: 13.5, fontWeight: 600, letterSpacing: "-0.01em", textShadow: "0 1px 12px rgba(0,0,0,0.45)" }}>
                      {s.tag}
                    </span>
                  </div>
                  <div style={{ padding: "24px 24px 28px" }}>
                    <h3 style={{ fontSize: 20, fontWeight: 700, color: C.text, marginBottom: 10, letterSpacing: "-0.025em" }}>{s.title}</h3>
                    <p style={{ fontSize: 14.5, color: C.muted, lineHeight: 1.7 }}>{s.desc}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ══ FEATURES ══════════════════════════════════════════════════════════════ */}
      <section id="features" style={{ background: C.bgAlt, borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}`, padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 1160, margin: "0 auto" }}>
          <Reveal>
            <p style={{ textAlign: "center", fontSize: 11, fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase", color: "rgba(28,25,23,0.32)", marginBottom: 10 }}>Features</p>
            <h2 style={{ textAlign: "center", fontSize: "clamp(1.9rem,4vw,2.8rem)", fontWeight: 800, letterSpacing: "-0.04em", color: C.text, marginBottom: 52 }}>
              Everything to ship. Nothing to learn.
            </h2>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 16 }}>
            {[
              { icon: "⚡", title: "Build in 30 seconds",   desc: "Describe any website in plain English. Warp generates every page, component, and style automatically." },
              { icon: "✦",  title: "Fully editable",        desc: "Every part of your site is yours to tweak. No locked templates or vendor lock-in." },
              { icon: "🌐", title: "Instant publishing",    desc: "One click puts your site live on a custom URL — shareable, SEO-ready, and fast." },
              { icon: "🎨", title: "AI design system",      desc: "Warp picks fonts, palettes, and layouts that match your brand — then lets you override everything." },
              { icon: "📱", title: "Mobile-first always",   desc: "Every site is responsive by default. Looks great on any screen without extra work." },
              { icon: "🔌", title: "Plugin ecosystem",      desc: "Connect analytics, forms, payments, and more with built-in plugins." },
            ].map((f, i) => (
              <Reveal key={f.title} delay={i * 0.06}>
                <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 14, padding: "22px 20px", height: "100%", transition: "all 140ms", cursor: "default" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = C.orange; (e.currentTarget as HTMLElement).style.boxShadow = "0 4px 20px rgba(0,0,0,0.08)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "rgba(255,255,255,0.14)"; (e.currentTarget as HTMLElement).style.boxShadow = "none"; }}>
                  <div style={{ fontSize: 26, marginBottom: 12 }}>{f.icon}</div>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 8, letterSpacing: "-0.02em" }}>{f.title}</h3>
                  <p style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.65 }}>{f.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ══ TESTIMONIALS ══════════════════════════════════════════════════════════ */}
      <section style={{ padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 720, margin: "0 auto", textAlign: "center" }}>
          <Reveal>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase", color: "rgba(28,25,23,0.32)", marginBottom: 44 }}>What builders say</p>
          </Reveal>
          <AnimatePresence mode="wait">
            <motion.div key={tIdx} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.32 }}>
              <div style={{ display: "flex", justifyContent: "center", gap: 3, marginBottom: 22 }}>
                {[0,1,2,3,4].map(j => <Star key={j} style={{ width: 16, height: 16, fill: "#F59E0B", color: "#F59E0B" }} />)}
              </div>
              <blockquote style={{ fontSize: "clamp(1.1rem,2.2vw,1.45rem)", fontWeight: 600, color: C.text, lineHeight: 1.55, letterSpacing: "-0.02em", marginBottom: 28 }}>
                "{TESTIMONIALS[tIdx].quote}"
              </blockquote>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                <div style={{ width: 38, height: 38, borderRadius: "50%", background: C.orange, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 700, color: "#fff", marginBottom: 4 }}>
                  {TESTIMONIALS[tIdx].name.charAt(0)}
                </div>
                <span style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{TESTIMONIALS[tIdx].name}</span>
                <span style={{ fontSize: 13, color: C.muted }}>{TESTIMONIALS[tIdx].role}</span>
              </div>
            </motion.div>
          </AnimatePresence>
          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 32 }}>
            {TESTIMONIALS.map((_, j) => (
              <button key={j} onClick={() => setTIdx(j)}
                style={{ width: j === tIdx ? 22 : 6, height: 6, borderRadius: 999, background: j === tIdx ? C.orange : C.border, border: "none", cursor: "pointer", transition: "all 260ms" }} />
            ))}
          </div>
        </div>
      </section>

      {/* ══ PRICING ═══════════════════════════════════════════════════════════════ */}
      <section id="pricing" style={{ background: C.bgAlt, borderTop: `1px solid ${C.border}`, padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 1060, margin: "0 auto" }}>
          <Reveal>
            <p style={{ textAlign: "center", fontSize: 11, fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase", color: "rgba(28,25,23,0.32)", marginBottom: 10 }}>Pricing</p>
            <h2 style={{ textAlign: "center", fontSize: "clamp(1.9rem,4vw,2.8rem)", fontWeight: 800, letterSpacing: "-0.04em", color: C.text, marginBottom: 10 }}>Simple, honest pricing</h2>
            <p style={{ textAlign: "center", fontSize: 16, color: C.muted, marginBottom: 52 }}>Start free. Upgrade when you need more. Cancel anytime.</p>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: 18, maxWidth: 880, margin: "0 auto" }}>
            {PRICING_TIERS.map((tier, i) => (
              <Reveal key={tier.name} delay={i * 0.08}>
                <div style={{ background: tier.highlight ? C.dark : C.white, borderRadius: 16, padding: "30px 26px", border: `1.5px solid ${tier.highlight ? C.dark : C.border}`, position: "relative", height: "100%", display: "flex", flexDirection: "column", transition: "box-shadow 140ms" }}
                  onMouseEnter={(e) => (e.currentTarget.style.boxShadow = "0 8px 28px rgba(0,0,0,0.10)")}
                  onMouseLeave={(e) => (e.currentTarget.style.boxShadow = "none")}>
                  {tier.highlight && (
                    <div style={{ position: "absolute", top: -12, left: "50%", transform: "translateX(-50%)", background: C.orange, color: "#fff", fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", padding: "4px 14px", borderRadius: 999, whiteSpace: "nowrap" }}>
                      Most popular
                    </div>
                  )}
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: tier.highlight ? "#fff" : C.text, marginBottom: 4 }}>{tier.name}</h3>
                  <p style={{ fontSize: 13, color: tier.highlight ? "rgba(255,255,255,0.50)" : C.muted, marginBottom: 18 }}>{tier.desc}</p>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 4, marginBottom: 22 }}>
                    <span style={{ fontSize: "2.2rem", fontWeight: 800, color: tier.highlight ? "#fff" : C.text, letterSpacing: "-0.04em" }}>{tier.price}</span>
                    <span style={{ fontSize: 13, color: tier.highlight ? "rgba(255,255,255,0.42)" : C.muted }}>{tier.period}</span>
                  </div>
                  <ul style={{ listStyle: "none", padding: 0, margin: "0 0 24px", flex: 1, display: "flex", flexDirection: "column", gap: 9 }}>
                    {tier.features.map((f) => (
                      <li key={f} style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13.5, color: tier.highlight ? "rgba(255,255,255,0.72)" : C.muted }}>
                        <Check style={{ width: 14, height: 14, flexShrink: 0, color: C.orange }} />{f}
                      </li>
                    ))}
                  </ul>
                  <button onClick={() => setAuthOpen(true)}
                    style={{ display: "block", width: "100%", textAlign: "center", padding: "11px", borderRadius: 9, fontSize: 14, fontWeight: 700, background: tier.highlight ? C.orange : "transparent", color: tier.highlight ? "#fff" : C.text, border: `1.5px solid ${tier.highlight ? C.orange : C.border}`, cursor: "pointer", transition: "all 140ms" }}
                    onMouseEnter={(e) => { if (!tier.highlight) { e.currentTarget.style.borderColor = C.orange; e.currentTarget.style.color = C.orange; } else { e.currentTarget.style.background = C.orangeHov; } }}
                    onMouseLeave={(e) => { if (!tier.highlight) { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.color = C.text; } else { e.currentTarget.style.background = C.orange; } }}>
                    {tier.cta}
                  </button>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ══ FAQ ════════════════════════════════════════════════════════════════════ */}
      <section id="faq" style={{ padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 660, margin: "0 auto" }}>
          <Reveal>
            <p style={{ textAlign: "center", fontSize: 11, fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase", color: "rgba(28,25,23,0.32)", marginBottom: 10 }}>FAQ</p>
            <h2 style={{ textAlign: "center", fontSize: "clamp(1.9rem,4vw,2.8rem)", fontWeight: 800, letterSpacing: "-0.04em", color: C.text, marginBottom: 44 }}>Questions, answered</h2>
          </Reveal>
          <Reveal delay={0.1}>
            <Accordion type="single" collapsible className="w-full">
              {FAQ_ITEMS.map((item, i) => (
                <AccordionItem key={i} value={`item-${i}`} style={{ borderBottom: `1px solid ${C.border}` }}>
                  <AccordionTrigger style={{ fontSize: 15, fontWeight: 600, color: C.text, padding: "18px 0", textAlign: "left" }}>{item.q}</AccordionTrigger>
                  <AccordionContent style={{ fontSize: 14, color: C.muted, lineHeight: 1.72, paddingBottom: 18 }}>{item.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
        </div>
      </section>

      {/* ══ FINAL CTA ══════════════════════════════════════════════════════════════ */}
      <section style={{ background: C.dark, padding: "clamp(5rem,10vw,8rem) 24px", textAlign: "center" }}>
        <Reveal>
          <h2 style={{ fontSize: "clamp(2.2rem,5vw,3.8rem)", fontWeight: 800, color: "#fff", letterSpacing: "-0.045em", marginBottom: 18 }}>
            Start building today
          </h2>
          <p style={{ fontSize: 16, color: "rgba(255,255,255,0.50)", marginBottom: 36, maxWidth: 420, margin: "0 auto 36px" }}>
            No credit card. No coding. Five free builds to start.
          </p>
          <button onClick={() => setAuthOpen(true)}
            style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "13px 32px", borderRadius: 9, fontSize: 15, fontWeight: 700, background: C.orange, color: "#fff", border: "none", cursor: "pointer", transition: "background 140ms" }}
            onMouseEnter={(e) => (e.currentTarget.style.background = C.orangeHov)}
            onMouseLeave={(e) => (e.currentTarget.style.background = C.orange)}>
            Create free account <ArrowRight style={{ width: 17, height: 17 }} />
          </button>
          <p style={{ marginTop: 18, fontSize: 12, color: "rgba(255,255,255,0.28)" }}>Free forever · No credit card · Live in 30 seconds</p>
        </Reveal>
      </section>

      {/* ══ FOOTER ══════════════════════════════════════════════════════════════════ */}
      <footer style={{ background: C.bg, borderTop: `1px solid ${C.border}`, padding: "28px 24px" }}>
        <div style={{ maxWidth: 1160, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14 }}>
          <WarpNavLogo />
          <p style={{ fontSize: 13, color: C.muted }}>© {new Date().getFullYear()} Warp · AI website builder</p>
          <div style={{ display: "flex", flexWrap: "wrap", columnGap: 18, rowGap: 8, fontSize: 13 }}>
            {[["Pricing", "/pricing"], ["Features", "#features"], ["About", "/about"], ["Docs", "/docs"], ["Getting started", "/docs/getting-started"], ["FAQ", "/faq"], ["Contact", "/contact"], ["Showcase", "/showcase"], ["Privacy", "/privacy"], ["Terms", "/terms"], ["Advertising", "/adsense-policy"]].map(([label, href]) => (
              <a key={label} href={href} style={{ color: C.muted, textDecoration: "none", transition: "color 120ms" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = C.text)}
                onMouseLeave={(e) => (e.currentTarget.style.color = C.muted)}>{label}</a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}

// ─── AUTHENTICATED HOME — Replit dashboard style ──────────────────────────────

function AuthenticatedHome() {
  const navigate   = useNavigate();
  const queryClient = useQueryClient();
  const { user }   = useAuth();
  const ensure     = useEnsureSetup();
  const create     = useServerFn(createProject);
  const analyze    = useServerFn(analyzePrompt);
  const { data: me } = useMe(!!user);
  const projectsQ  = useQuery({ queryKey: ["projects"], queryFn: () => listProjects(), enabled: !!user });

  const [prompt, setPrompt]           = useState("");
  const [focused, setFocused]         = useState(false);
  const [submitting, setSubmitting]   = useState(false);
  const [analyzing, setAnalyzing]     = useState(false);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [pluginsOpen, setPluginsOpen] = useState(false);
  const [plusOpen, setPlusOpen]       = useState(false);
  const [ghOpen, setGhOpen]           = useState(false);

  const [modelOpen, setModelOpen]     = useState(false);
  const [providersOpen, setProvidersOpen] = useState(false);
  const [selectedModel, setSelectedModel] = useState<AIModel>(DEFAULT_MODEL_ID);
  const [clarifying, setClarifying]   = useState<ClarifyState | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const fileRef = useRef<HTMLInputElement>(null);
  const taRef   = useRef<HTMLTextAreaElement>(null);
  const redeemReferral = useRedeemReferral();
  const touch = useServerFn(touchActivity);
  const { connected, toggle, connectedList } = useConnectedPlugins();
  const credits      = me?.credits?.balance ?? null;
  const modelUnlocked = (me?.profile?.plan ?? "free") !== "free";
  const currentModel = MODEL_OPTIONS.find((m) => m.id === selectedModel) ?? MODEL_OPTIONS[0];
  const busy         = submitting || analyzing;
  const displayName  = me?.profile?.display_name ?? "you";

  useEffect(() => {
    const stored = localStorage.getItem(MODEL_STORAGE_KEY) as AIModel | null;
    if (stored && MODEL_OPTIONS.some((m) => m.id === stored)) setSelectedModel(stored);
    const saved = localStorage.getItem("warp_pending_prompt");
    if (saved) { setPrompt(saved); localStorage.removeItem("warp_pending_prompt"); }
  }, []);

  useEffect(() => {
    if (!user) return;
    (async () => {
      await ensure().catch(() => {});
      await touch().catch(() => {});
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
    if (ta) { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 180) + "px"; }
  }, [prompt]);

  function selectModel(id: AIModel) {
    if (!canUseModel(id, { isPro: modelUnlocked, email: user?.email })) { toast.error("Max mode is available on Pro."); return; }
    setSelectedModel(id); localStorage.setItem(MODEL_STORAGE_KEY, id); setModelOpen(false);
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
      if (spent > 0) toast.success(`−${spent} credits`);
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
    const ctx  = answers.map((x) => `- ${x.q}: ${x.a}`).join("\n");
    const full = buildResolvedPrompt(`${clarifying.pendingPrompt}\n\nUser preferences:\n${ctx}`);
    setClarifying(null);
    await navigateToWorkspace(full);
  }
  function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length) { setAttachments((p) => [...p, ...files.map((f) => f.name)].slice(0, 5)); toast.success(`${files.length} file(s) attached`); }
    e.target.value = "";
  }

  const sideW = sidebarOpen ? 220 : 62;

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: C.bg }}>

      {/* ── SIDEBAR ── */}
      <aside style={{
        width: sideW, flexShrink: 0, background: C.white, borderRight: `1px solid ${C.border}`,
        display: "flex", flexDirection: "column", position: "fixed", top: 0, bottom: 0, left: 0, zIndex: 40,
        transition: "width 200ms ease", overflow: "hidden",
      }}>
        {/* Logo row */}
        <div style={{ height: 54, padding: "0 12px", borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", flexShrink: 0 }}>
          <Link to="/" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 9, overflow: "hidden" }}>
            <div style={{ width: 28, height: 28, borderRadius: 7, background: C.orange, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M4 5L6 11L8 7.5L10 11L12 5" stroke="white" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </div>
            {sidebarOpen && <span style={{ fontSize: 16, fontWeight: 800, color: C.text, letterSpacing: "-0.3px", whiteSpace: "nowrap" }}>Warp</span>}
          </Link>
        </div>

        {/* Nav links */}
        <nav style={{ flex: 1, padding: "10px 8px", display: "flex", flexDirection: "column", gap: 2, overflowY: "auto" }}>
          {[
            { label: "Home",        icon: Home,       to: "/"         },
            { label: "My Projects", icon: FolderOpen, to: "/showcase" },
            { label: "Templates",   icon: LayoutGrid, to: "/pricing"  },
            { label: "Badges",      icon: Trophy,     to: "/badges"   },
            { label: "Agent",       icon: Bot,        to: "/agent",   badge: "New" },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.label} to={item.to}
                style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 10px", borderRadius: 8, textDecoration: "none", color: C.muted, transition: "all 120ms", whiteSpace: "nowrap" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = C.bgAlt; (e.currentTarget as HTMLElement).style.color = C.text; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = "transparent"; (e.currentTarget as HTMLElement).style.color = C.muted; }}>
                <Icon style={{ width: 17, height: 17, flexShrink: 0 }} />
                {sidebarOpen && <span style={{ fontSize: 14, fontWeight: 500 }}>{item.label}</span>}
                {sidebarOpen && item.badge && (
                  <span style={{ marginLeft: "auto", background: C.orange, color: "#fff", fontSize: 10, fontWeight: 700, padding: "1px 7px", borderRadius: 999 }}>{item.badge}</span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom: credits + user */}
        <div style={{ padding: "8px 8px 12px", borderTop: `1px solid ${C.border}`, display: "flex", flexDirection: "column", gap: 5 }}>
          {credits !== null && sidebarOpen && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 10px", borderRadius: 8, background: C.bgAlt }}>
              <Zap style={{ width: 13, height: 13, color: C.orange, flexShrink: 0 }} />
              <span style={{ fontSize: 12, color: C.muted }}><strong style={{ color: C.text }}>{credits}</strong> credits left</span>
            </div>
          )}
          <div style={{ padding: "4px 6px", display: "flex", alignItems: "center", gap: 8 }}>
            <UserMenu />
            {sidebarOpen && (
              <span style={{ fontSize: 13, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                {displayName}
              </span>
            )}
          </div>
        </div>
      </aside>

      {/* ── MAIN ── */}
      <main style={{ flex: 1, marginLeft: sideW, transition: "margin-left 200ms ease", minHeight: "100vh", display: "flex", flexDirection: "column", position: "relative" }}>
        <AetherBackground overlayGradient="linear-gradient(135deg, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.30) 100%)" />

        {/* Top bar */}
        <div style={{ height: 54, borderBottom: "1px solid rgba(255,255,255,0.12)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 20px", background: "rgba(10,8,6,0.55)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", position: "sticky", top: 0, zIndex: 30 }}>
          <button onClick={() => setSidebarOpen((o) => !o)}
            style={{ padding: "7px", borderRadius: 8, border: "none", background: "transparent", cursor: "pointer", color: "rgba(255,255,255,0.65)", display: "flex", alignItems: "center", transition: "background 120ms" }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.10)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}>
            <LayoutGrid style={{ width: 17, height: 17 }} />
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <WhatsNewBell enabled={!!user} className="!text-white/70 hover:!bg-white/10 hover:!text-white" />
          <Link to="/pricing"
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.22)", fontSize: 13, fontWeight: 600, color: "rgba(255,255,255,0.85)", textDecoration: "none", background: "rgba(255,255,255,0.08)", transition: "all 130ms" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = C.orange; (e.currentTarget as HTMLElement).style.color = C.orange; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "rgba(255,255,255,0.22)"; (e.currentTarget as HTMLElement).style.color = "rgba(255,255,255,0.85)"; }}>
            <Zap style={{ width: 12, height: 12 }} /> Upgrade
          </Link>
          </div>
        </div>
        <BroadcastPopup enabled={!!user} />
        <BadgeUnlockWatcher enabled={!!user} />

        <PluginsDialog open={pluginsOpen} onOpenChange={setPluginsOpen} connected={connected} onToggle={toggle} />
        <ProviderModal open={providersOpen} onClose={() => setProvidersOpen(false)} />
        <GithubDialog
          open={ghOpen}
          onOpenChange={setGhOpen}
          onImported={(projectId) =>
            navigate({ to: "/workspace/$projectId", params: { projectId }, search: {} })
          }
        />

        {/* Hero prompt area */}
        <div style={{ flex: "1 0 auto", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "48px 24px 36px", position: "relative", zIndex: 1 }}>
          <div style={{ width: "100%", maxWidth: 680 }}>
            <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.48 }}>
              <h1 style={{ textAlign: "center", fontSize: "clamp(2rem,5vw,3.2rem)", fontWeight: 800, letterSpacing: "-0.04em", color: "#FFFFFF", marginBottom: 10 }}>
                What will you build?
              </h1>
              <p style={{ textAlign: "center", fontSize: 16, color: "rgba(255,255,255,0.65)", marginBottom: 26 }}>
                Describe your idea and Warp will build it in seconds.
              </p>

              {/* Prompt box */}
              <div style={{
                // Frosted glass: translucent fill + heavy backdrop blur + light rim
                // (same recipe as the public landing page hero prompt box).
                background: "linear-gradient(135deg, rgba(255,255,255,0.09), rgba(255,255,255,0.03)) , rgba(12,10,8,0.62)",
                backdropFilter: "blur(24px) saturate(150%)",
                WebkitBackdropFilter: "blur(24px) saturate(150%)",
                border: `1px solid ${detectUrls(prompt).length > 0 ? "#16A34A" : focused ? C.orange : "rgba(255,255,255,0.20)"}`,
                borderRadius: 14,
                boxShadow: focused
                  ? `0 0 0 3px rgba(242,91,42,0.18), inset 0 1px 0 rgba(255,255,255,0.14), 0 4px 24px rgba(0,0,0,0.40)`
                  : "inset 0 1px 0 rgba(255,255,255,0.10), 0 4px 24px rgba(0,0,0,0.35)",
                transition: "border-color 180ms, box-shadow 180ms",
                overflow: "visible",
                position: "relative",
                zIndex: 30,
                marginBottom: 10,
              }}>
                {detectUrls(prompt).length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, padding: "10px 14px 0" }}>
                    {detectUrls(prompt).map((u) => (
                      <span key={u} style={{ display: "flex", alignItems: "center", gap: 5, borderRadius: 999, background: "rgba(22,163,74,0.18)", color: "#4ADE80", padding: "3px 10px", fontSize: 12, fontWeight: 500 }}>
                        <Globe style={{ width: 11, height: 11 }} />{u}
                      </span>
                    ))}
                    <span style={{ fontSize: 11, color: "rgba(255,255,255,0.5)" }}>
                      The agent will open this site and screenshot it
                    </span>
                  </div>
                )}
                {connectedList.length > 0 && (

                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "10px 14px 0" }}>
                    {connectedList.map((p) => { const Icon = p.icon; return (
                      <span key={p.id} style={{ display: "flex", alignItems: "center", gap: 5, borderRadius: 999, background: "rgba(255,255,255,0.10)", padding: "3px 10px 3px 8px", fontSize: 12, color: "rgba(255,255,255,0.70)" }}>
                        <Icon style={{ width: 11, height: 11 }} />{p.name}
                        <button onClick={() => toggle(p.id)} style={{ marginLeft: 2, background: "none", border: "none", cursor: "pointer", color: "rgba(255,255,255,0.50)", display: "flex", padding: 0 }}><X style={{ width: 10, height: 10 }} /></button>
                      </span>
                    ); })}
                  </div>
                )}
                {attachments.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "10px 14px 0" }}>
                    {attachments.map((a, i) => (
                      <span key={i} style={{ display: "flex", alignItems: "center", gap: 5, borderRadius: 8, background: "rgba(255,255,255,0.10)", padding: "4px 8px", fontSize: 12, color: "rgba(255,255,255,0.70)" }}>
                        {a}<button onClick={() => setAttachments((p) => p.filter((_, idx) => idx !== i))} style={{ background: "none", border: "none", cursor: "pointer", display: "flex", padding: 0 }}><X style={{ width: 10, height: 10 }} /></button>
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ padding: "14px 16px 6px" }}>
                  <div style={{ position: "relative", minHeight: 24 }}>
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
                      className="w-full resize-none bg-transparent outline-none text-[15px] text-white max-h-[180px]"
                      options={MENTION_OPTIONS}
                    />
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", borderTop: "1px solid rgba(255,255,255,0.10)", padding: "7px 12px" }}>
                  <input ref={fileRef} type="file" multiple accept="image/*,.pdf,.txt,.md" style={{ display: "none" }} onChange={onFiles} />
                  <div style={{ position: "relative" }}>
                    <button onClick={() => setPlusOpen((o) => !o)} aria-expanded={plusOpen}
                       style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 7, border: "none", background: plusOpen ? "rgba(255,255,255,0.12)" : "transparent", fontSize: 13, color: "rgba(255,255,255,0.55)", cursor: "pointer", transition: "background 120ms" }}
                       onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.10)")} onMouseLeave={(e) => (e.currentTarget.style.background = plusOpen ? "rgba(255,255,255,0.12)" : "transparent")}>
                       <Plus style={{ width: 13, height: 13, transform: plusOpen ? "rotate(45deg)" : "none", transition: "transform 150ms" }} /> Add
                    </button>
                    <AnimatePresence>
                      {plusOpen && (
                        <motion.div initial={{ opacity: 0, y: 6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.97 }} transition={{ duration: 0.14 }}
                          style={{ position: "absolute", bottom: "calc(100% + 8px)", left: 0, width: 240, background: "#16120F", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 12, padding: 6, boxShadow: "0 18px 48px rgba(0,0,0,0.70)", zIndex: 200 }}>
                          {[
                            { icon: Plus, label: "Attach files", sub: "Images, PDFs, notes", run: () => fileRef.current?.click() },
                            { icon: Sparkles, label: "Add a skill", sub: "Plugins & integrations", run: () => setPluginsOpen(true) },
                            { icon: Github, label: "Connect GitHub", sub: "Import a repository", run: () => setGhOpen(true) },
                          ].map((item) => {
                            const Icon = item.icon;
                            return (
                              <button key={item.label} onClick={() => { setPlusOpen(false); item.run(); }}
                                style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, padding: "9px 10px", borderRadius: 9, border: "none", background: "transparent", cursor: "pointer", textAlign: "left", transition: "background 110ms" }}
                                onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.08)")} onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
                                <Icon style={{ width: 15, height: 15, color: "rgba(255,255,255,0.75)", flexShrink: 0 }} />
                                <span style={{ minWidth: 0 }}>
                                  <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#fff" }}>{item.label}</span>
                                  <span style={{ display: "block", fontSize: 11, color: "rgba(255,255,255,0.50)" }}>{item.sub}</span>
                                </span>
                              </button>
                            );
                          })}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <button onClick={() => setPluginsOpen(true)}
                     style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 7, border: "none", background: "transparent", fontSize: 13, color: "rgba(255,255,255,0.55)", cursor: "pointer", transition: "background 120ms" }}
                     onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.10)")} onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
                    Plugins
                    {connectedList.length > 0 && <span style={{ background: C.orange, color: "#fff", fontSize: 10, fontWeight: 700, padding: "1px 5px", borderRadius: 999 }}>{connectedList.length}</span>}
                  </button>

                  <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
                    {/* Model picker */}
                    <div style={{ position: "relative" }}>
                      <button onClick={() => setModelOpen((o) => !o)}
                         style={{ display: "flex", alignItems: "center", gap: 4, padding: "5px 10px", borderRadius: 7, border: "1px solid rgba(255,255,255,0.18)", background: "transparent", fontSize: 12, color: "rgba(255,255,255,0.65)", cursor: "pointer" }}>
                        {currentModel.label} <ChevronDown style={{ width: 11, height: 11 }} />
                      </button>
                      <AnimatePresence>
                        {modelOpen && (
                          <motion.div initial={{ opacity: 0, y: -4, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.97 }} transition={{ duration: 0.13 }}
                             style={{ position: "absolute", bottom: "calc(100% + 6px)", right: 0, width: 280, maxHeight: 420, overflowY: "auto", background: "#16120F", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 10, padding: 6, boxShadow: "0 18px 48px rgba(0,0,0,0.70)", zIndex: 200 }}>
                            {MODEL_OPTIONS.map((m) => (
                              <button key={m.id} onClick={() => selectModel(m.id)} disabled={m.locked && !modelUnlocked}
                                style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", padding: "8px 10px", borderRadius: 8, border: "none", background: "transparent", cursor: "pointer", textAlign: "left", transition: "background 110ms" }}
                                 onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.08)")} onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
                                <div>
                                   <div style={{ fontSize: 13, fontWeight: 600, color: "#fff", display: "flex", alignItems: "center", gap: 6 }}>
                                     {m.label}
                                     {m.locked && !modelUnlocked && <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.4, textTransform: "uppercase", color: C.orange, border: `1px solid ${C.orange}`, borderRadius: 999, padding: "1px 6px" }}>Pro</span>}
                                   </div>
                                   <div style={{ fontSize: 11, color: "rgba(255,255,255,0.50)" }}>{m.sub}</div>
                                </div>
                                {selectedModel === m.id && <div style={{ width: 6, height: 6, borderRadius: "50%", background: C.orange }} />}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => { setProvidersOpen(true); setModelOpen(false); }}
                              style={{ marginTop: 4, display: "flex", width: "100%", alignItems: "center", gap: 8, borderTop: "1px solid rgba(255,255,255,0.12)", padding: "9px 10px 6px", borderRadius: 8, border: "none", borderTopWidth: 1, background: "transparent", cursor: "pointer", textAlign: "left", fontSize: 12, fontWeight: 500, color: "rgba(255,255,255,0.60)", transition: "background 110ms, color 110ms" }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; e.currentTarget.style.color = "#fff"; }}
                              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "rgba(255,255,255,0.60)"; }}
                            >
                              <Plug style={{ width: 13, height: 13 }} /> Connect a provider… (free)
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Submit */}
                    <button onClick={() => submit()} disabled={!prompt.trim() || busy}
                      style={{ width: 36, height: 36, borderRadius: "50%", background: prompt.trim() && !busy ? C.orange : "rgba(255,255,255,0.12)", border: "none", cursor: prompt.trim() && !busy ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", transition: "background 150ms" }}
                      onMouseEnter={(e) => prompt.trim() && !busy && (e.currentTarget.style.background = C.orangeHov)}
                      onMouseLeave={(e) => prompt.trim() && !busy && (e.currentTarget.style.background = C.orange)}>
                      {busy
                        ? <motion.span
                            style={{ width: 11, height: 11, borderRadius: "50%", background: "#fff", boxShadow: "0 0 14px rgba(255,255,255,0.9)" }}
                            animate={{ scale: [0.75, 1.15, 0.75], opacity: [0.6, 1, 0.6] }}
                            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }} />
                        : <ArrowUp style={{ width: 15, height: 15, color: prompt.trim() ? "#fff" : "rgba(255,255,255,0.35)" }} />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Thinking — pure glow, no spinner */}
              <AnimatePresence>
                {busy && (
                  <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 10 }}>
                    <span style={{ position: "relative", width: 18, height: 18, display: "inline-block" }}>
                      {[0, 0.5, 1].map((d) => (
                        <motion.span key={d} style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "radial-gradient(circle, rgba(242,91,42,0.65) 0%, transparent 70%)" }}
                          animate={{ scale: [0.6, 1.7, 0.6], opacity: [0.6, 0, 0.6] }}
                          transition={{ duration: 2.4, repeat: Infinity, delay: d, ease: "easeInOut" }} />
                      ))}
                      <motion.span style={{ position: "absolute", inset: "30%", borderRadius: "50%", background: C.orange, boxShadow: `0 0 16px ${C.orange}` }}
                        animate={{ scale: [0.85, 1.15, 0.85] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }} />
                    </span>
                    <motion.span style={{ fontSize: 14, fontWeight: 500, color: "rgba(255,255,255,0.85)" }}
                      animate={{ opacity: [0.55, 1, 0.55] }} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}>
                      {analyzing ? "Thinking through your idea" : "Setting up your workspace"}
                    </motion.span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Suggestion chips */}
              {!clarifying && (
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 4 }}>
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => { setPrompt(s); submit(s); }} disabled={busy}
                       style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(12,10,8,0.55)", backdropFilter: "blur(8px)", fontSize: 13, color: "rgba(255,255,255,0.65)", cursor: "pointer", transition: "all 120ms" }}
                       onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = C.orange; (e.currentTarget as HTMLElement).style.color = "#fff"; }}
                       onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "rgba(255,255,255,0.18)"; (e.currentTarget as HTMLElement).style.color = "rgba(255,255,255,0.65)"; }}>
                      {s}
                    </button>
                  ))}
                </div>
              )}

              {/* Clarify panel */}
              <AnimatePresence>
                {clarifying && (
                  <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }}
                     style={{ marginTop: 12, background: "rgba(12,10,8,0.72)", backdropFilter: "blur(18px)", WebkitBackdropFilter: "blur(18px)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 14, padding: 20, textAlign: "left" }}>
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 14 }}>
                       <p style={{ fontSize: 14, color: "rgba(255,255,255,0.65)", lineHeight: 1.6, maxWidth: 480 }}>{clarifying.intro}</p>
                      <div style={{ display: "flex", gap: 7, flexShrink: 0 }}>
                        <button onClick={autoAnswer} style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", borderRadius: 8, background: "rgba(255,255,255,0.10)", border: "none", fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,0.85)", cursor: "pointer" }}>
                         <Wand2 style={{ width: 12, height: 12 }} /> Auto-answer
                        </button>
                         <button onClick={() => setClarifying(null)} style={{ display: "grid", placeItems: "center", width: 28, height: 28, borderRadius: 8, border: "none", background: "rgba(255,255,255,0.10)", cursor: "pointer", color: "rgba(255,255,255,0.55)" }}>
                          <X style={{ width: 13, height: 13 }} />
                        </button>
                      </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                      {clarifying.questions.map((q, qi) => (
                        <div key={qi}>
                           <p style={{ fontSize: 14, fontWeight: 600, color: "#fff", marginBottom: 8 }}>{q.question}</p>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                            {q.options.map((opt, oi) => {
                              const selected  = clarifying.answers[qi] === opt;
                              const suggested = oi === q.suggested && clarifying.answers[qi] === null;
                              return (
                                <button key={oi} onClick={() => selectAnswer(qi, opt)}
                                   style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 13px", borderRadius: 999, fontSize: 13, border: `1px solid ${selected ? C.orange : "rgba(255,255,255,0.18)"}`, background: selected ? "rgba(242,91,42,0.15)" : "transparent", color: selected ? C.orange : "rgba(255,255,255,0.65)", cursor: "pointer", transition: "all 110ms" }}>
                                  {selected && <Check style={{ width: 12, height: 12 }} />}
                                  {opt}
                                   {suggested && !selected && <span style={{ fontSize: 10, background: "rgba(255,255,255,0.10)", borderRadius: 999, padding: "1px 6px", color: "rgba(255,255,255,0.50)" }}>suggested</span>}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 16 }}>
                       <p style={{ fontSize: 12, color: "rgba(255,255,255,0.50)" }}>
                        {clarifying.answers.every((a) => a !== null) ? "All answered — ready!" : `${clarifying.answers.filter((a) => a !== null).length} / ${clarifying.questions.length} answered`}
                      </p>
                      <button onClick={buildWithAnswers} disabled={submitting}
                        style={{ display: "flex", alignItems: "center", gap: 7, padding: "8px 20px", borderRadius: 8, background: C.orange, color: "#fff", fontSize: 14, fontWeight: 600, border: "none", cursor: "pointer", opacity: submitting ? 0.72 : 1 }}>
                        {submitting ? <Loader2 style={{ width: 13, height: 13 }} className="animate-spin" /> : <ArrowUp style={{ width: 13, height: 13 }} />}
                        Build Now
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </div>
        </div>

        {/* Recent projects */}
        {projectsQ.data && projectsQ.data.length > 0 && (
          <div style={{ padding: "0 24px 48px", maxWidth: 680, margin: "0 auto", width: "100%", position: "relative", zIndex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
               <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.13em", color: "rgba(255,255,255,0.45)" }}>Recent projects</p>
              <Link to="/showcase" style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "rgba(255,255,255,0.45)", textDecoration: "none", transition: "color 120ms" }}
                 onMouseEnter={(e) => (e.currentTarget.style.color = "#fff")} onMouseLeave={(e) => (e.currentTarget.style.color = "rgba(255,255,255,0.45)")}>
                View all <ExternalLink style={{ width: 11, height: 11 }} />
              </Link>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 10 }}>
              {projectsQ.data.slice(0, 6).map((p) => (
                <Link key={p.id} to="/workspace/$projectId" params={{ projectId: p.id }} search={{}}
                   style={{ borderRadius: 12, border: "1px solid rgba(255,255,255,0.14)", background: "rgba(12,10,8,0.60)", backdropFilter: "blur(10px)", padding: "13px 15px", textDecoration: "none", display: "block", transition: "all 120ms" }}
                   onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = C.orange; (e.currentTarget as HTMLElement).style.boxShadow = "0 3px 16px rgba(0,0,0,0.40)"; }}
                   onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "rgba(255,255,255,0.14)"; (e.currentTarget as HTMLElement).style.boxShadow = "none"; }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, marginBottom: 4 }}>
                    <h3 style={{ fontSize: 13, fontWeight: 600, color: "#fff", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</h3>
                    {p.published
                      ? <span style={{ display: "flex", alignItems: "center", gap: 3, borderRadius: 999, background: "rgba(34,197,94,0.10)", border: "1px solid rgba(34,197,94,0.22)", padding: "2px 7px", fontSize: 10, fontWeight: 600, color: "#16a34a", whiteSpace: "nowrap" }}><Globe style={{ width: 9, height: 9 }} />Live</span>
                      : <span style={{ borderRadius: 999, background: "rgba(255,255,255,0.10)", padding: "2px 7px", fontSize: 10, color: "rgba(255,255,255,0.50)", textTransform: "capitalize", whiteSpace: "nowrap" }}>{p.status}</span>}
                  </div>
                   <p style={{ fontSize: 12, color: "rgba(255,255,255,0.50)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.prompt || "No description"}</p>
                </Link>
              ))}
            </div>
          </div>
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
      <div style={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", background: C.bg }}>
        <Loader2 style={{ width: 30, height: 30, color: C.orange }} className="animate-spin" />
      </div>
    );
  }
  return user ? <AuthenticatedHome /> : <PublicLanding user={user} loading={loading} />;
}
