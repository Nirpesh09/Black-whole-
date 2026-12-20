/**
 * CookieBanner — local opt-in preferences. This is not a certified CMP.
 *
 * Consent is stored in localStorage under "warp_cookie_consent":
 *   "all"       — analytics + advertising accepted
 *   "essential" — essential only (AdSense / analytics blocked)
 *   "dismissed" — user explicitly dismissed without choosing (treated as essential)
 *
 * Other parts of the app read this value to decide whether to load AdSense:
 *   import { hasAdConsent } from "@/components/ads/CookieBanner";
 */

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Cookie, X, ChevronDown, ChevronUp, Shield, BarChart2, Megaphone } from "lucide-react";

export type ConsentLevel = "all" | "essential" | "dismissed" | "custom" | null;

const CONSENT_KEY = "warp_cookie_consent";
const PREFS_KEY = "warp_cookie_consent_prefs";
let storageDenied = false;

export interface ConsentPrefs {
  analytics: boolean;
  advertising: boolean;
}

export function getConsentLevel(): ConsentLevel {
  if (storageDenied) return "essential";
  if (typeof window === "undefined") return null;
  try {
    return (localStorage.getItem(CONSENT_KEY) as ConsentLevel) ?? null;
  } catch {
    return null;
  }
}

export function getConsentPrefs(): ConsentPrefs | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? (JSON.parse(raw) as ConsentPrefs) : null;
  } catch {
    return null;
  }
}

export function hasAdConsent(): boolean {
  const level = getConsentLevel();
  if (level === "all") return true;
  if (level === "custom") return getConsentPrefs()?.advertising === true;
  return false;
}

export function hasAnalyticsConsent(): boolean {
  const level = getConsentLevel();
  if (level === "all") return true;
  if (level === "custom") return getConsentPrefs()?.analytics === true;
  return false;
}

/** Push the choice into Google Consent Mode v2. Safe no-op when gtag is absent. */
function pushConsentMode(level: ConsentLevel) {
  const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag !== "function") return;
  const prefs = level === "custom" ? getConsentPrefs() : null;
  const analytics = level === "all" || (level === "custom" && prefs?.analytics === true);
  const advertising = level === "all" || (level === "custom" && prefs?.advertising === true);
  try {
    gtag("consent", "update", {
      ad_storage: advertising ? "granted" : "denied",
      ad_user_data: advertising ? "granted" : "denied",
      ad_personalization: advertising ? "granted" : "denied",
      analytics_storage: analytics ? "granted" : "denied",
    });
  } catch {
    /* consent updates must never break the page */
  }
}

export function setConsentLevel(level: Exclude<ConsentLevel, null>, prefs?: ConsentPrefs) {
  if (typeof window === "undefined") return;
  try {
    if (level === "custom" && prefs) {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } else {
      localStorage.removeItem(PREFS_KEY);
    }
    localStorage.setItem(CONSENT_KEY, level);
    storageDenied = false;
  } catch {
    // Storage can be unavailable in private browsing. Default to essential only.
    storageDenied = true;
    level = "essential";
  }
  pushConsentMode(level);
  // Fire custom event so __root.tsx can react without a full re-render
  window.dispatchEvent(new CustomEvent("warp:consent", { detail: { level } }));
}

/** Re-open the banner (e.g. from the Cookie Policy page's "cookie settings" link). */
export function openCookieSettings() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("warp:reopen-consent"));
}

// ─── Detail row ────────────────────────────────────────────────────────────

