/**
 * AdUnit — Google AdSense ad slot component.
 *
 * Only renders if the user has granted ad consent (via CookieBanner).
 * Handles script readiness, slot initialisation, and responsive sizing.
 *
 * Usage:
 *   <AdUnit slot="1234567890" format="auto" />
 *   <AdUnit slot="1234567890" format="rectangle" style={{ minHeight: 250 }} />
 *
 * Ad formats:
 *   "auto"        — responsive (recommended for most placements)
 *   "rectangle"   — 300×250 medium rectangle
 *   "horizontal"  — short responsive banner
 *   "leaderboard" — 728×90 horizontal banner
 *   "in-article"  — native in-feed / in-article
 *   "fluid"       — fluid width (for sidebar / mixed content)
 */

import { useEffect, useRef, useState } from "react";
import { hasAdConsent } from "@/components/ads/CookieBanner";
import { useAdVisibility } from "@/hooks/use-ad-visibility";
import { ADSENSE_PUBLISHER_ID, adSenseScriptSrc, isAdSenseArticle } from "@/lib/adsense";
import {
  AD_PROVIDER,
  CUSTOM_AD_GLOBAL,
  CUSTOM_AD_SLOT_ID,
  isCustomAdConfigured,
  loadCustomAdScript,
} from "@/lib/ad-network";

type AdFormat = "auto" | "rectangle" | "horizontal" | "leaderboard" | "in-article" | "fluid";

interface AdUnitProps {
  /** AdSense ad-slot ID (numeric string from your AdSense account). */
  slot: string;
  format?: AdFormat;
  className?: string;
  style?: React.CSSProperties;
  /** If true, renders a labelled placeholder in development when AdSense isn't loaded. */
  showDevPlaceholder?: boolean;
  articleSlug?: string;
}

const FORMAT_STYLES: Record<AdFormat, React.CSSProperties> = {
  auto: { display: "block" },
  rectangle: { display: "inline-block", width: 300, height: 250 },
  horizontal: { display: "block", width: "100%", height: "100%" },
  leaderboard: { display: "inline-block", width: 728, height: 90 },
  "in-article": { display: "block", textAlign: "center" },
  fluid: { display: "block" },
};

const FORMAT_ATTRS: Record<AdFormat, Record<string, string>> = {
  auto: { "data-ad-format": "auto", "data-full-width-responsive": "true" },
  rectangle: {},
  horizontal: { "data-ad-format": "horizontal", "data-full-width-responsive": "true" },
  leaderboard: {},
  "in-article": { "data-ad-format": "fluid", "data-ad-layout": "in-article" },
  fluid: { "data-ad-format": "fluid" },
};

