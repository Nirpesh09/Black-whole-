import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { WarpLogo } from "@/components/WarpLogo";

type Mode = "signin" | "signup";

function validatePassword(password: string): string | null {
  if (password.length < 6) return "Password must be at least 6 characters.";
  return null;
}

function validateEmail(email: string): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
  return null;
}

/** Floating-label input with focus glow + inline error + shake support. */
function FloatingInput({
  id,
  label,
  type = "text",
  value,
  onChange,
  error,
  autoComplete,
  rightSlot,
}: {
  id: string;
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  autoComplete?: string;
  rightSlot?: React.ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  const floated = focused || value.length > 0;
  return (
    <div className="space-y-1">
      <div
        className={`relative rounded-xl border bg-[rgba(255,255,255,0.03)] transition-all ${
          error ? "animate-shake" : ""
        }`}
        style={{
          borderColor: error ? "#f87171" : focused ? "#6366f1" : "rgba(255,255,255,0.1)",
          boxShadow: error
            ? "0 0 0 3px rgba(248,113,113,0.15)"
            : focused
              ? "0 0 0 3px rgba(99,102,241,0.18)"
              : "none",
        }}
      >
        <label
          htmlFor={id}
          className="pointer-events-none absolute left-3 transition-all duration-200"
          style={{
            top: floated ? 6 : "50%",
            transform: floated ? "none" : "translateY(-50%)",
            fontSize: floated ? 11 : 14,
            color: error ? "#f87171" : floated ? "#818cf8" : "#94a3b8",
          }}
        >
          {label}
        </label>
        <input
          id={id}
          type={type}
          value={value}
          autoComplete={autoComplete}
          onFocusCapture={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent px-3 pb-2 pt-5 text-sm text-[#e2e8f0] outline-none"
        />
        {rightSlot && <div className="absolute right-3 top-1/2 -translate-y-1/2">{rightSlot}</div>}
      </div>
      {error && (
        <p className="animate-fade-slide-up px-1 text-xs text-[#f87171]">{error}</p>
      )}
    </div>
  );
}

export function AuthForm({ redirectTo = "/" }: { redirectTo?: string }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const renderKey = useRef(0);

  useEffect(() => {
    // capture referral code if present
    try {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get("ref");
      if (ref) localStorage.setItem("cosmic_ref_code", ref.trim().toUpperCase());
    } catch {
      /* ignore */
    }
  }, []);

  function switchMode(next: Mode) {
    setMode(next);
    setErrors({});
    renderKey.current += 1;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const emailErr = validateEmail(email);
    const passwordErr = validatePassword(password);
    if (emailErr || passwordErr) {
      setErrors({ email: emailErr, password: passwordErr });
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { display_name: fullName.trim() || email.split("@")[0], full_name: fullName.trim() || undefined },
          },
        });
        if (error) throw error;
        const { data: sess } = await supabase.auth.getSession();
        if (sess.session) {
          await finishSuccess();
        } else {
          toast.success("Account created! Check your email to confirm, then sign in.");
          switchMode("signin");
          setLoading(false);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await finishSuccess();
      }
    } catch (err) {
      setLoading(false);
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    }
  }

  async function finishSuccess() {
    setLoading(false);
    setSuccess(true);
    setTimeout(() => navigate({ to: redirectTo }), 650);
  }

  async function handleGoogle() {
    setGoogleLoading(true);
    try {
      // Preserve the intended destination (e.g. an OAuth consent URL) through
      // the full-page provider round-trip.
      const redirectUri =
        redirectTo && redirectTo !== "/"
          ? window.location.origin + redirectTo
          : window.location.origin;
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: redirectUri,
      });
      if (result.error) {
        toast.error("Google sign-in failed. Please try again.");
        setGoogleLoading(false);
        return;
      }
      if (result.redirected) return;
      navigate({ to: redirectTo });
    } catch {
      toast.error("Google sign-in failed.");
      setGoogleLoading(false);
    }
  }

  function handleGithub() {
    toast.info("GitHub sign-in is coming soon — use Google or email for now.");
  }

  return (
    <div className="flex w-full flex-col justify-center px-6 py-12 sm:px-12">
      <div
        className="mx-auto w-full max-w-sm rounded-2xl border p-7"
        style={{
          background: "rgba(255,255,255,0.03)",
          backdropFilter: "blur(20px)",
          borderColor: "rgba(255,255,255,0.08)",
        }}
      >
        {/* Mobile logo */}
        <div className="mb-5 flex justify-center lg:hidden">
          <WarpLogo size={44} />
        </div>

        <h1 className="animate-fade-slide-up text-center text-2xl font-bold text-[#e2e8f0]">
          {mode === "signin" ? "Welcome back" : "Create your account"}
        </h1>
        <p
          className="animate-fade-slide-up mt-1 text-center text-sm text-[#94a3b8]"
          style={{ animationDelay: "60ms" }}
        >
          Warp your idea into a website — in seconds.
        </p>

        {/* Tab switcher with sliding pill */}
        <div
          className="animate-fade-slide-up relative mt-6 grid grid-cols-2 rounded-xl border p-1"
          style={{ animationDelay: "120ms", background: "rgba(255,255,255,0.03)", borderColor: "rgba(255,255,255,0.08)" }}
        >
          <span
            className="absolute inset-y-1 w-[calc(50%-4px)] rounded-lg transition-transform duration-300"
            style={{
              background: "linear-gradient(135deg,#6366f1,#7c3aed)",
              transform: mode === "signin" ? "translateX(4px)" : "translateX(calc(100% + 4px))",
            }}
          />
          <button
            type="button"
            onClick={() => switchMode("signin")}
            className="relative z-10 rounded-lg py-2 text-sm font-medium transition-colors"
            style={{ color: mode === "signin" ? "#fff" : "#94a3b8" }}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchMode("signup")}
            className="relative z-10 rounded-lg py-2 text-sm font-medium transition-colors"
            style={{ color: mode === "signup" ? "#fff" : "#94a3b8" }}
          >
            Sign Up
          </button>
        </div>

        {/* OAuth buttons */}
        <div className="animate-fade-slide-up mt-6 space-y-3" style={{ animationDelay: "180ms" }}>
          <button
            type="button"
            onClick={handleGoogle}
            disabled={googleLoading}
            className="flex w-full items-center justify-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium text-[#e2e8f0] transition-transform hover:-translate-y-0.5 disabled:opacity-60"
            style={{ borderColor: "rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.03)" }}
          >
            {googleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
            Continue with Google
          </button>
          <button
            type="button"
            onClick={handleGithub}
            className="flex w-full items-center justify-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium text-[#e2e8f0] transition-transform hover:-translate-y-0.5"
            style={{ borderColor: "rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.03)" }}
          >
            <GithubIcon />
            Continue with GitHub
          </button>
        </div>

        {/* Divider */}
        <div className="my-5 flex items-center gap-3 text-xs text-[#64748b]">
          <span className="h-px flex-1" style={{ background: "rgba(255,255,255,0.1)" }} />
          or
          <span className="h-px flex-1" style={{ background: "rgba(255,255,255,0.1)" }} />
        </div>

        {/* Email form */}
        <form onSubmit={handleSubmit} className="space-y-3" key={renderKey.current}>
          {mode === "signup" && (
            <div className="animate-fade-slide-up" style={{ animationDelay: "60ms" }}>
              <FloatingInput
                id="fullName"
                label="Full name"
                value={fullName}
                onChange={setFullName}
                autoComplete="name"
              />
            </div>
          )}
          <div className="animate-fade-slide-up" style={{ animationDelay: "120ms" }}>
            <FloatingInput
              id="email"
              label="Email"
              type="email"
              value={email}
              onChange={setEmail}
              error={errors.email}
              autoComplete="email"
            />
          </div>
          <div className="animate-fade-slide-up" style={{ animationDelay: "180ms" }}>
            <FloatingInput
              id="password"
              label="Password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={setPassword}
              error={errors.password}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="text-[#94a3b8] transition-colors hover:text-[#e2e8f0]"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />
          </div>

          {mode === "signin" && (
            <div className="text-right">
              <a href="/forgot-password" className="text-xs text-[#818cf8] hover:underline">
                Forgot password?
              </a>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || success}
            className="animate-fade-slide-up flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-lg transition-opacity hover:opacity-90 disabled:opacity-80"
            style={{ animationDelay: "240ms", background: "linear-gradient(135deg,#6366f1,#7c3aed)" }}
          >
            {success ? (
              <Check className="h-5 w-5" />
            ) : loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : mode === "signin" ? (
              "Sign In"
            ) : (
              "Create Account"
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-[#94a3b8]">
          {mode === "signin" ? "Don't have an account? " : "Already have an account? "}
          <button
            type="button"
            onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
            className="font-medium text-[#818cf8] hover:underline"
          >
            {mode === "signin" ? "Sign up" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.99 10.99 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

function GithubIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="#e2e8f0" aria-hidden="true">
      <path d="M12 .5C5.73.5.5 5.74.5 12.02c0 5.1 3.29 9.42 7.86 10.95.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.34-1.3-1.7-1.3-1.7-1.06-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.04 1.79 2.73 1.27 3.4.97.1-.76.41-1.27.74-1.56-2.55-.29-5.23-1.28-5.23-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .98-.31 3.2 1.18a11.1 11.1 0 0 1 5.83 0c2.22-1.49 3.2-1.18 3.2-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.69 5.41-5.25 5.69.42.36.79 1.08.79 2.18v3.23c0 .31.21.67.8.56A10.97 10.97 0 0 0 23.5 12C23.5 5.74 18.27.5 12 .5z" />
    </svg>
  );
}

export default AuthForm;
