import { HumanCheck } from "@/components/auth/HumanCheck";
import { cn } from "@/lib/utils";
import React, { useState, useRef, useEffect, forwardRef, useImperativeHandle, useMemo, useCallback, createContext, Children } from "react";
// Importing class-variance-authority for the built-in button component
import { cva, type VariantProps } from "class-variance-authority";
// Importing icons from lucide-react
import { ArrowRight, Mail, Lock, Eye, EyeOff, ArrowLeft, X, AlertCircle, PartyPopper, Loader, MailCheck, ShieldCheck } from "lucide-react";
// Importing animation components from framer-motion
import { AnimatePresence, motion, useInView, Variants, Transition } from "framer-motion";
// Real auth wiring
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { redirectToAppSubdomain } from "@/lib/app-subdomain";
import { signInSecure, signUpSecure, verifyEmailSecure, resendEmailCode } from "@/lib/security.functions";
import { beginGithubLogin } from "@/lib/github-login.functions";
import { beginGoogleLogin } from "@/lib/google-login.functions";
import { getSiteGateConfig, hasVerifiedSession, verifySiteVisitor } from "@/lib/site-gate.functions";
import { validatePasswordPolicy } from "@/lib/password-policy";
import { WarpLogo } from "@/components/WarpLogo";
import { WEBSITE_COUNT, WEBSITE_TEMPLATES } from "@/lib/website-templates/catalog";

// --- Google Identity Services (ID-token sign-in) ---------------------------
// The browser receives a signed ID token straight from Google's own popup
// and hands it to the auth client — no authorization-code exchange, no
// client secret, and no detour through the auth provider's pages: the user
// only ever sees Google's popup and blackwhole.online.
const GOOGLE_CLIENT_ID =
  "682959693200-9cj4pegb92qujq87itigqs1tbl0u5fgb.apps.googleusercontent.com";

type GisIdApi = {
  initialize: (config: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    nonce?: string;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: "filled_black" | "outline" | "filled_blue" | "filled_white";
      size?: "large" | "medium" | "small";
      text?: "signin_with" | "signup_with" | "continue_with" | "signin";
      shape?: "rectangular" | "pill" | "circle" | "square";
      width?: number;
    },
  ) => void;
};

