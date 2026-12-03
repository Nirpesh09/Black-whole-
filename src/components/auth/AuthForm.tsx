import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Eye, EyeOff, Check } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { PasswordStrength } from "@/components/auth/PasswordStrength";
import { validatePasswordPolicy } from "@/lib/password-policy";
import { signInSecure, signUpSecure } from "@/lib/security.functions";
import { beginGithubLogin } from "@/lib/github-login.functions";

type Mode = "signin" | "signup";

function validateEmail(email: string): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
  return null;
}

/** Floating-label input on the dark auth surface. */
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
    <div className="space-y-1.5">
      <div
        className={`auth-field ${error ? "animate-shake" : ""}`}
        data-error={error ? "true" : "false"}
      >
        <label
          htmlFor={id}
          className="pointer-events-none absolute left-3.5 z-10 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            top: floated ? 7 : "50%",
            transform: floated ? "none" : "translateY(-50%)",
            fontSize: floated ? 10.5 : 14,
            letterSpacing: floated ? "0.08em" : "normal",
            textTransform: floated ? "uppercase" : "none",
            color: error ? "#ff6b8a" : floated ? "#38d9f5" : "#5d707a",
          }}
        >
          {label}
        </label>
        <input
          id={id}
          type={type}
          value={value}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onFocusCapture={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent px-3.5 pb-2.5 pt-6 text-[15px] text-[#f2f7fa] caret-[#38d9f5] outline-none"
        />
        {rightSlot && (
          <div className="absolute right-3.5 top-1/2 -translate-y-1/2">{rightSlot}</div>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} className="animate-fade-slide-up px-1 text-xs text-[#ff6b8a]">
          {error}
        </p>
      )}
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
  const beginGitHubLogin = useServerFn(beginGithubLogin);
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
      let result =
        mode === "signup"
          ? await runSignUp({
              data: {
                email: liveEmail,
                password: livePassword,
                displayName: liveName.trim() || undefined,
              },
            })
          : await runSignIn({ data: { email: liveEmail, password: livePassword, adminPortal } });

      if (!result.ok && "adminPortal" in result && result.adminPortal && mode === "signin") {
        // Staff signing in on the normal form: go straight through the staff portal.
        setAdminPortal(true);
        result = await runSignIn({ data: { email: liveEmail, password: livePassword, adminPortal: true } });
        if (result.ok && "accessToken" in result) {
          const { error: se } = await supabase.auth.setSession({
            access_token: result.accessToken,
            refresh_token: result.refreshToken,
          });
          if (se) throw se;
          setLoading(false);
          setSuccess(true);
          navigate({ to: "/secure-admin-access", replace: true });
          return;
        }
      }
      if (!result.ok) {
        setLoading(false);
        const msg = typeof result.error === "string" && result.error ? result.error : "Sign-in failed. Check your email and password.";
        result = { ...result, error: msg };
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
      toast.error(err instanceof Error && err.message && err.message !== "{}" ? err.message : "Authentication failed. Please try again.");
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
    sessionStorage.setItem("warp_auth_redirect", redirectTo);
    beginGitHubLogin()
      .then((result) => {
        window.location.href = result.url;
      })
      .catch(() => {
        toast.error("GitHub sign-in failed.");
        setGoogleLoading(false);
      });
  }

  return (
    <div className="auth-card w-full px-6 py-9 sm:px-9 sm:py-11">
      {/* Animated entrance wrapper */}
      <div className="mx-auto w-full max-w-sm">
        {adminPortal && (
          <div className="mb-4 rounded-xl border border-[rgba(56,217,245,0.28)] bg-[rgba(56,217,245,0.07)] px-4 py-3 text-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#38d9f5]">
              Secure admin entry
            </p>
            <p className="mt-1 text-xs text-[#7f939d]">
              Sign in, then verify your authenticator code to unlock the console.
            </p>
          </div>
        )}

        {adminNotice && !adminPortal && (
          <div className="mb-4 rounded-xl border border-[rgba(255,196,107,0.32)] bg-[rgba(255,196,107,0.08)] px-4 py-3">
            <p className="text-sm font-semibold text-[#f2f7fa]">
              Administrators don&apos;t sign in here
            </p>
            <p className="mt-1 text-xs text-[#9db0bb]">
              Your account has admin access. Use the secure admin entry point instead:
            </p>
            <a
              href="/auth?admin=1"
              className="mt-2 inline-flex rounded-lg bg-[#38d9f5] px-3 py-1.5 text-xs font-semibold text-[#031014] transition-opacity hover:opacity-90"
            >
              Go to secure admin sign-in
            </a>
          </div>
        )}

        <h1
          className="text-center font-display text-[26px] font-bold text-[#f2f7fa]"
          style={{ letterSpacing: "-0.03em" }}
        >
          {adminPortal
            ? "Admin sign-in"
            : mode === "signin"
              ? "Welcome back"
              : "Create your account"}
        </h1>
        <p className="mt-2 text-center text-sm leading-relaxed text-[#9db0bb]">
          {mode === "signin"
            ? "Sign in to pick up exactly where you left off."
            : "Free to start. No card, no setup — describe an idea and ship it."}
        </p>

        {/* Tab switcher */}
        <div
          className="relative mt-6 grid grid-cols-2 rounded-xl border border-[rgba(145,213,225,0.14)] bg-black/30 p-1"
          role="tablist"
          aria-label="Sign in or create an account"
        >
          <span
            className="absolute inset-y-1 w-[calc(50%-4px)] rounded-lg border border-[rgba(56,217,245,0.35)] bg-[rgba(56,217,245,0.14)] shadow-[0_0_20px_-6px_rgba(56,217,245,0.7)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: mode === "signin" ? "translateX(4px)" : "translateX(calc(100% + 4px))",
            }}
          />
          {(["signin", "signup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => switchMode(m)}
              className="relative z-10 rounded-lg py-2 text-sm font-medium transition-colors"
              style={{ color: mode === m ? "#e8f3f7" : "#7f939d" }}
            >
              {m === "signin" ? "Sign In" : "Sign Up"}
            </button>
          ))}
        </div>

        {/* OAuth buttons */}
        <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleGoogle}
            disabled={googleLoading}
            className="auth-oauth flex w-full items-center justify-center gap-2.5 px-4 py-3 text-sm font-medium disabled:opacity-60"
          >
            {googleLoading ? <Spinner className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
            Google
          </button>
          <button
            type="button"
            onClick={handleGithub}
            className="auth-oauth flex w-full items-center justify-center gap-2.5 px-4 py-3 text-sm font-medium"
          >
            <GithubIcon className="text-[#f2f7fa]" />
            GitHub
          </button>
        </div>

        {/* Divider */}
        <div className="my-6 flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-[#5d707a]">
          <span className="h-px flex-1 bg-[rgba(145,213,225,0.14)]" />
          or
          <span className="h-px flex-1 bg-[rgba(145,213,225,0.14)]" />
        </div>

        {/* Two-factor step */}
        {mfaFactorId && (
          <form onSubmit={submitMfa} className="mb-2 space-y-3">
            <p className="text-sm text-[#9db0bb]">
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
              className="auth-cta w-full rounded-xl px-4 py-3 text-sm font-semibold"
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
            <div style={{ animation: "auth-rise 0.34s cubic-bezier(0.22,1,0.36,1) both" }}>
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
                className="text-[#5d707a] transition-colors hover:text-[#dbe9ef]"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />

          {mode === "signup" && <PasswordStrength password={password} />}

          {mode === "signin" && (
            <div className="text-right">
              <a
                href="/forgot-password"
                className="text-xs font-medium text-[#38d9f5] transition-colors hover:text-[#7ce6f8]"
              >
                Forgot password?
              </a>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || success}
            className="auth-cta flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold"
            style={
              success ? { background: "#16a34a", color: "#fff", boxShadow: "none" } : undefined
            }
          >
            {success ? (
              <>
                <Check className="h-5 w-5" /> Done!
              </>
            ) : loading ? (
              <>
                <Spinner className="h-4 w-4 animate-spin" />{" "}
                {mode === "signin" ? "Signing in…" : "Creating account…"}
              </>
            ) : mode === "signin" ? (
              "Sign In"
            ) : (
              "Create Account"
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#7f939d]">
          {mode === "signin" ? "Don't have an account? " : "Already have an account? "}
          <button
            type="button"
            onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
            className="font-semibold text-[#38d9f5] transition-colors hover:text-[#7ce6f8]"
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
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.99 10.99 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg
      className={`h-4 w-4 ${className ?? ""}`}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 .5C5.73.5.5 5.74.5 12.02c0 5.1 3.29 9.42 7.86 10.95.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.34-1.3-1.7-1.3-1.7-1.06-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.04 1.79 2.73 1.27 3.4.97.1-.76.41-1.27.74-1.56-2.55-.29-5.23-1.28-5.23-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .98-.31 3.2 1.18a11.1 11.1 0 0 1 5.83 0c2.22-1.49 3.2-1.18 3.2-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.69 5.41-5.25 5.69.42.36.79 1.08.79 2.18v3.23c0 .31.21.67.8.56A10.97 10.97 0 0 0 23.5 12C23.5 5.74 18.27.5 12 .5z" />
    </svg>
  );
}

export default AuthForm;
