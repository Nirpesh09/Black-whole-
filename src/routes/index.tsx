import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  motion, AnimatePresence, useInView, useScroll, useTransform,
} from "framer-motion";
import { toast } from "sonner";
import {
  ArrowRight, Loader2, Plus, Globe, RefreshCw, Github, Star,
  Sparkles, Users, Zap, Layers, Share2, Shield, MousePointer2,
  Palette, PenTool, ChevronDown,
} from "lucide-react";
import { CountUp } from "@/components/dashboard/count-up";
import { GithubDialog } from "@/components/github/GithubDialog";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { UserMenu } from "@/components/cosmic/user-menu";
import { detectUrls } from "@/components/agent/ComposerPlus";
import { useAuth } from "@/hooks/use-auth";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { WarpLogo } from "@/components/WarpLogo";
import { FlowerField3D } from "@/components/cosmic/flower-field-3d";
import { LiveWhiteboard } from "@/components/home/LiveWhiteboard";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Black Hole — The Live Collaborative Whiteboard | blackwhole.online" },
      { name: "description", content: "Black Hole is a real-time collaborative whiteboard. Brainstorm, diagram, and design together on an infinite canvas — describe an idea and watch it come to life with your whole team." },
      { property: "og:title", content: "Black Hole — The Live Collaborative Whiteboard" },
      { property: "og:description", content: "Brainstorm, diagram, and design together on an infinite canvas in real time." },
      { property: "og:image", content: "https://blackwhole.online/og-image.jpg" },
      { name: "twitter:image", content: "https://blackwhole.online/og-image.jpg" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/" }],
  }),
  component: HomePage,
});

// ─── Tokens ─────────────────────────────────────────────────────────────────
// C = auth modal (kept). T = light professional page.

const C = {
  text: "#101010", muted: "#6B7280", border: "rgba(15,23,42,0.10)",
  white: "#FFFFFF", green: "#16A34A", greenHov: "#15803D",
} as const;

const T = {
  ink: "#0B1220", body: "#4B5563", faint: "#94A3B8",
  line: "rgba(15,23,42,0.08)", paper: "#FFFFFF", soft: "#F5F8F6",
  green: "#16A34A", greenDark: "#15803D", sky: "#0EA5E9",
  violet: "#7C3AED", amber: "#F59E0B",
} as const;

// ─── Constants ─────────────────────────────────────────────────────────────

const PLACEHOLDER_CYCLE = [
  "A product roadmap for Q3…",
  "A user-journey flow for checkout…",
  "A brainstorm board for our offsite…",
  "A system architecture diagram…",
  "A wireframe for the new dashboard…",
  "A retro board for last sprint…",
  "A mind map for my thesis…",
  "A kanban board for the launch…",
];

const CATEGORY_CHIPS = [
  { label: "Brainstorm", icon: Sparkles },
  { label: "Flowchart", icon: Share2 },
  { label: "Wireframe", icon: PenTool },
  { label: "Mind map", icon: Layers },
  { label: "Kanban", icon: Palette },
];

const EXAMPLE_PROMPTS = [
  "A product roadmap board with three swimlanes",
  "A user-journey flow for our onboarding",
  "A brainstorm canvas for our team offsite",
  "A system architecture diagram with services",
  "A retro board: start, stop, continue",
];

const HERO_MESSAGES = [
  "Think together, in real time.",
  "Your team's infinite canvas.",
  "From idea to diagram in seconds.",
  "Where great ideas take shape.",
];

const STATS: { value: number; suffix: string; label: string; tint: string; decimals?: number }[] = [
  { value: 2400000, suffix: "+", label: "Boards created", tint: T.green },
  { value: 190, suffix: "+", label: "Countries", tint: T.sky },
  { value: 99.9, suffix: "%", label: "Uptime", tint: T.violet, decimals: 1 },
  { value: 4.9, suffix: "/5", label: "Average rating", tint: T.amber, decimals: 1 },
];

const FEATURES = [
  { icon: Users, title: "Real-time multiplayer", desc: "See every cursor, edit, and comment the instant it happens. Your whole team on one living canvas — no refreshes, no conflicts." },
  { icon: Sparkles, title: "AI that draws for you", desc: "Describe a board in plain English and watch it assemble — sticky notes, flows, diagrams, and layouts generated in seconds." },
  { icon: Layers, title: "Infinite canvas", desc: "Zoom from a single sticky note to an org-wide map. Frames, sections, and smart layers keep everything organized." },
  { icon: Share2, title: "Share anything", desc: "One link shares a board, a frame, or a live presentation. Fine-grained permissions keep the right people in." },
  { icon: Zap, title: "Lightning fast", desc: "Built on a realtime engine that stays buttery smooth with thousands of objects and dozens of collaborators." },
  { icon: Shield, title: "Enterprise-ready", desc: "SSO, SCIM, audit logs, and SOC 2 compliance. Your ideas stay private, secure, and always yours." },
];

