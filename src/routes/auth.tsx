import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Mail, Lock, Loader2, ArrowRight, Globe, Star, User, Building2, AtSign } from "lucide-react";
import { CosmicLogo, CosmicWordmark } from "@/components/cosmic/cosmic-logo";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { getShowcase } from "@/lib/public.functions";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Cosmic AI" },
      {
        name: "description",
        content:
          "Sign in or create a free Cosmic AI account to describe an idea and watch it become a real, published website in minutes.",
      },
      { property: "og:title", content: "Sign in — Cosmic AI" },
      {
        property: "og:description",
        content: "Describe an idea. Watch it become a real, published website.",
      },
    ],
    links: [{ rel: "canonical", href: "https://cosmicagent.lovable.app/auth" }],
  }),
  component: AuthPage,
});

function validatePassword(password: string): string | null {
  if (password.length < 6) return "Password must be at least 6 characters.";
  if (password.length > 12) return "Password must be at most 12 characters.";
  if (!/^[a-zA-Z]+$/.test(password)) return "Password must contain letters only (a–z, A–Z).";
  return null;
}

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get("ref");
      if (ref) localStorage.setItem("cosmic_ref_code", ref.trim().toUpperCase());
    } catch { /* ignore */ }
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/" });
    });
  }, [navigate]);

  function handlePasswordChange(val: string) {
    setPassword(val);
    if (mode === "signup" && val) {
      setPasswordError(validatePassword(val));
    } else {
      setPasswordError(null);
    }
  }

  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "signup") {
      const err = validatePassword(password);
      if (err) { setPasswordError(err); return; }
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        const finalDisplayName = displayName.trim() || username.trim() || email.split("@")[0];
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              display_name: finalDisplayName,
              username: username.trim() || undefined,
              company_name: companyName.trim() || undefined,
            },
          },
        });
        if (error) throw error;
        const { data: sess } = await supabase.auth.getSession();
        if (sess.session) {
          navigate({ to: "/" });
        } else {
          toast.success("Account created! Check your email to confirm, then sign in.");
          setMode("signin");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/" });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setGoogleLoading(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        toast.error("Google sign-in failed. Please try again.");
        setGoogleLoading(false);
        return;
      }
      if (result.redirected) return;
      navigate({ to: "/" });
    } catch {
      toast.error("Google sign-in failed.");
      setGoogleLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]" style={{ background: "linear-gradient(135deg, #fafafa 0%, #f0f4ff 100%)" }}>
      {/* Left: auth panel */}
      <div className="relative flex flex-col justify-center overflow-hidden px-6 py-10 sm:px-12">
        {/* Subtle floral blobs */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div style={{ position:"absolute", top:"-10%", left:"-10%", width:"55%", height:"55%", borderRadius:"60%", background:"radial-gradient(circle, rgba(200,170,255,0.18) 0%, transparent 70%)", filter:"blur(50px)" }} />
          <div style={{ position:"absolute", bottom:"-8%", right:"-8%", width:"50%", height:"50%", borderRadius:"60%", background:"radial-gradient(circle, rgba(255,180,220,0.20) 0%, transparent 70%)", filter:"blur(60px)" }} />
        </div>
        <div className="relative z-10 mx-auto w-full max-w-sm">
          <CosmicWordmark size={32} />

          <h1 className="mt-10 font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            Build beautiful
            <br />
            <span className="text-gradient-cosmic">websites in minutes</span>
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Describe an idea. Cosmic AI plans it, builds it live, and publishes it for you.
          </p>

          <div className="mt-8 space-y-3">
            <button
              onClick={handleGoogle}
              disabled={googleLoading}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm font-medium transition-colors hover:bg-secondary disabled:opacity-60"
            >
              {googleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
              Continue with Google
            </button>

            <div className="flex items-center gap-3 py-1 text-xs text-muted-foreground">
              <div className="h-px flex-1 bg-border" />
              OR
              <div className="h-px flex-1 bg-border" />
            </div>

            <form onSubmit={handleEmailAuth} className="space-y-3">
              {mode === "signup" && (
                <>
                  {/* Company / solo label */}
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Company or solo (e.g. Solo, Acme Inc)"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="h-11 bg-card/60 pl-9"
                    />
                  </div>
                  {/* Display name */}
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Your full name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="h-11 bg-card/60 pl-9"
                    />
                  </div>
                  {/* Username */}
                  <div className="relative">
                    <AtSign className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Username (shown on your sites)"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="h-11 bg-card/60 pl-9"
                    />
                  </div>
                </>
              )}

              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11 bg-card/60 pl-9"
                />
              </div>

              <div className="space-y-1">
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="password"
                    required
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    placeholder={mode === "signup" ? "Password (6–12 letters only)" : "Password"}
                    value={password}
                    onChange={(e) => handlePasswordChange(e.target.value)}
                    className={`h-11 bg-card/60 pl-9 ${passwordError ? "border-destructive" : ""}`}
                  />
                </div>
                {mode === "signup" && (
                  <p className={`text-xs px-1 ${passwordError ? "text-destructive" : "text-muted-foreground"}`}>
                    {passwordError ?? "6–12 letters only (a–z, A–Z), no numbers or symbols"}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading || (mode === "signup" && !!passwordError)}
                className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-cosmic px-4 py-3 text-sm font-semibold text-white shadow-lg transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    {mode === "signin" ? "Sign In" : "Create Account"}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>

            <p className="pt-1 text-center text-sm text-muted-foreground">
              {mode === "signin" ? "New to Cosmic AI?" : "Already have an account?"}{" "}
              <button
                onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setPasswordError(null); }}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                {mode === "signin" ? "Sign up" : "Sign in"}
              </button>
            </p>
          </div>

          <p className="mt-6 text-center text-[11px] text-muted-foreground">
            By continuing, you agree to our Terms of Service and Privacy Policy.
          </p>
        </div>
      </div>

      {/* Right: showcase */}
      <ShowcasePanel />
    </div>
  );
}

