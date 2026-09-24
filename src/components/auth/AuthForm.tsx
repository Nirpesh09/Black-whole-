import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { WarpLogo } from "@/components/WarpLogo";
import { PasswordStrength } from "@/components/auth/PasswordStrength";
import { validatePasswordPolicy } from "@/lib/password-policy";
import { signInSecure, signUpSecure } from "@/lib/security.functions";

type Mode = "signin" | "signup";

function validateEmail(email: string): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
  return null;
}


/** Light-theme floating-label input. */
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
        className={`relative rounded-xl border transition-all duration-200 ${error ? "animate-shake" : ""}`}
        style={{
          background: focused ? "#fff" : "#F7F7F5",
          borderColor: error ? "#ef4444" : focused ? "#F2532A" : "#E5E3DE",
          boxShadow: error
            ? "0 0 0 3px rgba(239,68,68,0.12)"
            : focused
              ? "0 0 0 3px rgba(242,83,42,0.14)"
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
            color: error ? "#ef4444" : floated ? "#F2532A" : "#94a3b8",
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
          className="w-full bg-transparent px-3 pb-2 pt-5 text-sm text-[#1C1917] outline-none"
        />
        {rightSlot && <div className="absolute right-3 top-1/2 -translate-y-1/2">{rightSlot}</div>}
      </div>
      {error && <p className="animate-fade-slide-up px-1 text-xs text-[#ef4444]">{error}</p>}
    </div>
  );
}