const HOW_IT_WORKS = [
  { step: "01", title: "Describe or draw", desc: "Start with a prompt or a blank canvas. Sketch freely, drop sticky notes, or let AI scaffold the whole board." },
  { step: "02", title: "Collaborate live", desc: "Invite your team with a link. Everyone edits together in real time — cursors, comments, and reactions included." },
  { step: "03", title: "Ship the outcome", desc: "Turn the board into a flow, a doc, or a presentation. Export, embed, or present without leaving the canvas." },
];

const TESTIMONIALS = [
  { name: "Sarah K.", role: "Design Lead, Northwind", quote: "Black Hole replaced three tools for us. Our whole team ideates on one canvas and the AI scaffolding saves hours every week." },
  { name: "Marcus T.", role: "PM, Lattice", quote: "Remote workshops finally feel alive. Watching everyone's cursor move in real time completely changed how we run sessions." },
  { name: "Priya M.", role: "Founder, Kiteworks", quote: "I described our roadmap in one sentence and had a beautiful board in seconds. It's genuinely magical." },
  { name: "James O.", role: "Eng Manager, Vercel", quote: "Fast, smooth, and reliable even with fifty people on a board. It's the whiteboard we always wished we had." },
];

const FAQ_ITEMS = [
  { q: "Is Black Hole really free to start?", a: "Yes. The Starter plan gives you unlimited personal boards and up to 3 collaborators with no credit card required. Upgrade anytime for larger teams and advanced features." },
  { q: "How does real-time collaboration work?", a: "Every change syncs instantly across all participants through our realtime engine. You'll see live cursors, selections, comments, and edits with sub-100ms latency anywhere in the world." },
  { q: "What can the AI actually build?", a: "Describe a board in plain English and the AI generates sticky notes, flowcharts, mind maps, wireframes, diagrams, and full layouts — all fully editable on the canvas." },
  { q: "Can I use my own tools alongside it?", a: "Absolutely. Embed Figma, Loom, docs, and live websites directly on the canvas, and connect Slack, Jira, and more through integrations." },
  { q: "Is my data secure?", a: "We're SOC 2 Type II compliant with SSO, SCIM, encryption in transit and at rest, and granular sharing controls. You own everything you create." },
];

const COMPANIES = ["Atlassian", "Coinbase", "Duolingo", "Google", "Spotify", "Shopify", "Stripe", "Vercel", "Linear", "Figma", "Notion", "GitHub"];
const LOGOS_ROW = [...COMPANIES, ...COMPANIES, ...COMPANIES];
const LOGO_MARKS: Record<string, { slug: string; weight?: number; tracking?: string }> = {
  Atlassian: { slug: "atlassian", weight: 700 }, Coinbase: { slug: "coinbase", weight: 500 },
  Duolingo: { slug: "duolingo", weight: 800 }, Google: { slug: "google", weight: 500 },
  Spotify: { slug: "spotify", weight: 700 }, Shopify: { slug: "shopify", weight: 700 },
  Stripe: { slug: "stripe", weight: 700 }, Vercel: { slug: "vercel", weight: 600 },
  Linear: { slug: "linear", weight: 600 }, Figma: { slug: "figma", weight: 600 },
  Notion: { slug: "notion", weight: 600 }, GitHub: { slug: "github", weight: 600 },
};

// ─── Utilities ───────────────────────────────────────────────────────────────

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

function AnimatedPlaceholder({ visible }: { visible: boolean }) {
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
          initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.22 }}
          style={{ pointerEvents: "none", position: "absolute", left: 0, top: 0, fontSize: 15, lineHeight: 1.6, userSelect: "none", color: "rgba(255,255,255,0.55)" }}
        >
          {PLACEHOLDER_CYCLE[idx]}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

function RotatingHeroHeadline() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex((c) => (c + 1) % HERO_MESSAGES.length), 3400);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.h1
        key={index}
        initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        exit={{ opacity: 0, y: -20, filter: "blur(8px)" }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        aria-live="polite"
        style={{
          margin: 0, fontSize: "clamp(2.4rem, 6vw, 4.6rem)", fontWeight: 800,
          letterSpacing: "-0.03em", lineHeight: 1.05, color: "#fff",
          textShadow: "0 2px 30px rgba(0,0,0,0.35), 0 1px 4px rgba(0,0,0,0.4)",
        }}
      >
        {HERO_MESSAGES[index]}
      </motion.h1>
    </AnimatePresence>
  );
}

function Reveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.12 });
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 28 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1], delay }}
    >
      {children}
    </motion.div>
  );
}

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

function BrandLogo({ light = false }: { light?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
      <WarpLogo size={30} animated={false} />
      <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em", color: light ? "#fff" : T.ink, textShadow: light ? "0 1px 8px rgba(0,0,0,0.3)" : "none" }}>
        Black Hole
      </span>
    </div>
  );
}