declare global {
  interface Window {
    google?: { accounts?: { id?: GisIdApi } };
  }
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// --- CONFETTI LOGIC ---
import type { ReactNode } from "react"
import type { GlobalOptions as ConfettiGlobalOptions, CreateTypes as ConfettiInstance, Options as ConfettiOptions } from "canvas-confetti"
import confetti from "canvas-confetti"

type Api = { fire: (options?: ConfettiOptions) => void }
export type ConfettiRef = Api | null
const ConfettiContext = createContext<Api>({} as Api)

const Confetti = forwardRef<ConfettiRef, React.ComponentPropsWithRef<"canvas"> & { options?: ConfettiOptions; globalOptions?: ConfettiGlobalOptions; manualstart?: boolean }>((props, ref) => {
  const { options, globalOptions = { resize: true, useWorker: true }, manualstart = false, ...rest } = props
  const instanceRef = useRef<ConfettiInstance | null>(null)
  const canvasRef = useCallback((node: HTMLCanvasElement) => {
    if (node !== null) {
      if (instanceRef.current) return
      instanceRef.current = confetti.create(node, { ...globalOptions, resize: true })
    } else {
      if (instanceRef.current) {
        instanceRef.current.reset()
        instanceRef.current = null
      }
    }
  }, [globalOptions])
  const fire = useCallback((opts = {}) => instanceRef.current?.({ ...options, ...opts }), [options])
  const api = useMemo(() => ({ fire }), [fire])
  useImperativeHandle(ref, () => api, [api])
  useEffect(() => { if (!manualstart) fire() }, [manualstart, fire])
  return <canvas ref={canvasRef} {...rest} />
})
Confetti.displayName = "Confetti";

// --- TEXT LOOP ANIMATION COMPONENT ---
type TextLoopProps = { children: React.ReactNode[]; className?: string; interval?: number; transition?: Transition; variants?: Variants; onIndexChange?: (index: number) => void; stopOnEnd?: boolean; };
export function TextLoop({ children, className, interval = 2, transition = { duration: 0.3 }, variants, onIndexChange, stopOnEnd = false }: TextLoopProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const items = Children.toArray(children);
  useEffect(() => {
    const intervalMs = interval * 1000;
    const timer = setInterval(() => {
      setCurrentIndex((current) => {
        if (stopOnEnd && current === items.length - 1) {
          clearInterval(timer);
          return current;
        }
        const next = (current + 1) % items.length;
        onIndexChange?.(next);
        return next;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [items.length, interval, onIndexChange, stopOnEnd]);
  const motionVariants: Variants = {
    initial: { y: 20, opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: -20, opacity: 0 },
  };
  return (
    <div className={cn('relative inline-block whitespace-nowrap', className)}>
      <AnimatePresence mode='popLayout' initial={false}>
        <motion.div key={currentIndex} initial='initial' animate='animate' exit='exit' transition={transition} variants={variants || motionVariants}>
          {items[currentIndex]}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// --- BUILT-IN BLUR FADE ANIMATION COMPONENT ---
interface BlurFadeProps { children: React.ReactNode; className?: string; variant?: { hidden: { y: number }; visible: { y: number } }; duration?: number; delay?: number; yOffset?: number; inView?: boolean; inViewMargin?: string; blur?: string; }
function BlurFade({ children, className, variant, duration = 0.4, delay = 0, yOffset = 6, inView = true, inViewMargin = "-50px", blur = "6px" }: BlurFadeProps) {
  const ref = useRef(null);
  const inViewResult = useInView(ref, { once: true, margin: inViewMargin as never });
  const isInView = !inView || inViewResult;
  const defaultVariants: Variants = {
    hidden: { y: yOffset, opacity: 0, filter: `blur(${blur})` },
    visible: { y: -yOffset, opacity: 1, filter: `blur(0px)` },
  };
  const combinedVariants = variant || defaultVariants;
  return (
    <motion.div ref={ref} initial="hidden" animate={isInView ? "visible" : "hidden"} exit="hidden" variants={combinedVariants} transition={{ delay: 0.04 + delay, duration, ease: "easeOut" }} className={className}>
      {children}
    </motion.div>
  );
}


// --- BUILT-IN GLASS BUTTON COMPONENT (WITH CLICK FIX) ---
const glassButtonVariants = cva("relative isolate all-unset cursor-pointer rounded-full transition-all", { variants: { size: { default: "text-base font-medium", sm: "text-sm font-medium", lg: "text-lg font-medium", icon: "h-10 w-10" } }, defaultVariants: { size: "default" } });
const glassButtonTextVariants = cva("glass-button-text relative block select-none tracking-tighter", { variants: { size: { default: "px-6 py-3.5", sm: "px-4 py-2", lg: "px-8 py-4", icon: "flex h-10 w-10 items-center justify-center" } }, defaultVariants: { size: "default" } });
export interface GlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof glassButtonVariants> { contentClassName?: string; }
const GlassButton = React.forwardRef<HTMLButtonElement, GlassButtonProps>(
  ({ className, children, size, contentClassName, onClick, ...props }, ref) => {
    const handleWrapperClick = (e: React.MouseEvent<HTMLDivElement>) => {
      const button = e.currentTarget.querySelector('button');
      if (button && e.target !== button) button.click();
    };
    return (
      <div className={cn("glass-button-wrap cursor-pointer rounded-full relative", className)} onClick={handleWrapperClick}>
        <button className={cn("glass-button relative z-10", glassButtonVariants({ size }))} ref={ref} onClick={onClick} {...props}>
          <span className={cn(glassButtonTextVariants({ size }), contentClassName)}>{children}</span>
        </button>
        <div className="glass-button-shadow rounded-full pointer-events-none"></div>
      </div>
    );
  }
);
GlassButton.displayName = "GlassButton";


// --- THEME-AWARE SVG GRADIENT BACKGROUND WITH SUBTLE ANIMATION ---
const GradientBackground = () => (
    <>
        <style>
            {` @keyframes float1 { 0% { transform: translate(0, 0); } 50% { transform: translate(-10px, 10px); } 100% { transform: translate(0, 0); } } @keyframes float2 { 0% { transform: translate(0, 0); } 50% { transform: translate(10px, -10px); } 100% { transform: translate(0, 0); } } `}
        </style>
        <svg width="100%" height="100%" viewBox="0 0 800 600" fill="none" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" className="absolute top-0 left-0 w-full h-full">
            <defs>
                <linearGradient id="rev_grad1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" style={{stopColor: 'var(--color-primary)', stopOpacity:0.8}} /><stop offset="100%" style={{stopColor: 'var(--color-chart-3)', stopOpacity:0.6}} /></linearGradient>
                <linearGradient id="rev_grad2" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" style={{stopColor: 'var(--color-chart-4)', stopOpacity:0.9}} /><stop offset="50%" style={{stopColor: 'var(--color-secondary)', stopOpacity:0.7}} /><stop offset="100%" style={{stopColor: 'var(--color-chart-1)', stopOpacity:0.6}} /></linearGradient>
                <radialGradient id="rev_grad3" cx="50%" cy="50%" r="50%"><stop offset="0%" style={{stopColor: 'var(--color-destructive)', stopOpacity:0.8}} /><stop offset="100%" style={{stopColor: 'var(--color-chart-5)', stopOpacity:0.4}} /></radialGradient>
                <filter id="rev_blur1" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="35"/></filter>
                <filter id="rev_blur2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="25"/></filter>
                <filter id="rev_blur3" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="45"/></filter>
            </defs>
            <g style={{ animation: 'float1 20s ease-in-out infinite' }}>
                <ellipse cx="200" cy="500" rx="250" ry="180" fill="url(#rev_grad1)" filter="url(#rev_blur1)" transform="rotate(-30 200 500)"/>
                <rect x="500" y="100" width="300" height="250" rx="80" fill="url(#rev_grad2)" filter="url(#rev_blur2)" transform="rotate(15 650 225)"/>
            </g>
            <g style={{ animation: 'float2 25s ease-in-out infinite' }}>
                <circle cx="650" cy="450" r="150" fill="url(#rev_grad3)" filter="url(#rev_blur3)" opacity="0.7"/>
                <ellipse cx="50" cy="150" rx="180" ry="120" fill="var(--color-accent)" filter="url(#rev_blur2)" opacity="0.8"/>
            </g>
        </svg>
    </>
);


// --- CHILD COMPONENTS ---
const GoogleIcon = (props: React.SVGProps<SVGSVGElement>) => ( <svg {...props} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" className="w-6 h-6"> <g fillRule="evenodd" fill="none"> <g fillRule="nonzero" transform="translate(3, 2)"> <path fill="#4285F4" d="M57.8123233,30.1515267 C57.8123233,27.7263183 57.6155321,25.9565533 57.1896408,24.1212666 L29.4960833,24.1212666 L29.4960833,35.0674653 L45.7515771,35.0674653 C45.4239683,37.7877475 43.6542033,41.8844383 39.7213169,44.6372555 L39.6661883,45.0037254 L48.4223791,51.7870338 L49.0290201,51.8475849 C54.6004021,46.7020943 57.8123233,39.1313952 57.8123233,30.1515267"></path> <path fill="#34A853" d="M29.4960833,58.9921667 C37.4599129,58.9921667 44.1456164,56.3701671 49.0290201,51.8475849 L39.7213169,44.6372555 C37.2305867,46.3742596 33.887622,47.5868638 29.4960833,47.5868638 C21.6960582,47.5868638 15.0758763,42.4415991 12.7159637,35.3297782 L12.3700541,35.3591501 L3.26524241,42.4054492 L3.14617358,42.736447 C7.9965904,52.3717589 17.959737,58.9921667 29.4960833,58.9921667"></path> <path fill="#FBBC05" d="M12.7159637,35.3297782 C12.0932812,33.4944915 11.7329116,31.5279353 11.7329116,29.4960833 C11.7329116,27.4640054 12.0932812,25.4976752 12.6832029,23.6623884 L12.6667095,23.2715173 L3.44779955,16.1120237 L3.14617358,16.2554937 C1.14708246,20.2539019 0,24.7439491 0,29.4960833 C0,34.2482175 1.14708246,38.7380388 3.14617358,42.736447 L12.7159637,35.3297782"></path> <path fill="#EB4335" d="M29.4960833,11.4050769 C35.0347044,11.4050769 38.7707997,13.7975244 40.9011602,15.7968415 L49.2255853,7.66898166 C44.1130815,2.91684746 37.4599129,0 29.4960833,0 C17.959737,0 7.9965904,6.62018183 3.14617358,16.2554937 L12.6832029,23.6623884 C15.0758763,16.5505675 21.6960582,11.4050769 29.4960833,11.4050769"></path> </g> </g></svg> );
const GitHubIcon = (props: React.SVGProps<SVGSVGElement>) => ( <svg {...props} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" className="w-6 h-6"> <path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/> </svg> );

const TEXT_LOOP_INTERVAL = 1.5;

// --- WEBSITE TEMPLATE TEASERS (module level so they don't remount on parent re-renders) ---
const FEATURED_IDS = ["nebula", "studio-mono", "june-park", "velvet-oak", "ember-oak", "forge", "haven-co", "codecampus"];

function MiniBar({ w = "100%", h = 6, color }: { w?: string; h?: number; color: string }) {
  return <span className="block" style={{ width: w, height: h, background: color, borderRadius: 3 }} />;
}

function WebsiteTeaser({ id }: { id: string }) {
  const t = WEBSITE_TEMPLATES.find((x) => x.id === id);
  if (!t) return null;
  const p = t.palette;
  const ink = (a: number) => (p.dark ? `rgba(255,255,255,${a})` : `rgba(15,15,20,${a})`);
  return (
    <Link to="/" search={{ template: t.id }} className="group block">
      <div className="overflow-hidden rounded-xl border border-white/10 transition-transform duration-300 group-hover:scale-[1.03]" style={{ background: p.bg }}>
        <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2" style={{ background: "rgba(0,0,0,0.28)" }}>
          <span className="h-2 w-2 rounded-full bg-[#ff5f57]" />
          <span className="h-2 w-2 rounded-full bg-[#febc2e]" />
          <span className="h-2 w-2 rounded-full bg-[#28c840]" />
        </div>
        <div className="flex h-28 flex-col px-4 pt-3">
          <span className="block h-3 w-3/4 rounded" style={{ background: p.accent }} />
          <span className="mt-1.5 block h-3 w-1/2 rounded" style={{ background: p.accent2, opacity: 0.8 }} />
          <div className="mt-2"><MiniBar w="60%" color={ink(0.25)} /></div>
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-md p-1.5" style={{ background: ink(0.06) }}>
                <span className="block h-5 rounded" style={{ background: i === 1 ? p.accent2 : p.accent, opacity: 0.55 }} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-2 text-sm font-semibold text-foreground">{t.name}</p>
      <p className="line-clamp-1 text-xs text-muted-foreground">{t.tagline}</p>
    </Link>
  );
}

// --- MAIN COMPONENT ---
type Mode = "signup" | "signin";
type ModalStatus = 'closed' | 'loading' | 'error' | 'success' | 'emailconfirm' | 'mfa';

export function GlassAuth({ redirectTo = "/dashboard" }: { redirectTo?: string }) {
  const navigate = useNavigate();
  const [humanToken, setHumanToken] = useState("");
  // The Turnstile widget never mounted (blocked script, privacy browser,
  // in-app browser, or Cloudflare's challenge host unreachable). The check
  // cannot be completed in that browser, so every sign-up path stays open
  // instead of dead-ending the form.
  const [widgetUnavailable, setWidgetUnavailable] = useState(false);
  // Turnstile tokens are single use: a new widget per attempt.
  const [humanKey, setHumanKey] = useState(0);
  const runSignUp = useServerFn(signUpSecure);
  const runSignIn = useServerFn(signInSecure);
  const runVerifyEmail = useServerFn(verifyEmailSecure);
  const runResendCode = useServerFn(resendEmailCode);
  const beginGitHubLogin = useServerFn(beginGithubLogin);
  const beginGoogle = useServerFn(beginGoogleLogin);
  const runVerifyVisitor = useServerFn(verifySiteVisitor);
  const runGateConfig = useServerFn(getSiteGateConfig);
  const runHasVerified = useServerFn(hasVerifiedSession);

  // One-time human verification at login. The visible checkbox below is the
  // single check for the whole sign-in: once it succeeds the browser is
  // remembered (bh_verified cookie, 12h) and agent calls never ask again
  // while it is valid.
  // The Turnstile site key from the server, fetched once here and passed
  // down to HumanCheck: one fetch, one verdict. The child must never fetch
  // the config a second time — two fetches can disagree and strand the user
  // with a required check that never renders.
  // null = still loading; "" = not configured (server accepts an empty token).
  const [gateSiteKey, setGateSiteKey] = useState<string | null>(null);
  // gateNeedsCheck: true = Turnstile is configured, a check is required;
  // false = not configured, the server accepts an empty token; null = still loading.
  const gateNeedsCheck = gateSiteKey === null ? null : gateSiteKey !== "";
  const [alreadyVerified, setAlreadyVerified] = useState(false);
  // The token already validated with verifySiteVisitor — Cloudflare rejects
  // a second validation of the same token ("timeout-or-duplicate").
  const verifiedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // A browser that already holds a valid bh_verified stamp (verified at
    // login or by the site gate within the last 12h) needs no checkbox.
    runHasVerified()
      .then((s) => { if (!cancelled && s.verified) setAlreadyVerified(true); })
      .catch(() => { /* unknown — fall through to the checkbox */ });
    // Learn whether a check is configured at all. If the config never
    // resolves, don't strand the user: treat it as not configured.
    const timeout = window.setTimeout(() => {
      if (!cancelled) setGateSiteKey((v) => (v === null ? "" : v));
    }, 4000);
    runGateConfig()
      .then((c) => { if (!cancelled) setGateSiteKey(c.siteKey || ""); })
      .catch(() => { if (!cancelled) setGateSiteKey(""); });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const humanOk =
    alreadyVerified || humanToken !== "" || gateNeedsCheck === false || widgetUnavailable;

  /**
   * Validate the current checkbox token exactly once and remember the
   * browser as verified (bh_verified cookie, 12h). Used by the OAuth
   * paths, which have no server-side password step to carry the token.
   * Returns false when there is no token or verification fails — the
   * caller must then stop sign-in and let the user redo the checkbox.
   */
  const ensureHumanVerified = useCallback(async (): Promise<boolean> => {
    if (alreadyVerified) return true;
    if (gateNeedsCheck === false) return true;
    // The widget could not render, so there is no token to validate. Google
    // and GitHub both return a provider-verified address, which is a stronger
    // identity signal than the checkbox; blocking them here only locks real
    // people out of their own sign-up.
    if (widgetUnavailable) return true;
    const token = humanToken;
    if (!token) return false;
    if (verifiedTokenRef.current === token) return true;
    try {
      const result = await runVerifyVisitor({ data: { token } });
      if (result.ok) {
        verifiedTokenRef.current = token;
        return true;
      }
      toast.error(result.message || "Security check failed. Complete the Cloudflare check and try again.");
    } catch {
      toast.error("Security check failed. Complete the Cloudflare check and try again.");
    }
    setHumanToken("");
    setHumanKey((k) => k + 1);
    return false;
  }, [alreadyVerified, gateNeedsCheck, humanToken, widgetUnavailable, runVerifyVisitor]);

  // Google ID-token sign-in state. The official Google button is rendered
  // invisibly over the styled button below: a real tap on it opens Google's
  // own popup on every browser (One Tap's prompt() is suppressed on most
  // mobile browsers, so it is never relied on as the click path).
  const gisNonceRef = useRef<string | null>(null);
  const gisReadyRef = useRef(false);
  // True once the Google button's iframe has actually loaded. The
  // already-rendered path below must check this, not just that the host
  // has children — otherwise a still-loading iframe is treated as live
  // and the overlay swallows taps for a dead button.
  const gisIframeLoadedRef = useRef(false);
  const [gisReady, setGisReady] = useState(false);
  // True only once Google's button has actually rendered inside the overlay.
  // Until then the overlay must not capture taps — an empty invisible layer
  // over the styled button would swallow every click and the button would
  // look dead (the styled button's own bridge fallback handles the tap).
  const [gisRendered, setGisRendered] = useState(false);
  // Coarse-pointer (touch) devices: the Google Identity Services popup is
  // unreliable on mobile browsers — a blocked popup means the button looks
  // dead and no callback ever fires. On touch, the overlay never captures
  // taps, so they always reach the styled button, which runs the bridge
  // (full-page redirect to Google OAuth) instead of the popup.
  const [isCoarsePointer, setIsCoarsePointer] = useState(false);
  useEffect(() => {
    setIsCoarsePointer(window.matchMedia("(pointer: coarse)").matches);
  }, []);
  const googleBusyRef = useRef(false);
  const googleWrapRef = useRef<HTMLDivElement | null>(null);
  const googleGisRef = useRef<HTMLDivElement | null>(null);

  const handleGoogleCredential = useCallback(
    async (credential?: string) => {
      setOauthLoading("google");
      if (!credential || !gisNonceRef.current) {
        setOauthLoading(null);
        googleBusyRef.current = false;
        toast.error("Google sign-in failed. Please try again.");
        return;
      }
      // The Google button only renders after the human check, but the token
      // can expire between the check and the popup — verify (once) before
      // signing in, never after.
      if (!(await ensureHumanVerified())) {
        setOauthLoading(null);
        googleBusyRef.current = false;
        return;
      }
      const { error } = await supabase.auth.signInWithIdToken({
        provider: "google",
        token: credential,
        nonce: gisNonceRef.current,
      });
      googleBusyRef.current = false;
      if (error) {
        // The popup credential did not sign the user in (e.g. the Google
        // provider is not enabled in Supabase, or the popup was cut off on
        // a mobile browser). Fall back to the bridge's full-page redirect
        // instead of leaving the user staring at a dead button.
        await googleBridgeFallback();
        return;
      }
      // Signed in via Google one-tap: hop to the app subdomain when we
      // are on the main host; stay here if the subdomain is not ready.
      if (!redirectToAppSubdomain(redirectTo)) {
        navigate({ to: redirectTo, replace: true });
      }
    },
    [ensureHumanVerified, navigate, redirectTo],
  );
  const googleCredentialRef = useRef(handleGoogleCredential);
  googleCredentialRef.current = handleGoogleCredential;

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      if (!window.google?.accounts?.id || gisReadyRef.current) return;
      const rawNonce = btoa(
        String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))),
      );
      const hashedNonce = await sha256Hex(rawNonce);
      if (cancelled) return;
      gisNonceRef.current = rawNonce;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        nonce: hashedNonce,
        callback: (response) => {
          void googleCredentialRef.current(response.credential);
        },
      });
      gisReadyRef.current = true;
      setGisReady(true);
    };
    if (window.google?.accounts?.id) {
      void init();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    if (existing) {
      existing.addEventListener("load", () => void init());
      return () => {
        cancelled = true;
      };
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => void init();
    document.head.appendChild(script);
    return () => {
      cancelled = true;
    };
  }, []);

  const [mode, setMode] = useState<Mode>("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authStep, setAuthStep] = useState("email");
  const [modalStatus, setModalStatus] = useState<ModalStatus>('closed');
  const [modalErrorMessage, setModalErrorMessage] = useState('');
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [confirmCode, setConfirmCode] = useState("");
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<null | "google" | "github">(null);

  // Render Google's official button invisibly over the styled Google
  // button. Re-runs when the email step remounts (the host node is new
  // then). The button renders as soon as Google's script is ready — NOT
  // gated on the human check: the iframe needs time to load, and waiting
  // for the checkbox first left a window where every tap fell through to
  // the styled button's bridge fallback. Taps are still gated separately:
  // the overlay only captures them once the iframe has loaded AND the
  // human check is done (see the overlay's class below), and the
  // credential callback verifies the human check before signing in.
  useEffect(() => {
    if (!gisReady || authStep !== "email") return;
    const host = googleGisRef.current;
    const wrap = googleWrapRef.current;
    if (!host || !wrap) return;
    // The SDK injects its iframe during renderButton; the overlay only
    // starts capturing taps once that iframe has actually LOADED. An
    // iframe *element* is not enough: its content loads async, and until
    // it does the overlay would swallow every tap while the button inside
    // is dead — the styled button's bridge fallback underneath never gets
    // the click (keyboard still worked, which is how this showed up).
    // If the iframe never loads, the overlay stays click-through and the
    // styled button stays reachable.
    const armLoadGate = () => {
      const frame = host.querySelector("iframe");
      if (!frame || frame.dataset.bhLoadWatched) return;
      frame.dataset.bhLoadWatched = "1";
      frame.addEventListener("load", () => {
        gisIframeLoadedRef.current = true;
        setGisRendered(true);
      }, { once: true });
    };
    if (host.childElementCount > 0) {
      // Already rendered (e.g. the human check just completed and the
      // effect re-ran). Only trust it when the iframe actually loaded;
      // a still-loading iframe must keep the overlay click-through.
      const frame = host.querySelector("iframe");
      if (gisIframeLoadedRef.current || !frame) {
        setGisRendered(true);
        return;
      }
      armLoadGate();
      const observer = new MutationObserver(armLoadGate);
      observer.observe(host, { childList: true });
      return () => observer.disconnect();
    }
    if (!window.google?.accounts?.id) return;
    setGisRendered(false);
    const observer = new MutationObserver(armLoadGate);
    observer.observe(host, { childList: true });
    try {
      window.google.accounts.id.renderButton(host, {
        theme: "filled_black",
        size: "large",
        text: "signin_with",
        shape: "pill",
        width: Math.max(wrap.clientWidth, 120),
      });
      armLoadGate();
    } catch {
      // GIS failed to render — leave the overlay click-through so the
      // styled button's bridge fallback stays reachable.
    }
    return () => observer.disconnect();
  }, [gisReady, authStep, humanOk]);
  const confettiRef = useRef<ConfettiRef>(null);

  const isEmailValid = /\S+@\S+\.\S+/.test(email);
  // Sign-up enforces the real server password policy; sign-in just needs a value.
  const passwordPolicyError = mode === "signup" ? validatePasswordPolicy(password) : (password ? null : "Enter your password.");
  const isPasswordValid = !passwordPolicyError;
  const isConfirmPasswordValid = confirmPassword.length > 0;

  const passwordInputRef = useRef<HTMLInputElement>(null);
  const confirmPasswordInputRef = useRef<HTMLInputElement>(null);

  const loadingSteps = mode === "signup"
    ? ["Creating your account...", "Setting things up...", "Finalizing..."]
    : ["Signing you in...", "Loading your workspace..."];
  const successMessage = mode === "signup" ? "Welcome Aboard!" : "Welcome back!";

  const fireSideCanons = () => {
    const fire = confettiRef.current?.fire;
    if (fire) {
        const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 100 };
        const particleCount = 50;
        fire({ ...defaults, particleCount, origin: { x: 0, y: 1 }, angle: 60 });
        fire({ ...defaults, particleCount, origin: { x: 1, y: 1 }, angle: 120 });
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setAuthStep("email");
    setPassword("");
    setConfirmPassword("");
    setModalStatus("closed");
    setModalErrorMessage("");
    setMfaCode("");
    setMfaFactorId(null);
  };

  /** Core auth — called by the form submit and by the step arrow in sign-in mode. */
  const submitAuth = async () => {
    if (modalStatus !== 'closed') return;
    if (mode === "signup") {
      if (authStep !== 'confirmPassword') return;
      if (password !== confirmPassword) {
        setModalErrorMessage("Passwords do not match!");
        setModalStatus('error');
        return;
      }
    } else {
      if (authStep !== 'password') return;
    }
    if (passwordPolicyError) {
      setModalErrorMessage(passwordPolicyError);
      setModalStatus('error');
      return;
    }
    setModalStatus('loading');
    try {
      const result = mode === "signup"
        ? await runSignUp({
            data: {
              email: email.trim(),
              password,
              turnstileToken: humanToken,
              widgetUnavailable,
            },
          })
        : await runSignIn({ data: { email: email.trim(), password, turnstileToken: humanToken } });
      if (!result.ok) {
        setModalErrorMessage(typeof result.error === "string" && result.error ? result.error : "Authentication failed. Please try again.");
        setModalStatus('error');
        setHumanToken("");
        setHumanKey((k) => k + 1);
        return;
      }
      if ((result as { needsEmailConfirm?: boolean }).needsEmailConfirm) {
        setModalStatus('emailconfirm');
        return;
      }
      const { accessToken, refreshToken } = result as { accessToken: string; refreshToken: string };
      const { error: sessionError } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      if (sessionError) throw sessionError;
      // If the account has an authenticator app, ask for the code first.
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const factor = (factors?.totp ?? []).find((f) => f.status === "verified");
      if (factor) {
        setMfaFactorId(factor.id);
        setMfaCode("");
        setModalStatus('mfa');
        return;
      }
      setModalStatus('success');
    } catch (err) {
      setModalErrorMessage(err instanceof Error && err.message && err.message !== "{}" ? err.message : "Authentication failed. Please try again.");
      setModalStatus('error');
    }
  };

  const handleFinalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitAuth();
  };

  // Email-confirmation code entry (the modal's Verify / Resend actions).
  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmCode.length !== 6 || confirmBusy) return;
    setConfirmBusy(true);
    try {
      const res = await runVerifyEmail({ data: { email, code: confirmCode } });
      if (res && typeof res === "object" && "ok" in res && res.ok) {
        setConfirmCode("");
        // The server mints a session for the just-verified address: log the
        // user in now instead of sending them back to sign in again by
        // hand — the old "sign in to continue" step is exactly where the
        // login loop lived on a slow connection. Without tokens (minting
        // failed), fall back to the old manual sign-in.
        const tokens = res as { accessToken?: string; refreshToken?: string };
        if (tokens.accessToken && tokens.refreshToken) {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: tokens.accessToken,
            refresh_token: tokens.refreshToken,
          });
          if (sessionError) throw sessionError;
          setModalStatus("success");
        } else {
          toast.success("Email verified! Sign in to continue.");
          setModalStatus("closed");
          switchMode("signin");
        }
      } else {
        const msg = res && typeof res === "object" && "error" in res ? String(res.error) : "";
        toast.error(msg || "That code didn't match. Check the email and try again.");
      }
    } catch {
      toast.error("Verification failed. Please try again.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleResendCode = async () => {
    if (confirmBusy) return;
    setConfirmBusy(true);
    try {
      await runResendCode({ data: { email } });
      toast.success("A new code is on its way to your inbox.");
    } catch {
      toast.error("Couldn't resend the code. Try again in a moment.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaFactorId || !mfaCode.trim()) return;
    setModalStatus('loading');
    try {
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: mfaFactorId });
      if (challengeError || !challenge) throw new Error("Could not verify the code. Try again.");
      const { error } = await supabase.auth.mfa.verify({ factorId: mfaFactorId, challengeId: challenge.id, code: mfaCode.trim() });
      if (error) throw new Error("That code didn't match.");
      setMfaFactorId(null);
      setMfaCode("");
      setModalStatus('success');
    } catch (err) {
      setModalErrorMessage(err instanceof Error && err.message ? err.message : "Verification failed.");
      setModalStatus('error');
    }
  };

  // Fallback for the styled button's own click — reachable only when the
  // official Google button has not rendered over it (e.g. Google's script
  // is still loading). Black Whole's own Google bridge keeps the flow on
  // blackwhole.online; if it is not configured there is NO hosted-OAuth
  // detour — the user gets a clear message instead of a provider page.
  const googleBridgeFallback = async () => {
    try {
      const begin = await beginGoogle();
      if (begin && begin.configured && begin.url) {
        window.location.href = begin.url;
        return;
      }
    } catch {
      // fall through to the message below
    }
    toast.error(
      "Google sign-in isn't available right now. Please continue with email.",
    );
    setOauthLoading(null);
  };

  const handleGoogle = async () => {
    if (oauthLoading || googleBusyRef.current) return;
    if (!humanOk) {
      toast.error("Complete the human check first — one quick check, then you are in.");
      return;
    }
    sessionStorage.setItem("warp_auth_redirect", redirectTo);
    setOauthLoading("google");
    // One-time verification at login: validate the checkbox token once and
    // set the bh_verified cookie before Google opens.
    if (!(await ensureHumanVerified())) {
      setOauthLoading(null);
      return;
    }
    await googleBridgeFallback();
  };

  const handleGitHub = async () => {
    if (oauthLoading) return;
    if (!humanOk) {
      toast.error("Complete the human check first — one quick check, then you are in.");
      return;
    }
    setOauthLoading("github");
    // One-time verification at login: validate the checkbox token once and
    // set the bh_verified cookie before GitHub opens.
    if (!(await ensureHumanVerified())) {
      setOauthLoading(null);
      return;
    }
    try {
      // Black Whole's own GitHub bridge: the flow runs through
      // blackwhole.online/auth/github and the session is redeemed
      // server-side, so the browser never routes through the auth
      // provider's domain.
      sessionStorage.setItem("warp_auth_redirect", redirectTo);
      const result = await beginGitHubLogin();
      window.location.href = result.url;
    } catch {
      toast.error("GitHub sign-in failed.");
      setOauthLoading(null);
    }
  };

  const handleProgressStep = () => {
    if (authStep === 'email') {
        if (isEmailValid) setAuthStep("password");
    } else if (authStep === 'password') {
        if (mode === "signin") {
            if (isPasswordValid) void submitAuth();
        } else if (isPasswordValid) {
            setAuthStep("confirmPassword");
        }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        handleProgressStep();
    }
  };

  const handleGoBack = () => {
    if (authStep === 'confirmPassword') {
        setAuthStep('password');
        setConfirmPassword('');
    }
    else if (authStep === 'password') setAuthStep('email');
  };

  const closeModal = () => {
    setModalStatus('closed');
    setModalErrorMessage('');
  };

  useEffect(() => {
      if (authStep === 'password') setTimeout(() => passwordInputRef.current?.focus(), 500);
      else if (authStep === 'confirmPassword') setTimeout(() => confirmPasswordInputRef.current?.focus(), 500);
  }, [authStep]);

  // Celebration, then into the app (app subdomain when on the main host).
  useEffect(() => {
      if (modalStatus === 'success') {
          fireSideCanons();
          const t = setTimeout(() => {
            if (!redirectToAppSubdomain(redirectTo)) {
              navigate({ to: redirectTo, replace: true });
            }
          }, 1600);
          return () => clearTimeout(t);
      }
  }, [modalStatus, navigate, redirectTo]);

  const Modal = () => (
    <AnimatePresence>
        {modalStatus !== 'closed' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
                <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative bg-card/80 border-4 border-border rounded-2xl p-8 w-full max-w-sm flex flex-col items-center gap-4 mx-2">
                    {(modalStatus === 'error') && <button onClick={closeModal} className="absolute top-2 right-2 p-1 text-muted-foreground hover:text-foreground transition-colors"><X className="w-5 h-5" /></button>}
                    {modalStatus === 'error' && <>
                        <AlertCircle className="w-12 h-12 text-destructive" />
                        <p className="text-lg font-medium text-foreground text-center">{modalErrorMessage}</p>
                        <GlassButton onClick={closeModal} size="sm" className="mt-4">Try Again</GlassButton>
                    </>}
                    {modalStatus === 'loading' &&
                        <TextLoop interval={TEXT_LOOP_INTERVAL} stopOnEnd={false}>
                            {loadingSteps.map((message, i) =>
                                <div key={i} className="flex flex-col items-center gap-4">
                                    <Loader className="w-12 h-12 text-primary animate-spin" />
                                    <p className="text-lg font-medium text-foreground">{message}</p>
                                </div>
                            )}
                        </TextLoop>
                    }
                    {modalStatus === 'success' &&
                        <div className="flex flex-col items-center gap-4">
                            <PartyPopper className="w-12 h-12 text-green-500" />
                            <p className="text-lg font-medium text-foreground">{successMessage}</p>
                        </div>
                    }
                    {modalStatus === 'emailconfirm' && <>
                        <button onClick={closeModal} className="absolute top-2 right-2 p-1 text-muted-foreground hover:text-foreground transition-colors"><X className="w-5 h-5" /></button>
                        <MailCheck className="w-12 h-12 text-primary" />
                        <p className="text-lg font-medium text-foreground text-center">Check your inbox</p>
                        <p className="text-sm text-muted-foreground text-center">We sent a 6-digit verification code to {email}. Enter it below — or just tap the link in the email.</p>
                        <form onSubmit={handleConfirmSubmit} className="flex flex-col items-center gap-4 w-full">
                            <input
                                value={confirmCode}
                                onChange={(e) => setConfirmCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                placeholder="123456"
                                inputMode="numeric"
                                autoFocus
                                className="w-40 rounded-xl border border-border bg-background px-4 py-3 text-center text-2xl tracking-[0.3em] text-foreground placeholder:text-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/50"
                            />
                            <GlassButton type="submit" size="sm" disabled={confirmBusy || confirmCode.length !== 6}>{confirmBusy ? "Verifying…" : "Verify"}</GlassButton>
                        </form>
                        <button type="button" onClick={handleResendCode} disabled={confirmBusy} className="text-sm text-foreground/70 hover:text-foreground transition-colors underline underline-offset-4">Resend code</button>
                        <GlassButton onClick={() => switchMode("signin")} size="sm" className="mt-1">Back to sign in</GlassButton>
                    </>}
                    {modalStatus === 'mfa' && <>
                        <ShieldCheck className="w-12 h-12 text-primary" />
                        <p className="text-lg font-medium text-foreground text-center">Two-factor code</p>
                        <p className="text-sm text-muted-foreground text-center">Enter the 6-digit code from your authenticator app.</p>
                        <form onSubmit={handleMfaSubmit} className="flex flex-col items-center gap-4 w-full">
                            <input
                                value={mfaCode}
                                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                placeholder="123456"
                                inputMode="numeric"
                                autoFocus
                                className="w-40 rounded-xl border border-border bg-background px-4 py-3 text-center text-2xl tracking-[0.3em] text-foreground placeholder:text-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/50"
                            />
                            <GlassButton type="submit" size="sm">Verify</GlassButton>
                        </form>
                    </>}
                </motion.div>
            </motion.div>
        )}
    </AnimatePresence>
  );

  const emailHeading = mode === "signup" ? "Get started with Us" : "Welcome back";
  const passwordHeading = mode === "signup" ? "Create your password" : "Enter your password";
  const passwordHint = mode === "signup"
    ? "At least 10 characters, with uppercase, lowercase, a number and a symbol."
    : `Signing in as ${email}`;

  return (
    <div className="bg-background min-h-screen w-screen flex flex-col">
        <style>{`
            input[type="password"]::-ms-reveal, input[type="password"]::-ms-clear { display: none !important; } input[type="password"]::-webkit-credentials-auto-fill-button, input[type="password"]::-webkit-strong-password-auto-fill-button { display: none !important; } input:-webkit-autofill, input:-webkit-autofill:hover, input:-webkit-autofill:focus, input:-webkit-autofill:active { -webkit-box-shadow: 0 0 0 30px transparent inset !important; -webkit-text-fill-color: var(--foreground) !important; background-color: transparent !important; background-clip: content-box !important; transition: background-color 5000s ease-in-out 0s !important; color: var(--foreground) !important; caret-color: var(--foreground) !important; } input:autofill { background-color: transparent !important; background-clip: content-box !important; -webkit-text-fill-color: var(--foreground) !important; color: var(--foreground) !important; } input:-internal-autofill-selected { background-color: transparent !important; background-image: none !important; color: var(--foreground) !important; -webkit-text-fill-color: var(--foreground) !important; } input:-webkit-autofill::first-line { color: var(--foreground) !important; -webkit-text-fill-color: var(--foreground) !important; }
            @property --angle-1 { syntax: "<angle>"; inherits: false; initial-value: -75deg; } @property --angle-2 { syntax: "<angle>"; inherits: false; initial-value: -45deg; }
            .glass-button-wrap { --anim-time: 400ms; --anim-ease: cubic-bezier(0.25, 1, 0.5, 1); --border-width: clamp(1px, 0.0625em, 4px); position: relative; z-index: 2; transform-style: preserve-3d; transition: transform var(--anim-time) var(--anim-ease); } .glass-button-wrap:has(.glass-button:active) { transform: rotateX(25deg); } .glass-button-shadow { --shadow-cutoff-fix: 2em; position: absolute; width: calc(100% + var(--shadow-cutoff-fix)); height: calc(100% + var(--shadow-cutoff-fix)); top: calc(0% - var(--shadow-cutoff-fix) / 2); left: calc(0% - var(--shadow-cutoff-fix) / 2); filter: blur(clamp(2px, 0.125em, 12px)); transition: filter var(--anim-time) var(--anim-ease); pointer-events: none; z-index: 0; } .glass-button-shadow::after { content: ""; position: absolute; inset: 0; border-radius: 9999px; background: linear-gradient(180deg, oklch(from var(--foreground) l c h / 20%), oklch(from var(--foreground) l c h / 10%)); width: calc(100% - var(--shadow-cutoff-fix) - 0.25em); height: calc(100% - var(--shadow-cutoff-fix) - 0.25em); top: calc(var(--shadow-cutoff-fix) - 0.5em); left: calc(var(--shadow-cutoff-fix) - 0.875em); padding: 0.125em; box-sizing: border-box; mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); mask-composite: exclude; transition: all var(--anim-time) var(--anim-ease); opacity: 1; }
            .glass-button { -webkit-tap-highlight-color: transparent; backdrop-filter: blur(clamp(1px, 0.125em, 4px)); transition: all var(--anim-time) var(--anim-ease); background: linear-gradient(-75deg, oklch(from var(--background) l c h / 5%), oklch(from var(--background) l c h / 20%), oklch(from var(--background) l c h / 5%)); box-shadow: inset 0 0.125em 0.125em oklch(from var(--foreground) l c h / 5%), inset 0 -0.125em 0.125em oklch(from var(--background) l c h / 50%), 0 0.25em 0.125em -0.125em oklch(from var(--foreground) l c h / 20%), 0 0 0.1em 0.25em inset oklch(from var(--background) l c h / 20%), 0 0 0 0 oklch(from var(--background) l c h); } .glass-button:hover { transform: scale(0.975); backdrop-filter: blur(0.01em); box-shadow: inset 0 0.125em 0.125em oklch(from var(--foreground) l c h / 5%), inset 0 -0.125em 0.125em oklch(from var(--background) l c h / 50%), 0 0.15em 0.05em -0.1em oklch(from var(--foreground) l c h / 25%), 0 0 0.05em 0.1em inset oklch(from var(--background) l c h / 50%), 0 0 0 0 oklch(from var(--background) l c h); } .glass-button-text { color: oklch(from var(--foreground) l c h / 90%); text-shadow: 0em 0.25em 0.05em oklch(from var(--foreground) l c h / 10%); transition: all var(--anim-time) var(--anim-ease); } .glass-button:hover .glass-button-text { text-shadow: 0.025em 0.025em 0.025em oklch(from var(--foreground) l c h / 12%); } .glass-button-text::after { content: ""; display: block; position: absolute; width: calc(100% - var(--border-width)); height: calc(100% - var(--border-width)); top: calc(0% + var(--border-width) / 2); left: calc(0% + var(--border-width) / 2); box-sizing: border-box; border-radius: 9999px; overflow: clip; background: linear-gradient(var(--angle-2), transparent 0%, oklch(from var(--background) l c h / 50%) 40% 50%, transparent 55%); z-index: 3; mix-blend-mode: screen; pointer-events: none; background-size: 200% 200%; background-position: 0% 50%; transition: background-position calc(var(--anim-time) * 1.25) var(--anim-ease), --angle-2 calc(var(--anim-time) * 1.25) var(--anim-ease); } .glass-button:hover .glass-button-text::after { background-position: 25% 50%; } .glass-button:active .glass-button-text::after { background-position: 50% 15%; --angle-2: -15deg; } .glass-button::after { content: ""; position: absolute; z-index: 1; inset: 0; border-radius: 9999px; width: calc(100% + var(--border-width)); height: calc(100% + var(--border-width)); top: calc(0% - var(--border-width) / 2); left: calc(0% - var(--border-width) / 2); padding: var(--border-width); box-sizing: border-box; background: conic-gradient(from var(--angle-1) at 50% 50%, oklch(from var(--foreground) l c h / 50%) 0%, transparent 5% 40%, oklch(from var(--foreground) l c h / 50%) 50%, transparent 60% 95%, oklch(from var(--foreground) l c h / 50%) 100%), linear-gradient(180deg, oklch(from var(--background) l c h / 50%), oklch(from var(--background) l c h / 50%)); mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); mask-composite: exclude; transition: all var(--anim-time) var(--anim-ease), --angle-1 500ms ease; box-shadow: inset 0 0 0 calc(var(--border-width) / 2) oklch(from var(--background) l c h / 50%); pointer-events: none; } .glass-button:hover::after { --angle-1: -125deg; } .glass-button:active::after { --angle-1: -75deg; } .glass-button-wrap:has(.glass-button:hover) .glass-button-shadow { filter: blur(clamp(2px, 0.0625em, 6px)); } .glass-button-wrap:has(.glass-button:hover) .glass-button-shadow::after { top: calc(var(--shadow-cutoff-fix) - 0.875em); opacity: 1; } .glass-button-wrap:has(.glass-button:active) .glass-button-shadow { filter: blur(clamp(2px, 0.125em, 12px)); } .glass-button-wrap:has(.glass-button:active) .glass-button-shadow::after { top: calc(var(--shadow-cutoff-fix) - 0.5em); opacity: 0.75; } .glass-button-wrap:has(.glass-button:active) .glass-button-text { text-shadow: 0.025em 0.25em 0.05em oklch(from var(--foreground) l c h / 12%); } .glass-button-wrap:has(.glass-button:active) .glass-button { box-shadow: inset 0 0.125em 0.125em oklch(from var(--foreground) l c h / 5%), inset 0 -0.125em 0.125em oklch(from var(--background) l c h / 50%), 0 0.125em 0.125em -0.125em oklch(from var(--foreground) l c h / 20%), 0 0 0.1em 0.25em inset oklch(from var(--background) l c h / 20%), 0 0.225em 0.05em 0 oklch(from var(--foreground) l c h / 5%), 0 0.25em 0 0 oklch(from var(--background) l c h / 75%), inset 0 0.25em 0.05em 0 oklch(from var(--foreground) l c h / 15%); } @media (hover: none) and (pointer: coarse) { .glass-button::after, .glass-button:hover::after, .glass-button:active::after { --angle-1: -75deg; } .glass-button .glass-button-text::after, .glass-button:active .glass-button-text::after { --angle-2: -45deg; } }
            .glass-input-wrap { position: relative; z-index: 2; transform-style: preserve-3d; border-radius: 9999px; } .glass-input { display: flex; position: relative; width: 100%; align-items: center; gap: 0.5rem; border-radius: 9999px; padding: 0.25rem; -webkit-tap-highlight-color: transparent; backdrop-filter: blur(clamp(1px, 0.125em, 4px)); transition: all 400ms cubic-bezier(0.25, 1, 0.5, 1); background: linear-gradient(-75deg, oklch(from var(--background) l c h / 5%), oklch(from var(--background) l c h / 20%), oklch(from var(--background) l c h / 5%)); box-shadow: inset 0 0.125em 0.125em oklch(from var(--foreground) l c h / 5%), inset 0 -0.125em 0.125em oklch(from var(--background) l c h / 50%), 0 0.25em 0.125em -0.125em oklch(from var(--foreground) l c h / 20%), 0 0 0.1em 0.25em inset oklch(from var(--background) l c h / 20%), 0 0 0 0 oklch(from var(--background) l c h); } .glass-input-wrap:focus-within .glass-input { backdrop-filter: blur(0.01em); box-shadow: inset 0 0.125em 0.125em oklch(from var(--foreground) l c h / 5%), inset 0 -0.125em 0.125em oklch(from var(--background) l c h / 50%), 0 0.15em 0.05em -0.1em oklch(from var(--foreground) l c h / 25%), 0 0 0.05em 0.1em inset oklch(from var(--background) l c h / 50%), 0 0 0 0 oklch(from var(--background) l c h); } .glass-input::after { content: ""; position: absolute; z-index: 1; inset: 0; border-radius: 9999px; width: calc(100% + clamp(1px, 0.0625em, 4px)); height: calc(100% + clamp(1px, 0.0625em, 4px)); top: calc(0% - clamp(1px, 0.0625em, 4px) / 2); left: calc(0% - clamp(1px, 0.0625em, 4px) / 2); padding: clamp(1px, 0.0625em, 4px); box-sizing: border-box; background: conic-gradient(from var(--angle-1) at 50% 50%, oklch(from var(--foreground) l c h / 50%) 0%, transparent 5% 40%, oklch(from var(--foreground) l c h / 50%) 50%, transparent 60% 95%, oklch(from var(--foreground) l c h / 50%) 100%), linear-gradient(180deg, oklch(from var(--background) l c h / 50%), oklch(from var(--background) l c h / 50%)); mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); mask-composite: exclude; transition: all 400ms cubic-bezier(0.25, 1, 0.5, 1), --angle-1 500ms ease; box-shadow: inset 0 0 0 calc(clamp(1px, 0.0625em, 4px) / 2) oklch(from var(--background) l c h / 50%); pointer-events: none; } .glass-input-wrap:focus-within .glass-input::after { --angle-1: -125deg; } .glass-input-text-area { position: absolute; inset: 0; border-radius: 9999px; pointer-events: none; } .glass-input-text-area::after { content: ""; display: block; position: absolute; width: calc(100% - clamp(1px, 0.0625em, 4px)); height: calc(100% - clamp(1px, 0.0625em, 4px)); top: calc(0% + clamp(1px, 0.0625em, 4px) / 2); left: calc(0% + clamp(1px, 0.0625em, 4px) / 2); box-sizing: border-box; border-radius: 9999px; overflow: clip; background: linear-gradient(var(--angle-2), transparent 0%, oklch(from var(--background) l c h / 50%) 40% 50%, transparent 55%); z-index: 3; mix-blend-mode: screen; pointer-events: none; background-size: 200% 200%; background-position: 0% 50%; transition: background-position calc(400ms * 1.25) cubic-bezier(0.25, 1, 0.5, 1), --angle-2 calc(400ms * 1.25) cubic-bezier(0.25, 1, 0.5, 1); } .glass-input-wrap:focus-within .glass-input-text-area::after { background-position: 25% 50%; }
        `}</style>

        <Confetti ref={confettiRef} manualstart className="fixed top-0 left-0 w-full h-full pointer-events-none z-[999]" />
        <Modal />

        <div className={cn( "fixed top-4 left-4 z-20 flex items-center gap-2", "md:left-1/2 md:-translate-x-1/2" )}>
            <WarpLogo size={30} animated={false} />
        </div>

        <div className={cn("flex w-full min-h-screen items-center justify-center bg-card", "relative overflow-hidden")}>
            <div className="absolute inset-0 z-0"><GradientBackground /></div>
            <fieldset disabled={modalStatus !== 'closed'} className="relative z-10 flex flex-col items-center gap-8 w-[280px] mx-auto p-4">
                <AnimatePresence mode="wait">
                    {authStep === "email" && <motion.div key="email-content" initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: "easeOut" }} className="w-full flex flex-col items-center gap-4">
                        <BlurFade delay={0.25 * 1} className="w-full"><div className="text-center"><p className="font-serif font-light text-4xl sm:text-5xl md:text-6xl tracking-tight text-foreground whitespace-nowrap">{emailHeading}</p></div></BlurFade>
                        <BlurFade delay={0.25 * 2}><p className="text-sm font-medium text-muted-foreground">Continue with</p></BlurFade>
                        <BlurFade delay={0.25 * 3}><div className="flex items-center justify-center gap-4 w-full">
                            <div ref={googleWrapRef} className="relative">
                                <GlassButton contentClassName="flex items-center justify-center gap-2" size="sm" onClick={handleGoogle} disabled={!!oauthLoading} title={!humanOk ? "Complete the human check below first" : undefined}><GoogleIcon /><span className="font-semibold text-foreground">{oauthLoading === "google" ? "..." : "Google"}</span></GlassButton>
                                <div ref={googleGisRef} className={`absolute inset-0 z-20 opacity-0 overflow-hidden rounded-full ${gisRendered && humanOk && !isCoarsePointer ? "" : "pointer-events-none"}`} />
                            </div>
                            <GlassButton contentClassName="flex items-center justify-center gap-2" size="sm" onClick={handleGitHub} disabled={!!oauthLoading} title={!humanOk ? "Complete the human check below first" : undefined}><GitHubIcon /><span className="font-semibold text-foreground">{oauthLoading === "github" ? "..." : "GitHub"}</span></GlassButton>
                        </div></BlurFade>
                        <BlurFade delay={0.25 * 4} className="w-[300px]"><div className="flex items-center w-full gap-2 py-2"><hr className="w-full border-border"/><span className="text-xs font-semibold text-muted-foreground">OR</span><hr className="w-full border-border"/></div></BlurFade>
                    </motion.div>}
                    {authStep === "password" && <motion.div key="password-title" initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: "easeOut" }} className="w-full flex flex-col items-center text-center gap-4">
                        <BlurFade delay={0} className="w-full"><div className="text-center"><p className="font-serif font-light text-4xl sm:text-5xl tracking-tight text-foreground whitespace-nowrap">{passwordHeading}</p></div></BlurFade>
                        <BlurFade delay={0.25 * 1}><p className="text-sm font-medium text-muted-foreground">{passwordHint}</p></BlurFade>
                    </motion.div>}
                     {authStep === "confirmPassword" && <motion.div key="confirm-title" initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: "easeOut" }} className="w-full flex flex-col items-center text-center gap-4">
                         <BlurFade delay={0} className="w-full"><div className="text-center"><p className="font-serif font-light text-4xl sm:text-5xl tracking-tight text-foreground whitespace-nowrap">One Last Step</p></div></BlurFade>
                         <BlurFade delay={0.25 * 1}><p className="text-sm font-medium text-muted-foreground">Confirm your password to continue</p></BlurFade>
                    </motion.div>}
                </AnimatePresence>

                {/* One-time human verification for this sign-in: a single visible
                    checkbox. It stays mounted across the email/password steps so
                    one check covers the whole login; once it succeeds the browser
                    is remembered for 12h. Hidden when this browser is already
                    verified. */}
                {!alreadyVerified && (
                  <HumanCheck
                    key={humanKey}
                    siteKey={gateSiteKey}
                    onToken={setHumanToken}
                    onWidgetUnavailable={() => setWidgetUnavailable(true)}
                  />
                )}

                <form onSubmit={handleFinalSubmit} className="w-[300px] space-y-6">
                     <AnimatePresence>
                        {authStep !== 'confirmPassword' && <motion.div key="email-password-fields" exit={{ opacity: 0, filter: 'blur(4px)' }} transition={{ duration: 0.3, ease: "easeOut" }} className="w-full space-y-6">
                            <BlurFade delay={authStep === 'email' ? 0.25 * 5 : 0} inView={true} className="w-full">
                                <div className="relative w-full">
                                    <AnimatePresence>
                                        {authStep === "password" && <motion.div initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.3, delay: 0.4 }} className="absolute -top-6 left-4 z-10"><label className="text-xs text-muted-foreground font-semibold">Email</label></motion.div>}
                                    </AnimatePresence>
                                    <div className="glass-input-wrap w-full"><div className="glass-input">
                                        <span className="glass-input-text-area"></span>
                                        <div className={cn( "relative z-10 flex-shrink-0 flex items-center justify-center overflow-hidden transition-all duration-300 ease-in-out", email.length > 20 && authStep === 'email' ? "w-0 px-0" : "w-10 pl-2" )}><Mail className="h-5 w-5 text-foreground/80 flex-shrink-0" /></div>
                                        <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={handleKeyDown} className={cn("relative z-10 h-full w-0 flex-grow bg-transparent text-foreground placeholder:text-foreground/60 focus:outline-none transition-[padding-right] duration-300 ease-in-out delay-300", isEmailValid && authStep === 'email' ? "pr-2" : "pr-0")} />
                                        <div className={cn( "relative z-10 flex-shrink-0 overflow-hidden transition-all duration-300 ease-in-out", isEmailValid && authStep === 'email' ? "w-10 pr-1" : "w-0" )}><GlassButton type="button" onClick={handleProgressStep} size="icon" aria-label="Continue with email" contentClassName="text-foreground/80 hover:text-foreground"><ArrowRight className="w-5 h-5" /></GlassButton></div>
                                    </div></div>
                                </div>
                            </BlurFade>
                            <AnimatePresence>
                                {authStep === "password" && <BlurFade key="password-field" className="w-full">
                                    <div className="relative w-full">
                                        <AnimatePresence>
                                            {password.length > 0 && <motion.div initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.3 }} className="absolute -top-6 left-4 z-10"><label className="text-xs text-muted-foreground font-semibold">Password</label></motion.div>}
                                        </AnimatePresence>
                                        <div className="glass-input-wrap w-full"><div className="glass-input">
                                            <span className="glass-input-text-area"></span>
                                            <div className="relative z-10 flex-shrink-0 flex items-center justify-center w-10 pl-2">
                                                {isPasswordValid ? <button type="button" aria-label="Toggle password visibility" onClick={() => setShowPassword(!showPassword)} className="text-foreground/80 hover:text-foreground transition-colors p-2 rounded-full">{showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}</button> : <Lock className="h-5 w-5 text-foreground/80 flex-shrink-0" />}
                                            </div>
                                            <input ref={passwordInputRef} type={showPassword ? "text" : "password"} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={handleKeyDown} className="relative z-10 h-full w-0 flex-grow bg-transparent text-foreground placeholder:text-foreground/60 focus:outline-none" />
                                            <div className={cn( "relative z-10 flex-shrink-0 overflow-hidden transition-all duration-300 ease-in-out", isPasswordValid ? "w-10 pr-1" : "w-0" )}><GlassButton type="button" onClick={handleProgressStep} size="icon" aria-label={mode === "signin" ? "Sign in" : "Continue"} contentClassName="text-foreground/80 hover:text-foreground"><ArrowRight className="w-5 h-5" /></GlassButton></div>
                                        </div></div>
                                    </div>
                                    <BlurFade inView delay={0.2}><button type="button" onClick={handleGoBack} className="mt-4 flex items-center gap-2 text-sm text-foreground/70 hover:text-foreground transition-colors"><ArrowLeft className="w-4 h-4" /> Go back</button></BlurFade>
                                </BlurFade>}
                            </AnimatePresence>
                        </motion.div>}
                    </AnimatePresence>
                    <AnimatePresence>
                        {authStep === 'confirmPassword' && mode === "signup" && <BlurFade key="confirm-password-field" className="w-full">
                            <div className="relative w-full">
                                <AnimatePresence>
                                    {confirmPassword.length > 0 && <motion.div initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.3 }} className="absolute -top-6 left-4 z-10"><label className="text-xs text-muted-foreground font-semibold">Confirm Password</label></motion.div>}
                                </AnimatePresence>
                                <div className="glass-input-wrap w-[300px]"><div className="glass-input">
                                    <span className="glass-input-text-area"></span>
                                    <div className="relative z-10 flex-shrink-0 flex items-center justify-center w-10 pl-2">
                                        {isConfirmPasswordValid ? <button type="button" aria-label="Toggle confirm password visibility" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="text-foreground/80 hover:text-foreground transition-colors p-2 rounded-full">{showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}</button> : <Lock className="h-5 w-5 text-foreground/80 flex-shrink-0" />}
                                    </div>
                                    <input ref={confirmPasswordInputRef} type={showConfirmPassword ? "text" : "password"} placeholder="Confirm Password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="relative z-10 h-full w-0 flex-grow bg-transparent text-foreground placeholder:text-foreground/60 focus:outline-none" />
                                    <div className={cn( "relative z-10 flex-shrink-0 overflow-hidden transition-all duration-300 ease-in-out", isConfirmPasswordValid ? "w-10 pr-1" : "w-0" )}><GlassButton type="submit" size="icon" aria-label="Finish sign-up" contentClassName="text-foreground/80 hover:text-foreground"><ArrowRight className="w-5 h-5" /></GlassButton></div>
                                </div></div>
                            </div>
                            <BlurFade inView delay={0.2}><button type="button" onClick={handleGoBack} className="mt-4 flex items-center gap-2 text-sm text-foreground/70 hover:text-foreground transition-colors"><ArrowLeft className="w-4 h-4" /> Go back</button></BlurFade>
                        </BlurFade>}
                    </AnimatePresence>
                </form>

                <BlurFade delay={0.2}>
                    <button
                        type="button"
                        onClick={() => switchMode(mode === "signup" ? "signin" : "signup")}
                        className="text-sm text-foreground/70 hover:text-foreground transition-colors"
                    >
                        {mode === "signup" ? "Already have an account? Sign in" : "New to Black Whole? Create an account"}
                    </button>
                </BlurFade>
                {mode === "signin" && (
                    <BlurFade delay={0.25}>
                        <Link
                            to="/forgot-password"
                            className="text-sm font-medium text-foreground/70 underline-offset-4 transition-colors hover:text-foreground hover:underline"
                        >
                            Forgot password?
                        </Link>
                    </BlurFade>
                )}
            </fieldset>
        </div>

        <section className="relative z-10 border-t border-white/10 bg-background px-5 py-16 sm:px-8">
            <div className="mx-auto max-w-6xl">
                <BlurFade className="text-center">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-fuchsia-400/80">Ready-made websites</p>
                    <p className="mt-2 font-serif font-light text-4xl sm:text-5xl tracking-tight text-foreground">Start from a template.</p>
                    <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground">
                        {WEBSITE_COUNT}+ complete website designs — SaaS, portfolios, stores, restaurants and more.
                        Sign in, pick one, and start building.
                    </p>
                </BlurFade>
                <div className="mt-8 grid grid-cols-2 gap-5 lg:grid-cols-4">
                    {FEATURED_IDS.map((id) => <WebsiteTeaser key={id} id={id} />)}
                </div>
                <BlurFade delay={0.15} className="mt-10 flex justify-center">
                    <Link to="/templates">
                        <GlassButton size="sm" contentClassName="flex items-center gap-2">
                            <span className="font-semibold text-foreground">View all {WEBSITE_COUNT} templates</span>
                            <ArrowRight className="w-4 h-4" />
                        </GlassButton>
                    </Link>
                </BlurFade>
            </div>
        </section>
    </div>
  );
};