function GlyphField() {
  const glyphs = "ΣΦΘΩλμσπβΨΔ∑∫∞×÷±√≈∂∇⊕⊗→".split("");
  return (
    <div className="pointer-events-none absolute inset-0 select-none opacity-[0.05]">
      <div className="grid h-full w-full grid-cols-8 place-items-center text-3xl font-light">
        {Array.from({ length: 64 }).map((_, i) => (
          <span key={i}>{glyphs[(i * 7) % glyphs.length]}</span>
        ))}
      </div>
    </div>
  );
}

function ShowcasePanel() {
  const showcaseQ = useQuery({ queryKey: ["showcase"], queryFn: () => getShowcase() });

  const FALLBACK = [
    { id: "f1", name: "Nova Brew Coffee", author: "Cosmic Builder", prompt: "A minimal coffee shop landing page" },
    { id: "f2", name: "Lumen Analytics", author: "Cosmic Builder", prompt: "A SaaS dashboard for product metrics" },
    { id: "f3", name: "Atlas Portfolio", author: "Cosmic Builder", prompt: "A sleek personal portfolio" },
    { id: "f4", name: "Pulse Fitness", author: "Cosmic Builder", prompt: "A bold gym membership site" },
  ];
  const items = showcaseQ.data && showcaseQ.data.length ? showcaseQ.data.slice(0, 8) : FALLBACK;

  const [index, setIndex] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setIndex((i) => (i + 1) % items.length), 3200);
    return () => clearInterval(t);
  }, [items.length]);

  const current = items[index];

  return (
    <div className="relative m-3 hidden overflow-hidden rounded-3xl border border-border/60 bg-[oklch(0.12_0.012_286)] lg:flex lg:flex-col">
      <div
        className="pointer-events-none absolute -top-1/4 left-1/2 h-[60%] w-[80%] -translate-x-1/2 rounded-full opacity-40 blur-[120px]"
        style={{ background: "radial-gradient(circle, oklch(0.65 0.2 295 / 0.7), transparent 70%)" }}
      />

      <div className="relative z-10 flex flex-col items-center pt-12 text-center">
        <div className="flex items-center gap-2 text-2xl">
          <Star className="h-5 w-5 text-accent" fill="currentColor" />
          <span className="font-display text-3xl font-semibold tracking-tight">Cosmic AI</span>
          <Star className="h-5 w-5 text-accent" fill="currentColor" />
        </div>
        <p className="mt-2 max-w-xs text-sm text-muted-foreground">
          Real websites, planned & built live, then published in minutes.
        </p>
      </div>

      <div className="relative z-10 flex flex-1 items-center justify-center px-10 pb-6">
        <div className="relative h-[420px] w-full max-w-md">
          <AnimatePresence mode="popLayout">
            <motion.div
              key={current.id}
              initial={{ opacity: 0, scale: 0.94, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: -24 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="absolute inset-0"
            >
              <PreviewCard name={current.name} author={current.author} prompt={current.prompt ?? ""} seed={index} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="relative z-10 flex justify-center gap-1.5 pb-8">
        {items.map((it, i) => (
          <button
            key={it.id}
            onClick={() => setIndex(i)}
            className={`h-1.5 rounded-full transition-all ${i === index ? "w-6 bg-primary" : "w-1.5 bg-border"}`}
            aria-label={`Show ${it.name}`}
          />
        ))}
      </div>
    </div>
  );
}

function PreviewCard({ name, author, prompt, seed }: { name: string; author: string; prompt: string; seed: number }) {
  const gradients = [
    "linear-gradient(135deg, oklch(0.6 0.2 295), oklch(0.7 0.16 200))",
    "linear-gradient(135deg, oklch(0.7 0.18 30), oklch(0.65 0.2 350))",
    "linear-gradient(135deg, oklch(0.7 0.17 150), oklch(0.7 0.15 220))",
    "linear-gradient(135deg, oklch(0.68 0.19 60), oklch(0.62 0.21 320))",
  ];
  const g = gradients[seed % gradients.length];

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-elevated">
      <div className="flex items-center gap-1.5 border-b border-border/60 bg-card/80 px-3 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-destructive/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-[oklch(0.8_0.16_85)]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[oklch(0.7_0.17_150)]" />
        <div className="ml-2 flex items-center gap-1 truncate rounded-md bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
          <Globe className="h-2.5 w-2.5" /> {slugify(name)}.cosmic.host
        </div>
      </div>
      <div className="relative flex-1" style={{ background: g }}>
        <div className="absolute inset-0 bg-[oklch(0.1_0.006_286_/_0.35)]" />
        <div className="relative flex h-full flex-col justify-end gap-2 p-5 text-white">
          <div className="h-2 w-10 rounded-full bg-white/40" />
          <div className="font-display text-2xl font-semibold drop-shadow">{name}</div>
          <p className="line-clamp-2 max-w-[85%] text-sm text-white/80">{prompt}</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur">Get started</span>
            <span className="text-xs text-white/70">by {author}</span>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-border/60 px-3 py-2 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <CosmicLogo size={12} animated={false} /> Made with Cosmic
        </span>
        <span>Published</span>
      </div>
    </div>
  );
}

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 18) || "site";
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}