export function AdUnit({
  slot,
  format = "auto",
  className = "",
  style,
  showDevPlaceholder = true,
  articleSlug,
}: AdUnitProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [consent, setConsent] = useState(false);
  const pushedRef = useRef(false);
  const isDev = import.meta.env.DEV;
  const { showAds } = useAdVisibility();
  const eligible =
    AD_PROVIDER === "adsense" &&
    showAds &&
    consent &&
    typeof window !== "undefined" &&
    isAdSenseArticle(articleSlug, window.location.hostname);

  // React to live consent changes (user clicking Accept in the banner)
  useEffect(() => {
    const handler = () => setConsent(hasAdConsent());
    handler();
    window.addEventListener("warp:consent", handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener("warp:consent", handler);
      window.removeEventListener("storage", handler);
    };
  }, []);

  // Custom network (Monetag / Adsterra / direct sponsor): load the loader and
  // fire its global render hook once, after consent.
  useEffect(() => {
    if (AD_PROVIDER !== "custom" || !isCustomAdConfigured()) return;
    if (!showAds || !consent) return;
    let cancelled = false;
    void loadCustomAdScript().then(() => {
      if (cancelled) return;
      const fn = CUSTOM_AD_GLOBAL
        ? (window as unknown as Record<string, unknown>)[CUSTOM_AD_GLOBAL]
        : undefined;
      if (typeof fn === "function") {
        try {
          (fn as () => void)();
        } catch {
          /* network hook signature varies; the loader usually renders on its own */
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [consent, showAds]);

  // AdSense supports a pre-load queue. No polling and no network requests
  // until the current article, user and advertising choice are all eligible.
  useEffect(() => {
    if (!eligible) {
      pushedRef.current = false;
      return;
    }
    if (isDev || pushedRef.current || !ref.current || !hasAdConsent()) return;
    if (!document.querySelector('script[src*="adsbygoogle.js"]')) {
      const script = document.createElement("script");
      script.src = adSenseScriptSrc();
      script.async = true;
      script.crossOrigin = "anonymous";
      document.head.appendChild(script);
    }
    const client = window as Window & { adsbygoogle?: unknown[] };
    try {
      (client.adsbygoogle ??= []).push({});
      pushedRef.current = true;
    } catch {
      // An unavailable ad must never interrupt reading.
    }
  }, [eligible, isDev]);

  if (!showAds || !consent || AD_PROVIDER === "none") return null;
  if (AD_PROVIDER === "adsense" && !eligible) return null;

  // Custom network: a plain container the remote loader fills in place.
  if (AD_PROVIDER === "custom") {
    if (!isCustomAdConfigured()) return null;
    return (
      <div ref={ref} className={className} style={style} aria-label="Advertisement">
        <div id={CUSTOM_AD_SLOT_ID} data-bw-ad-slot={CUSTOM_AD_SLOT_ID} />
      </div>
    );
  }

  // Dev placeholder (AdSense never loads in dev/localhost)
  if (isDev && showDevPlaceholder) {
    return (
      <div
        ref={ref}
        className={className}
        style={{
          background:
            "repeating-linear-gradient(45deg,#f9f5f2 0px,#f9f5f2 10px,#fff 10px,#fff 20px)",
          border: "1.5px dashed #D6D3D1",
          borderRadius: 8,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
          minHeight:
            format === "rectangle"
              ? 250
              : format === "leaderboard"
                ? 90
                : format === "horizontal"
                  ? 0
                  : 120,
          minWidth: format === "leaderboard" ? 728 : undefined,
          color: "#A8A29E",
          fontSize: 11,
          fontFamily: "monospace",
          ...style,
        }}
      >
        <span style={{ fontSize: 18 }}>📢</span>
        <span>Ad slot: {slot}</span>
        <span>format: {format}</span>
        <span style={{ opacity: 0.6 }}>
          {consent ? "AdSense not loaded in dev" : "No ad consent yet"}
        </span>
      </div>
    );
  }

  const formatStyle = FORMAT_STYLES[format];
  const formatAttrs = FORMAT_ATTRS[format];

  return (
    <div ref={ref} className={className} style={style}>
      <small>Advertisement</small>
      <ins
        className="adsbygoogle"
        style={{ ...formatStyle, overflow: "hidden" }}
        data-ad-client={ADSENSE_PUBLISHER_ID}
        data-ad-slot={slot}
        {...formatAttrs}
      />
    </div>
  );
}

/**
 * Convenience wrappers for common placements.
 */

/** Full-width responsive banner — good between content sections. */
export function AdBanner({ slot, className }: { slot: string; className?: string }) {
  return (
    <div className={`w-full px-4 py-3 ${className ?? ""}`}>
      <AdUnit slot={slot} format="auto" />
    </div>
  );
}

/** 300×250 rectangle — good in sidebars and footers. */
export function AdRectangle({ slot, className }: { slot: string; className?: string }) {
  return (
    <div className={`flex justify-center py-2 ${className ?? ""}`}>
      <AdUnit slot={slot} format="rectangle" />
    </div>
  );
}

/** In-article native ad — good between paragraphs on landing / blog pages. */
export function AdInArticle({ slot, className }: { slot: string; className?: string }) {
  return (
    <div className={`my-6 ${className ?? ""}`}>
      <AdUnit slot={slot} format="in-article" />
    </div>
  );
}

export default AdUnit;