// ─── Auth Modal (functional logic preserved) ─────────────────────────────────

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
      <DialogContent className="p-0 overflow-hidden gap-0" style={{ maxWidth: 820, width: "95vw", borderRadius: 16, border: "none", boxShadow: "0 24px 80px rgba(0,0,0,0.18)" }}>
        <div style={{ display: "flex", minHeight: 500 }}>
          <div style={{ flex: "0 0 360px", padding: "40px 36px", display: "flex", flexDirection: "column", background: C.white }}>
            <Link to="/" onClick={onClose} style={{ textDecoration: "none", marginBottom: 28, display: "inline-flex" }}>
              <BrandLogo />
            </Link>
            <h2 style={{ fontSize: 20, fontWeight: 700, color: C.text, marginBottom: 4 }}>
              {mode === "signin" ? "Log in to your account" : "Create your account"}
            </h2>
            <p style={{ fontSize: 13, color: C.muted, marginBottom: 22 }}>
              {mode === "signin" ? "Welcome back to Black Hole." : "Start with unlimited personal boards — no credit card."}
            </p>
            <button type="button" onClick={handleGoogle} disabled={googleLoading}
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, width: "100%", padding: "10px 16px", border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 14, fontWeight: 500, color: C.text, background: C.white, cursor: "pointer", marginBottom: 16, transition: "border-color 150ms, box-shadow 150ms" }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#999"; e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.07)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.boxShadow = "none"; }}>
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
                  onFocus={(e) => (e.currentTarget.style.borderColor = C.green)} onBlur={(e) => (e.currentTarget.style.borderColor = C.border)} />
              )}
              <input type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} style={inp}
                onFocus={(e) => (e.currentTarget.style.borderColor = C.green)} onBlur={(e) => (e.currentTarget.style.borderColor = C.border)} />
              <input type="password" required placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} style={inp}
                onFocus={(e) => (e.currentTarget.style.borderColor = C.green)} onBlur={(e) => (e.currentTarget.style.borderColor = C.border)} />
              {mode === "signin" && (
                <div style={{ textAlign: "right" }}>
                  <a href="/auth" style={{ fontSize: 12, color: C.green, textDecoration: "none" }}>Forgot password?</a>
                </div>
              )}
              <button type="submit" disabled={loading}
                style={{ padding: "11px", borderRadius: 8, background: C.green, color: "#fff", fontSize: 14, fontWeight: 600, border: "none", cursor: "pointer", opacity: loading ? 0.72 : 1, transition: "opacity 150ms, background 150ms" }}
                onMouseEnter={(e) => !loading && (e.currentTarget.style.background = C.greenHov)}
                onMouseLeave={(e) => (e.currentTarget.style.background = C.green)}>
                {loading ? <Loader2 style={{ width: 14, height: 14, display: "inline", verticalAlign: "middle" }} className="animate-spin" /> : mode === "signin" ? "Log In" : "Create Account"}
              </button>
            </form>
            <p style={{ marginTop: 20, fontSize: 13, color: C.muted, textAlign: "center" }}>
              {mode === "signin" ? "New to Black Hole? " : "Already have an account? "}
              <button type="button" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
                style={{ color: C.green, fontWeight: 600, background: "none", border: "none", cursor: "pointer", fontSize: 13 }}>
                {mode === "signin" ? "Sign up" : "Log in"}
              </button>
            </p>
          </div>
          <div className="hidden sm:block" style={{ flex: 1, position: "relative", overflow: "hidden" }}>
            <img src="/images/hero-grassland.png" alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.55) 100%)" }} />
            <div style={{ position: "absolute", bottom: 36, left: 32, right: 32 }}>
              <p style={{ color: "rgba(255,255,255,0.75)", fontSize: 15, marginBottom: 10 }}>Ideas take shape on</p>
              <BrandLogo light />
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── PUBLIC LANDING ───────────────────────────────────────────────────────────