function ConsentRow({
  icon: Icon,
  title,
  description,
  required,
  checked,
  onChange,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  required?: boolean;
  checked: boolean;
  onChange?: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start gap-3 py-3 border-b border-[#F0EDE8] last:border-0">
      <div
        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
        style={{ background: "#FFF7F4", border: "1px solid #FCE8E1" }}
      >
        <Icon className="h-4 w-4" style={{ color: "#F2532A" }} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-[#1C1917]">{title}</span>
          {required ? (
            <span className="shrink-0 rounded-full bg-[#F0EDE8] px-2 py-0.5 text-[10px] font-semibold text-[#78716C]">
              Always on
            </span>
          ) : (
            <button
              type="button"
              role="switch"
              aria-checked={checked}
              onClick={() => onChange?.(!checked)}
              className="relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2532A]"
              style={{ background: checked ? "#F2532A" : "#D6D3D1" }}
            >
              <span
                className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-200"
                style={{ left: checked ? "calc(100% - 18px)" : 2 }}
              />
            </button>
          )}
        </div>
        <p className="mt-0.5 text-xs text-[#78716C] leading-relaxed">{description}</p>
      </div>
    </div>
  );
}

// ─── Main banner ────────────────────────────────────────────────────────────

export function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // Non-essential categories start OFF — the user must actively opt in.
  const [analytics, setAnalytics] = useState(false);
  const [advertising, setAdvertising] = useState(false);

  useEffect(() => {
    // Show banner only if no consent stored yet
    const current = getConsentLevel();
    if (current) pushConsentMode(current);
    else {
      // Small delay so it doesn't flash on first paint
      const t = setTimeout(() => setVisible(true), 900);
      return () => clearTimeout(t);
    }
  }, []);

  // Re-opened from "cookie settings" links (Cookie Policy page / footer).
  useEffect(() => {
    const reopen = () => {
      const level = getConsentLevel();
      const prefs = getConsentPrefs();
      if (level === "all") {
        setAnalytics(true);
        setAdvertising(true);
      } else if (level === "custom" && prefs) {
        setAnalytics(prefs.analytics);
        setAdvertising(prefs.advertising);
      } else {
        setAnalytics(false);
        setAdvertising(false);
      }
      setExpanded(true);
      setVisible(true);
    };
    window.addEventListener("warp:reopen-consent", reopen);
    return () => window.removeEventListener("warp:reopen-consent", reopen);
  }, []);

  if (!visible) return null;

  function accept() {
    setConsentLevel("all");
    setVisible(false);
  }

  function savePreferences() {
    // Honest granularity: advertising only turns on when explicitly enabled.
    if (analytics && advertising) setConsentLevel("all");
    else if (!analytics && !advertising) setConsentLevel("essential");
    else setConsentLevel("custom", { analytics, advertising });
    setVisible(false);
  }

  function rejectAll() {
    setConsentLevel("essential");
    setVisible(false);
  }

  function dismiss() {
    setConsentLevel("dismissed");
    setVisible(false);
  }

  return (
    <AnimatePresence>
      {visible && (
        <>
          {/* Backdrop (mobile) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] bg-black/20 backdrop-blur-sm lg:hidden"
            onClick={dismiss}
          />

          {/* Banner */}
          <motion.div
            initial={{ opacity: 0, y: 32, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 32, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            className="fixed bottom-4 left-4 right-4 z-[100] mx-auto max-w-lg rounded-2xl bg-white shadow-2xl"
            style={{ border: "1px solid #E5E3DE" }}
            role="dialog"
            aria-labelledby="cookie-title"
            aria-modal="true"
          >
            {/* Header */}
            <div className="flex items-start gap-3 p-5 pb-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ background: "#FFF7F4", border: "1px solid #FCE8E1" }}
              >
                <Cookie className="h-4 w-4" style={{ color: "#F2532A" }} />
              </div>
              <div className="flex-1">
                <h2 id="cookie-title" className="text-sm font-semibold text-[#1C1917]">
                  We use cookies
                </h2>
                <p className="mt-0.5 text-xs text-[#78716C] leading-relaxed">
                  We use cookies and similar technologies to personalise content, analyse traffic, and
                  serve relevant ads. You can choose which categories to allow.{" "}
                  <a href="/privacy" className="text-[#F2532A] hover:underline">
                    Privacy Policy
                  </a>
                </p>
              </div>
              <button
                onClick={dismiss}
                className="shrink-0 rounded-lg p-1 text-[#A8A29E] transition-colors hover:bg-[#F7F7F5] hover:text-[#1C1917]"
                aria-label="Dismiss"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Expandable preferences */}
            <AnimatePresence initial={false}>
              {expanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="overflow-hidden"
                >
                  <div className="px-5 pb-2">
                    <ConsentRow
                      icon={Shield}
                      title="Essential"
                      description="Authentication, security, and core app functionality. Cannot be disabled."
                      required
                      checked
                    />
                    <ConsentRow
                      icon={BarChart2}
                      title="Analytics"
                      description="Helps us understand how visitors use Black Whole so we can improve it (PostHog and our own visitor tracker). When signed in, usage is linked to your account."
                      checked={analytics}
                      onChange={setAnalytics}
                    />
                    <ConsentRow
                      icon={Megaphone}
                      title="Advertising"
                      description="Personalised ads via Google AdSense help keep Black Whole free for everyone."
                      checked={advertising}
                      onChange={setAdvertising}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-4 pt-2">
              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                className="flex items-center gap-1 text-xs font-medium text-[#78716C] hover:text-[#1C1917] transition-colors"
              >
                {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                {expanded ? "Hide options" : "Customise"}
              </button>

              <div className="flex items-center gap-2">
                {expanded ? (
                  <>
                    <button
                      type="button"
                      onClick={rejectAll}
                      className="rounded-lg border border-[#E5E3DE] px-3 py-1.5 text-xs font-medium text-[#78716C] transition-colors hover:bg-[#F7F7F5]"
                    >
                      Reject all
                    </button>
                    <button
                      type="button"
                      onClick={savePreferences}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-all hover:-translate-y-px hover:shadow-md"
                      style={{ background: "linear-gradient(135deg,#F2532A,#d94020)" }}
                    >
                      Save preferences
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={rejectAll}
                      className="rounded-lg border border-[#E5E3DE] px-3 py-1.5 text-xs font-medium text-[#78716C] transition-colors hover:bg-[#F7F7F5]"
                    >
                      Essential only
                    </button>
                    <button
                      type="button"
                      onClick={accept}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-all hover:-translate-y-px hover:shadow-md"
                      style={{ background: "linear-gradient(135deg,#F2532A,#d94020)" }}
                    >
                      Accept all
                    </button>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export default CookieBanner;
