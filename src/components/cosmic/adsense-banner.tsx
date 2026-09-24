import { useEffect, useRef } from "react";
import { useAdVisibility } from "@/hooks/use-ad-visibility";

interface AdSenseBannerProps {
  adSlot: string;
  adFormat?: "auto" | "rectangle" | "vertical" | "horizontal";
  className?: string;
  style?: React.CSSProperties;
}

declare global {
  interface Window {
    adsbygoogle: unknown[];
  }
}

export function AdSenseBanner({
  adSlot,
  adFormat = "auto",
  className = "",
  style,
}: AdSenseBannerProps) {
  const ref = useRef<HTMLModElement>(null);
  const pushed = useRef(false);
  const { showAds } = useAdVisibility();

  useEffect(() => {
    if (!showAds || pushed.current) return;
    try {
      pushed.current = true;
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      /* ignore */
    }
  }, [showAds]);

  if (!showAds) return null;

  return (
    <div className={`overflow-hidden ${className}`} style={style}>
      <ins
        ref={ref}
        className="adsbygoogle"
        style={{ display: "block", ...style }}
        data-ad-client="ca-pub-3649936420461243"
        data-ad-slot={adSlot}
        data-ad-format={adFormat}
        data-full-width-responsive="true"
      />
    </div>
  );
}