function PublicLanding() {
  const [prompt, setPrompt] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [githubOpen, setGithubOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [exampleIdx, setExampleIdx] = useState(0);
  const [tIdx, setTIdx] = useState(0);
  const scrolled = useScrolledPast(60);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const { user, loading: authLoading } = useAuth();

  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "22%"]);
  const contentY = useTransform(scrollYProgress, [0, 1], ["0%", "-14%"]);
  const heroFade = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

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
    padding: "6px 12px", borderRadius: 8, fontSize: 14, fontWeight: 500,
    color: scrolled ? T.body : "rgba(255,255,255,0.9)",
    textDecoration: "none", transition: "color 120ms",
    textShadow: scrolled ? "none" : "0 1px 6px rgba(0,0,0,0.25)",
  };

  return (
    <div style={{ background: T.paper, color: T.ink, minHeight: "100vh", fontFamily: "var(--font-sans)" }}>
      <AuthModal open={authOpen} prompt={prompt} onClose={() => setAuthOpen(false)} />
      <GithubDialog open={githubOpen} onOpenChange={setGithubOpen} />

      {/* ══ NAV ═══════════════════════════════════════════════════════════════ */}
      <header style={{
        position: "fixed", top: 0, left: 0, right: 0, zIndex: 50,
        background: scrolled ? "rgba(255,255,255,0.82)" : "transparent",
        borderBottom: scrolled ? `1px solid ${T.line}` : "1px solid transparent",
        backdropFilter: scrolled ? "blur(18px) saturate(160%)" : "none",
        WebkitBackdropFilter: scrolled ? "blur(18px) saturate(160%)" : "none",
        boxShadow: scrolled ? "0 6px 24px rgba(15,23,42,0.06)" : "none",
        transition: "all 220ms ease",
      }}>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "0 24px", height: 60, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
          <Link to="/" style={{ textDecoration: "none" }}><BrandLogo light={!scrolled} /></Link>
          <nav className="hidden md:flex" style={{ alignItems: "center", gap: 2 }}>
            {[
              { href: "#product", label: "Product" },
              { href: "#features", label: "Features" },
              { href: "#how", label: "How it works" },
              { href: "/pricing", label: "Pricing" },
              { href: "/docs", label: "Docs" },
            ].map((item) => (
              <a key={item.label} href={item.href} style={navLink}
                onMouseEnter={(e) => (e.currentTarget.style.color = scrolled ? T.ink : "#fff")}
                onMouseLeave={(e) => (e.currentTarget.style.color = scrolled ? T.body : "rgba(255,255,255,0.9)")}>
                {item.label}
              </a>
            ))}
          </nav>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {!authLoading && user && (
              <button onClick={() => setGithubOpen(true)} className="hidden sm:flex"
                style={{ alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 8, fontSize: 14, fontWeight: 500, border: `1px solid ${scrolled ? T.line : "rgba(255,255,255,0.4)"}`, background: "transparent", color: scrolled ? T.body : "#fff", cursor: "pointer" }}>
                <Github size={15} /> Connect
              </button>
            )}
            {authLoading ? null : user ? <UserMenu /> : (
              <>
                <Link to="/auth" search={{ redirect: undefined }} className="hidden sm:block"
                  style={{ padding: "7px 14px", borderRadius: 8, fontSize: 14, fontWeight: 500, color: scrolled ? T.body : "#fff", textDecoration: "none", textShadow: scrolled ? "none" : "0 1px 6px rgba(0,0,0,0.25)" }}>
                  Log in
                </Link>
                <button onClick={() => setAuthOpen(true)}
                  style={{ padding: "8px 18px", borderRadius: 9, fontSize: 14, fontWeight: 700, border: "none", color: "#fff", background: T.green, cursor: "pointer", boxShadow: "0 6px 18px -6px rgba(22,163,74,0.7)", transition: "background 150ms, transform 150ms" }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = T.greenDark; e.currentTarget.style.transform = "translateY(-1px)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = T.green; e.currentTarget.style.transform = "translateY(0)"; }}>
                  Get started free
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ══ HERO — live grassland ═════════════════════════════════════════════ */}
      <section ref={heroRef} style={{ position: "relative", minHeight: "100svh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "120px 24px 90px", textAlign: "center", overflow: "hidden" }}>
        {/* parallax grassland photo */}
        <motion.div style={{ position: "absolute", inset: "-10% 0 0 0", y: bgY, zIndex: 0 }}>
          <img src="/images/hero-grassland.png" alt="People playing on a sunny green grassland meadow" style={{ width: "100%", height: "115%", objectFit: "cover", display: "block" }} />
        </motion.div>
        {/* animated drifting clouds / light */}
        <div aria-hidden style={{ position: "absolute", inset: 0, zIndex: 1, background: "linear-gradient(120deg, rgba(255,255,255,0.14), rgba(14,165,233,0.10), rgba(255,255,255,0.14))", backgroundSize: "220% 220%", animation: "mesh-shift 16s ease-in-out infinite", mixBlendMode: "soft-light" }} />
        {/* readability scrims */}
        <div aria-hidden style={{ position: "absolute", inset: 0, zIndex: 1, background: "linear-gradient(to bottom, rgba(6,20,10,0.32) 0%, rgba(6,20,10,0.10) 34%, rgba(6,20,10,0.30) 78%, rgba(255,255,255,0.92) 100%)" }} />
        {/* live floating petals */}
        <div aria-hidden style={{ position: "absolute", inset: 0, zIndex: 2 }}><FlowerField3D /></div>

        <motion.div style={{ position: "relative", zIndex: 3, width: "100%", maxWidth: 780, y: contentY, opacity: heroFade, display: "flex", flexDirection: "column", alignItems: "center" }}>
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
            style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 14px", borderRadius: 999, background: "rgba(255,255,255,0.18)", border: "1px solid rgba(255,255,255,0.35)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", color: "#fff", fontSize: 13, fontWeight: 600, marginBottom: 22, textShadow: "0 1px 6px rgba(0,0,0,0.25)" }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#4ADE80", boxShadow: "0 0 10px #4ADE80" }} />
            Real-time multiplayer whiteboard
          </motion.div>

          <div style={{ minHeight: "clamp(4.6rem, 12vw, 9.6rem)", display: "grid", placeItems: "center", width: "100%" }}>
            <RotatingHeroHeadline />
          </div>

          <motion.p
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.1 }}
            style={{ fontSize: "clamp(1rem, 2vw, 1.2rem)", color: "rgba(255,255,255,0.94)", margin: "16px 0 26px", maxWidth: 560, lineHeight: 1.6, textShadow: "0 1px 10px rgba(0,0,0,0.4)" }}>
            Brainstorm, diagram, and design together on an infinite canvas. Describe an idea and watch AI bring it to life — with your whole team, live.
          </motion.p>

          {/* central prompt bar */}
          <motion.div
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.18 }}
            style={{ width: "100%", maxWidth: 660 }}>
            <div style={{
              background: "linear-gradient(135deg, rgba(255,255,255,0.14), rgba(255,255,255,0.06)), rgba(10,20,14,0.32)",
              backdropFilter: "blur(24px) saturate(150%)", WebkitBackdropFilter: "blur(24px) saturate(150%)",
              border: `1px solid ${detectUrls(prompt).length > 0 ? "#4ADE80" : focused ? "#86EFAC" : "rgba(255,255,255,0.35)"}`,
              borderRadius: 16,
              boxShadow: focused ? "0 0 0 3px rgba(74,222,128,0.28), 0 12px 40px rgba(0,0,0,0.35)" : "0 12px 40px rgba(0,0,0,0.3)",
              transition: "border-color 180ms, box-shadow 180ms", overflow: "hidden", textAlign: "left",
            }}>
              {detectUrls(prompt).length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "12px 18px 0" }}>
                  {detectUrls(prompt).map((u) => (
                    <span key={u} style={{ display: "flex", alignItems: "center", gap: 5, borderRadius: 999, background: "rgba(74,222,128,0.2)", color: "#BBF7D0", padding: "3px 10px", fontSize: 12, fontWeight: 500 }}>
                      <Globe style={{ width: 11, height: 11 }} />{u}
                    </span>
                  ))}
                </div>
              )}
              <div style={{ padding: "16px 18px 4px" }}>
                <div style={{ position: "relative", minHeight: 24 }}>
                  <AnimatedPlaceholder visible={!prompt && !focused} />
                  <textarea ref={taRef} value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); handleSubmit(); } }}
                    rows={1}
                    style={{ width: "100%", resize: "none", background: "transparent", outline: "none", fontSize: 15, color: "#fff", lineHeight: 1.6, maxHeight: 180, border: "none", padding: 0, display: "block", fontFamily: "inherit" }} />
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 14px 12px" }}>
                <button style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 10px", borderRadius: 7, border: "1px solid rgba(255,255,255,0.28)", background: "transparent", fontSize: 13, color: "rgba(255,255,255,0.8)", cursor: "pointer" }}>
                  <Plus style={{ width: 14, height: 14 }} /> Attach
                </button>
                <button onClick={handleSubmit} disabled={!prompt.trim()} aria-label="Generate board"
                  style={{ width: 40, height: 40, borderRadius: "50%", background: prompt.trim() ? T.green : "rgba(255,255,255,0.18)", border: "none", cursor: prompt.trim() ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", transition: "background 150ms" }}
                  onMouseEnter={(e) => prompt.trim() && (e.currentTarget.style.background = T.greenDark)}
                  onMouseLeave={(e) => prompt.trim() && (e.currentTarget.style.background = T.green)}>
                  <ArrowRight style={{ width: 18, height: 18, color: prompt.trim() ? "#fff" : "rgba(255,255,255,0.5)" }} />
                </button>
              </div>
            </div>

            {/* category chips */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
              {CATEGORY_CHIPS.map((chip) => {
                const Icon = chip.icon;
                return (
                  <button key={chip.label}
                    onClick={() => { setPrompt(`A ${chip.label.toLowerCase()} board for my team`); setFocused(true); taRef.current?.focus(); }}
                    style={{ display: "flex", alignItems: "center", gap: 7, padding: "8px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.12)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", cursor: "pointer", color: "#fff", fontSize: 13, fontWeight: 500, transition: "background 130ms, border-color 130ms" }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.24)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.6)"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.12)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.3)"; }}>
                    <Icon style={{ width: 14, height: 14 }} /> {chip.label}
                  </button>
                );
              })}
            </div>

            <button onClick={tryExample}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 16, fontSize: 13, color: "rgba(255,255,255,0.85)", background: "none", border: "none", cursor: "pointer", textShadow: "0 1px 6px rgba(0,0,0,0.3)" }}>
              <RefreshCw style={{ width: 12, height: 12 }} /> Try an example prompt
            </button>

            {/* trust row */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 26, flexWrap: "wrap" }}>
              <div style={{ display: "flex" }}>
                {["#16A34A", "#0EA5E9", "#7C3AED", "#F59E0B", "#EF4444"].map((c, i) => (
                  <div key={c} style={{ width: 30, height: 30, borderRadius: "50%", background: c, border: "2px solid rgba(255,255,255,0.9)", marginLeft: i === 0 ? 0 : -9 }} />
                ))}
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
                <div style={{ display: "flex", gap: 2 }}>{[0,1,2,3,4].map((j) => <Star key={j} style={{ width: 13, height: 13, fill: "#FBBF24", color: "#FBBF24" }} />)}</div>
                <span style={{ fontSize: 12.5, color: "rgba(255,255,255,0.92)", fontWeight: 500, textShadow: "0 1px 6px rgba(0,0,0,0.3)" }}>Loved by 40,000+ teams</span>
              </div>
            </div>
          </motion.div>
        </motion.div>

        <div aria-hidden style={{ position: "absolute", bottom: 22, left: "50%", transform: "translateX(-50%)", zIndex: 3, color: "rgba(255,255,255,0.85)" }}>
          <motion.div animate={{ y: [0, 8, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}>
            <ChevronDown size={26} />
          </motion.div>
        </div>
      </section>

      {/* ══ LOGO MARQUEE ══════════════════════════════════════════════════════ */}
      <section style={{ background: T.paper, padding: "40px 0 44px" }}>
        <p style={{ textAlign: "center", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.faint, marginBottom: 24 }}>
          Trusted by teams at
        </p>
        <div style={{ overflow: "hidden", maskImage: "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)", WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)" }}>
          <div className="flex w-max animate-marquee-x">
            {LOGOS_ROW.map((name, i) => {
              const mark = LOGO_MARKS[name];
              return (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 40px", whiteSpace: "nowrap", color: "#64748B" }}>
                  {mark && <img src={`https://cdn.simpleicons.org/${mark.slug}/64748B`} alt="" loading="lazy" width={20} height={20} style={{ width: 20, height: 20, objectFit: "contain", opacity: 0.8 }} onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />}
                  <span style={{ fontSize: 17, lineHeight: 1, fontWeight: mark?.weight ?? 700, letterSpacing: mark?.tracking ?? "-0.02em" }}>{name}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══ LIVE PRODUCT DEMO (animated 3D) ═══════════════════════════════════ */}
      <section id="product" style={{ background: T.soft, borderTop: `1px solid ${T.line}`, padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 1160, margin: "0 auto" }}>
          <Reveal>
            <div style={{ textAlign: "center", marginBottom: 46 }}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.green, marginBottom: 12 }}>See it live</p>
              <h2 style={{ fontSize: "clamp(1.9rem,4vw,3rem)", fontWeight: 800, letterSpacing: "-0.03em", color: T.ink, margin: "0 auto 14px", maxWidth: 720 }}>
                One canvas. Your whole team. In perfect sync.
              </h2>
              <p style={{ fontSize: 16, color: T.body, maxWidth: 560, margin: "0 auto", lineHeight: 1.6 }}>
                Move your mouse over the board — every cursor, note, and connection updates live. This is exactly how it feels for your team.
              </p>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <div style={{ maxWidth: 940, margin: "0 auto" }}>
              <LiveWhiteboard />
            </div>
          </Reveal>
        </div>
      </section>

      {/* ══ STATS ═════════════════════════════════════════════════════════════ */}
      <section style={{ background: T.paper, padding: "clamp(3rem,6vw,5rem) 24px" }}>
        <div style={{ maxWidth: 1000, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 24, textAlign: "center" }}>
          {STATS.map((stat, i) => (
            <Reveal key={stat.label} delay={i * 0.08}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: "clamp(2rem,4vw,2.8rem)", fontWeight: 800, letterSpacing: "-0.03em", color: stat.tint }}>
                  <CountUp value={stat.value} duration={1.5} format={(n) => `${stat.decimals ? n.toFixed(stat.decimals) : Math.round(n).toLocaleString()}${stat.suffix}`} />
                </span>
                <span style={{ fontSize: 14, fontWeight: 500, color: T.body }}>{stat.label}</span>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ══ FEATURES ══════════════════════════════════════════════════════════ */}
      <section id="features" style={{ background: T.soft, borderTop: `1px solid ${T.line}`, borderBottom: `1px solid ${T.line}`, padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 1160, margin: "0 auto" }}>
          <Reveal>
            <div style={{ textAlign: "center", marginBottom: 52 }}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.green, marginBottom: 12 }}>Features</p>
              <h2 style={{ fontSize: "clamp(1.9rem,4vw,2.9rem)", fontWeight: 800, letterSpacing: "-0.03em", color: T.ink, margin: 0 }}>
                Everything a great idea needs
              </h2>
            </div>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 20 }}>
            {FEATURES.map((f, i) => {
              const Icon = f.icon;
              return (
                <Reveal key={f.title} delay={i * 0.06}>
                  <motion.div whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 300, damping: 22 }}
                    style={{ background: T.paper, border: `1px solid ${T.line}`, borderRadius: 18, padding: "26px 24px", height: "100%", boxShadow: "0 1px 2px rgba(15,23,42,0.04)" }}>
                    <div style={{ width: 46, height: 46, borderRadius: 12, background: "linear-gradient(135deg, rgba(22,163,74,0.14), rgba(14,165,233,0.12))", display: "grid", placeItems: "center", marginBottom: 16 }}>
                      <Icon style={{ width: 22, height: 22, color: T.green }} />
                    </div>
                    <h3 style={{ fontSize: 17, fontWeight: 700, color: T.ink, marginBottom: 8, letterSpacing: "-0.02em" }}>{f.title}</h3>
                    <p style={{ fontSize: 14.5, color: T.body, lineHeight: 1.65 }}>{f.desc}</p>
                  </motion.div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══ HOW IT WORKS ══════════════════════════════════════════════════════ */}
      <section id="how" style={{ background: T.paper, padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 1000, margin: "0 auto" }}>
          <Reveal>
            <div style={{ textAlign: "center", marginBottom: 52 }}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.green, marginBottom: 12 }}>How it works</p>
              <h2 style={{ fontSize: "clamp(1.9rem,4vw,2.9rem)", fontWeight: 800, letterSpacing: "-0.03em", color: T.ink, margin: 0 }}>
                From blank canvas to breakthrough
              </h2>
            </div>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 24 }}>
            {HOW_IT_WORKS.map((s, i) => (
              <Reveal key={s.step} delay={i * 0.1}>
                <div style={{ position: "relative", padding: "28px 24px", borderRadius: 18, background: T.soft, border: `1px solid ${T.line}`, height: "100%" }}>
                  <span style={{ display: "inline-grid", placeItems: "center", width: 44, height: 44, borderRadius: 12, background: T.green, color: "#fff", fontSize: 16, fontWeight: 800, marginBottom: 16 }}>{s.step}</span>
                  <h3 style={{ fontSize: 19, fontWeight: 700, color: T.ink, marginBottom: 10, letterSpacing: "-0.02em" }}>{s.title}</h3>
                  <p style={{ fontSize: 14.5, color: T.body, lineHeight: 1.65 }}>{s.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ══ TESTIMONIALS ══════════════════════════════════════════════════════ */}
      <section style={{ background: T.soft, borderTop: `1px solid ${T.line}`, borderBottom: `1px solid ${T.line}`, padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 720, margin: "0 auto", textAlign: "center" }}>
          <Reveal><p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.green, marginBottom: 40 }}>What teams say</p></Reveal>
          <AnimatePresence mode="wait">
            <motion.div key={tIdx} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.32 }}>
              <div style={{ display: "flex", justifyContent: "center", gap: 3, marginBottom: 22 }}>
                {[0,1,2,3,4].map((j) => <Star key={j} style={{ width: 17, height: 17, fill: "#FBBF24", color: "#FBBF24" }} />)}
              </div>
              <blockquote style={{ fontSize: "clamp(1.15rem,2.4vw,1.55rem)", fontWeight: 600, color: T.ink, lineHeight: 1.5, letterSpacing: "-0.02em", margin: "0 0 28px" }}>
                “{TESTIMONIALS[tIdx].quote}”
              </blockquote>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
                <div style={{ width: 42, height: 42, borderRadius: "50%", background: T.green, display: "grid", placeItems: "center", fontSize: 17, fontWeight: 700, color: "#fff", marginBottom: 4 }}>{TESTIMONIALS[tIdx].name.charAt(0)}</div>
                <span style={{ fontSize: 14.5, fontWeight: 700, color: T.ink }}>{TESTIMONIALS[tIdx].name}</span>
                <span style={{ fontSize: 13.5, color: T.body }}>{TESTIMONIALS[tIdx].role}</span>
              </div>
            </motion.div>
          </AnimatePresence>
          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 32 }}>
            {TESTIMONIALS.map((_, j) => (
              <button key={j} onClick={() => setTIdx(j)} aria-label={`Testimonial ${j + 1}`}
                style={{ width: j === tIdx ? 24 : 7, height: 7, borderRadius: 999, background: j === tIdx ? T.green : "rgba(15,23,42,0.16)", border: "none", cursor: "pointer", transition: "all 260ms" }} />
            ))}
          </div>
        </div>
      </section>

      {/* ══ FAQ ═══════════════════════════════════════════════════════════════ */}
      <section id="faq" style={{ background: T.paper, padding: "clamp(4rem,8vw,7rem) 24px" }}>
        <div style={{ maxWidth: 680, margin: "0 auto" }}>
          <Reveal>
            <div style={{ textAlign: "center", marginBottom: 44 }}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.green, marginBottom: 12 }}>FAQ</p>
              <h2 style={{ fontSize: "clamp(1.9rem,4vw,2.9rem)", fontWeight: 800, letterSpacing: "-0.03em", color: T.ink, margin: 0 }}>Questions, answered</h2>
            </div>
          </Reveal>
          <Reveal delay={0.08}>
            <Accordion type="single" collapsible className="w-full">
              {FAQ_ITEMS.map((item, i) => (
                <AccordionItem key={i} value={`item-${i}`} style={{ borderBottom: `1px solid ${T.line}` }}>
                  <AccordionTrigger style={{ fontSize: 15.5, fontWeight: 600, color: T.ink, padding: "18px 0", textAlign: "left" }}>{item.q}</AccordionTrigger>
                  <AccordionContent style={{ fontSize: 14.5, color: T.body, lineHeight: 1.72, paddingBottom: 18 }}>{item.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
        </div>
      </section>

      {/* ══ FINAL CTA ═════════════════════════════════════════════════════════ */}
      <section style={{ position: "relative", overflow: "hidden", padding: "clamp(5rem,10vw,8rem) 24px", textAlign: "center", background: "linear-gradient(135deg, #052E16 0%, #14532D 45%, #166534 100%)" }}>
        <div aria-hidden style={{ position: "absolute", inset: 0, background: "linear-gradient(120deg, rgba(74,222,128,0.18), rgba(14,165,233,0.14), rgba(124,58,237,0.14))", backgroundSize: "220% 220%", animation: "mesh-shift 14s ease-in-out infinite" }} />
        <Reveal>
          <div style={{ position: "relative", zIndex: 1 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 14px", borderRadius: 999, background: "rgba(255,255,255,0.14)", border: "1px solid rgba(255,255,255,0.28)", color: "#fff", fontSize: 13, fontWeight: 600, marginBottom: 22 }}>
              <MousePointer2 size={14} /> Free forever for individuals
            </div>
            <h2 style={{ fontSize: "clamp(2.2rem,5vw,3.8rem)", fontWeight: 800, color: "#fff", letterSpacing: "-0.04em", margin: "0 0 18px" }}>
              Bring your team's ideas to life
            </h2>
            <p style={{ fontSize: 17, color: "rgba(255,255,255,0.8)", margin: "0 auto 36px", maxWidth: 480, lineHeight: 1.6 }}>
              Start with unlimited personal boards. Invite your team when you're ready — no credit card needed.
            </p>
            <button onClick={() => setAuthOpen(true)}
              style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "15px 34px", borderRadius: 12, fontSize: 16, fontWeight: 700, background: "#fff", color: T.greenDark, border: "none", cursor: "pointer", boxShadow: "0 16px 40px -12px rgba(0,0,0,0.5)", transition: "transform 150ms" }}
              onMouseEnter={(e) => (e.currentTarget.style.transform = "translateY(-2px)")}
              onMouseLeave={(e) => (e.currentTarget.style.transform = "translateY(0)")}>
              Get started free <ArrowRight style={{ width: 18, height: 18 }} />
            </button>
            <p style={{ marginTop: 18, fontSize: 13, color: "rgba(255,255,255,0.55)" }}>Free forever · No credit card · Live in seconds</p>
          </div>
        </Reveal>
      </section>

      {/* ══ FOOTER ════════════════════════════════════════════════════════════ */}
      <footer style={{ background: T.paper, borderTop: `1px solid ${T.line}`, padding: "32px 24px" }}>
        <div style={{ maxWidth: 1160, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14 }}>
          <BrandLogo />
          <p style={{ fontSize: 13, color: T.body }}>© {new Date().getFullYear()} Black Hole · The live collaborative whiteboard</p>
          <div style={{ display: "flex", flexWrap: "wrap", columnGap: 18, rowGap: 8, fontSize: 13 }}>
            {[["Pricing", "/pricing"], ["Features", "#features"], ["About", "/about"], ["Docs", "/docs"], ["FAQ", "/faq"], ["Contact", "/contact"], ["Privacy", "/privacy"], ["Terms", "/terms"]].map(([label, href]) => (
              <a key={label} href={href} style={{ color: T.body, textDecoration: "none", transition: "color 120ms" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = T.ink)}
                onMouseLeave={(e) => (e.currentTarget.style.color = T.body)}>{label}</a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}

// ─── ENTRY ─────────────────────────────────────────────────────────────────

function HomePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) navigate({ to: "/dashboard", replace: true });
  }, [navigate, user]);

  if (loading || user) {
    return (
      <div style={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", background: "#fff" }}>
        <Loader2 style={{ width: 30, height: 30, color: T.green }} className="animate-spin" />
      </div>
    );
  }
  return <PublicLanding />;
}