export function AuthForm({ redirectTo = "/dashboard" }: { redirectTo?: string }) {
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
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [adminPortal, setAdminPortal] = useState(false);
  const [adminNotice, setAdminNotice] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const runSignIn = useServerFn(signInSecure);
  const runSignUp = useServerFn(signUpSecure);
  const renderKey = useRef(0);


  // Password managers and fast typers fill the fields before React hydrates.
  // Without this the inputs LOOK filled but the component state is still empty,
  // so submitting shows "Enter a valid email address" — the single most common
  // "login does nothing" report. Adopt whatever the browser already put there.
  useEffect(() => {
    const adopt = () => {
      const read = (id: string) =>
        (document.getElementById(id) as HTMLInputElement | null)?.value ?? "";
      setEmail((v) => v || read("email"));
      setPassword((v) => v || read("password"));
      setFullName((v) => v || read("fullName"));
    };
    adopt();
    const t = setTimeout(adopt, 400);
    return () => clearTimeout(t);
  }, [mode]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("admin") === "1") setAdminPortal(true);
      const ref = params.get("ref");
      if (ref) localStorage.setItem("cosmic_ref_code", ref.trim().toUpperCase());
    } catch { /* ignore */ }
  }, []);

  function switchMode(next: Mode) {
    setMode(next);
    setErrors({});
    renderKey.current += 1;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Always trust the live DOM values: they are what the user can see.
    const form = e.currentTarget as HTMLFormElement;
    const field = (id: string) =>
      (form.querySelector(`#${id}`) as HTMLInputElement | null)?.value ?? "";
    const liveEmail = (field("email") || email).trim();
    const livePassword = field("password") || password;
    const liveName = field("fullName") || fullName;
    if (liveEmail !== email) setEmail(liveEmail);
    if (livePassword !== password) setPassword(livePassword);
    const emailErr = validateEmail(liveEmail);
    const passwordErr =
      mode === "signup"
        ? validatePasswordPolicy(livePassword)
        : livePassword
          ? null
          : "Enter your password.";
    if (emailErr || passwordErr) {
      setErrors({ email: emailErr, password: passwordErr });
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      // Both paths run server-side: the password policy and the account
      // lockout are enforced there, not in the browser.
      const result =
        mode === "signup"
          ? await runSignUp({
              data: { email: liveEmail, password: livePassword, displayName: liveName.trim() || undefined },
            })
          : await runSignIn({ data: { email: liveEmail, password: livePassword, adminPortal } });

      if (!result.ok) {
        setLoading(false);
        if ("adminPortal" in result && result.adminPortal) {
          setAdminNotice(true);
          setErrors({});
          toast.error(result.error);
          return;
        }
        setErrors({ password: result.error });
        toast.error(result.error);
        return;
      }

      if ("needsEmailConfirm" in result && result.needsEmailConfirm) {
        toast.success("Account created! Check your email to confirm, then sign in.");
        switchMode("signin");
        setLoading(false);
        return;
      }

      const { error: sessionError } = await supabase.auth.setSession({
        access_token: result.accessToken,
        refresh_token: result.refreshToken,
      });
      if (sessionError) throw sessionError;

      // If the account has an authenticator app, ask for the code before
      // letting the session be used.
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const factor = (factors?.totp ?? []).find((f) => f.status === "verified");
      if (factor) {
        setMfaFactorId(factor.id);
        setLoading(false);
        return;
      }

      await finishSuccess();
    } catch (err) {
      setLoading(false);
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    }
  }

  async function submitMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaFactorId) return;
    setLoading(true);
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
      factorId: mfaFactorId,
    });
    if (challengeError || !challenge) {
      setLoading(false);
      toast.error("Could not verify the code. Try again.");
      return;
    }
    const { error } = await supabase.auth.mfa.verify({
      factorId: mfaFactorId,
      challengeId: challenge.id,
      code: mfaCode.trim(),
    });
    if (error) {
      setLoading(false);
      toast.error("That code didn't match.");
      return;
    }
    setMfaFactorId(null);
    setMfaCode("");
    await finishSuccess();
  }



  async function finishSuccess() {
    setLoading(false);
    setSuccess(true);
    navigate({ to: adminPortal ? "/secure-admin-access" : redirectTo, replace: true });
  }

  async function handleGoogle() {
    setGoogleLoading(true);
    try {
      // OAuth must return to a public same-origin URL. Sending the provider
      // directly to a protected route races session hydration and causes an
      // auth redirect loop on mobile/full-page OAuth flows.
      sessionStorage.setItem("warp_auth_redirect", redirectTo);
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: `${window.location.origin}/auth`,
      });
      if (result.error) {
        toast.error("Google sign-in failed. Please try again.");
        setGoogleLoading(false);
        return;
      }
      if (result.redirected) return;
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const factor = (factors?.totp ?? []).find((item) => item.status === "verified");
      if (factor) {
        setMfaFactorId(factor.id);
        setGoogleLoading(false);
        return;
      }
      sessionStorage.removeItem("warp_auth_redirect");
      navigate({ to: redirectTo, replace: true });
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
      {/* Animated entrance wrapper */}
      <div
        className="mx-auto w-full max-w-sm"
        style={{ animation: "authSlideUp 0.55s cubic-bezier(0.22,1,0.36,1) both" }}
      >
        {/* Mobile logo */}
        <div className="mb-6 flex justify-center lg:hidden">
          <div style={{ filter: "drop-shadow(0 4px 16px rgba(242,83,42,0.30))" }}>
            <WarpLogo size={48} />
          </div>
        </div>

        {adminPortal && (
          <div className="mb-4 rounded-xl border border-[#F2532A]/30 bg-[#FFF7ED] px-4 py-3 text-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#C2410C]">
              Secure admin entry
            </p>
            <p className="mt-1 text-xs text-[#78716C]">
              Sign in, then verify your authenticator code to unlock the console.
            </p>
          </div>
        )}

        {adminNotice && !adminPortal && (
          <div className="mb-4 rounded-xl border border-[#F2532A]/40 bg-[#FFF7ED] px-4 py-3">
            <p className="text-sm font-semibold text-[#1C1917]">
              Administrators don&apos;t sign in here
            </p>
            <p className="mt-1 text-xs text-[#78716C]">
              Your account has admin access. Use the secure admin entry point instead:
            </p>
            <a
              href="/auth?admin=1"
              className="mt-2 inline-flex rounded-lg bg-[#F2532A] px-3 py-1.5 text-xs font-semibold text-white"
            >
              Go to secure admin sign-in
            </a>
          </div>
        )}

        <h1
          className="text-center text-2xl font-bold text-[#1C1917]"
          style={{ letterSpacing: "-0.03em" }}
        >
          {adminPortal ? "Admin sign-in" : mode === "signin" ? "Welcome back" : "Create your account"}
        </h1>
        <p className="mt-1.5 text-center text-sm text-[#78716C]">
          Black Hole your idea into a website — in seconds.
        </p>

        {/* Tab switcher */}
        <div
          className="relative mt-6 grid grid-cols-2 rounded-xl border p-1"
          style={{ background: "#F7F7F5", borderColor: "#E5E3DE" }}
        >
          <span
            className="absolute inset-y-1 w-[calc(50%-4px)] rounded-lg shadow-sm transition-transform duration-300"
            style={{
              background: "#fff",
              border: "1px solid #E5E3DE",
              transform: mode === "signin" ? "translateX(4px)" : "translateX(calc(100% + 4px))",
            }}
          />
          {(["signin", "signup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              className="relative z-10 rounded-lg py-2 text-sm font-medium transition-colors"
              style={{ color: mode === m ? "#1C1917" : "#78716C" }}
            >
              {m === "signin" ? "Sign In" : "Sign Up"}
            </button>
          ))}
        </div>

        {/* OAuth buttons */}
        <div className="mt-5 space-y-3">
          <button
            type="button"
            onClick={handleGoogle}
            disabled={googleLoading}
            className="group flex w-full items-center justify-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium text-[#1C1917] transition-all hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60"
            style={{ borderColor: "#E5E3DE", background: "#fff" }}
          >
            {googleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
            Continue with Google
          </button>
          <button
            type="button"
            onClick={handleGithub}
            className="group flex w-full items-center justify-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium text-[#1C1917] transition-all hover:-translate-y-0.5 hover:shadow-md"
            style={{ borderColor: "#E5E3DE", background: "#fff" }}
          >
            <GithubIcon />
            Continue with GitHub
          </button>
        </div>

        {/* Divider */}
        <div className="my-5 flex items-center gap-3 text-xs text-[#A8A29E]">
          <span className="h-px flex-1 bg-[#E5E3DE]" />
          or
          <span className="h-px flex-1 bg-[#E5E3DE]" />
        </div>

        {/* Two-factor step */}
        {mfaFactorId && (
          <form onSubmit={submitMfa} className="mt-5 space-y-3">
            <p className="text-sm text-[#78716C]">
              Enter the 6-digit code from your authenticator app.
            </p>
            <FloatingInput
              id="mfa"
              label="Authentication code"
              value={mfaCode}
              onChange={setMfaCode}
              autoComplete="one-time-code"
            />
            <button
              type="submit"
              disabled={loading || mfaCode.trim().length < 6}
              className="w-full rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-70"
              style={{ background: "linear-gradient(135deg,#F2532A,#d94020)" }}
            >
              {loading ? "Verifying…" : "Verify code"}
            </button>
          </form>
        )}

        {/* Email form */}
        <form
          onSubmit={handleSubmit}
          className={`space-y-3 ${mfaFactorId ? "hidden" : ""}`}
          key={renderKey.current}
        >

          {mode === "signup" && (
            <div style={{ animation: "authSlideUp 0.3s cubic-bezier(0.22,1,0.36,1) both" }}>
              <FloatingInput
                id="fullName"
                label="Full name"
                value={fullName}
                onChange={setFullName}
                autoComplete="name"
              />
            </div>
          )}
          <FloatingInput
            id="email"
            label="Email"
            type="email"
            value={email}
            onChange={setEmail}
            error={errors.email}
            autoComplete="email"
          />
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
                className="text-[#A8A29E] transition-colors hover:text-[#1C1917]"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />

          {mode === "signup" && <PasswordStrength password={password} />}



          {mode === "signin" && (
            <div className="text-right">
              <a href="/forgot-password" className="text-xs text-[#F2532A] hover:underline">
                Forgot password?
              </a>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || success}
            className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md disabled:opacity-80"
            style={{ background: success ? "#16a34a" : "linear-gradient(135deg,#F2532A,#d94020)" }}
          >
            {success ? (
              <><Check className="h-5 w-5" /> Done!</>
            ) : loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : mode === "signin" ? (
              "Sign In"
            ) : (
              "Create Account"
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-[#78716C]">
          {mode === "signin" ? "Don't have an account? " : "Already have an account? "}
          <button
            type="button"
            onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
            className="font-medium text-[#F2532A] hover:underline"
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
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="#1C1917" aria-hidden="true">
      <path d="M12 .5C5.73.5.5 5.74.5 12.02c0 5.1 3.29 9.42 7.86 10.95.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.34-1.3-1.7-1.3-1.7-1.06-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.04 1.79 2.73 1.27 3.4.97.1-.76.41-1.27.74-1.56-2.55-.29-5.23-1.28-5.23-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .98-.31 3.2 1.18a11.1 11.1 0 0 1 5.83 0c2.22-1.49 3.2-1.18 3.2-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.69 5.41-5.25 5.69.42.36.79 1.08.79 2.18v3.23c0 .31.21.67.8.56A10.97 10.97 0 0 0 23.5 12C23.5 5.74 18.27.5 12 .5z" />
    </svg>
  );
}

export default AuthForm;
