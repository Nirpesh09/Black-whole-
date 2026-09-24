import { AdUnit } from "@/components/ads/AdUnit";
import { useAdVisibility } from "@/hooks/use-ad-visibility";

/**
 * AdStrip — the quiet, always-present ad slot.
 *
 * Deliberately thin and pinned to the edge of a surface so it never covers
 * content, never floats over the app and never appears inside a chat
 * transcript. Consent is enforced by AdUnit itself.
 */
export function AdStrip({
  slot,
  placement = "inline",
  className = "",
}: {
  slot: string;
  /** inline = under content, panel = footer of a side panel, bar = above a prompt bar */
  placement?: "inline" | "panel" | "bar";
  className?: string;
}) {
  const { showAds } = useAdVisibility();
  if (!showAds) return null;

  // App ads are deliberately locked to a short horizontal strip. AdSense may
  // inject an iframe with a much taller inline height, so every wrapper needs
  // an explicit height and clipping rather than only a max-height.
  const height = placement === "panel" ? 48 : placement === "bar" ? 48 : 56;
  return (
    <div
      className={`relative w-full shrink-0 overflow-hidden border-t border-border/70 bg-secondary/30 [contain:strict] [&_iframe]:!h-full [&_iframe]:!max-h-full [&_iframe]:!min-h-0 [&_iframe]:!w-full [&_ins]:!h-full [&_ins]:!max-h-full [&_ins]:!min-h-0 ${className}`}
      style={{ height, minHeight: height, maxHeight: height, flexBasis: height }}
      aria-label="Advertisement"
    >
      <div className="absolute inset-0 mx-auto flex max-w-5xl items-center justify-center overflow-hidden px-3 py-1">
        <AdUnit
          slot={slot}
          format="horizontal"
          style={{ height: "100%", minHeight: 0, maxHeight: height, overflow: "hidden", width: "100%" }}
          className="h-full w-full overflow-hidden [&_.adsbygoogle]:!h-full [&_.adsbygoogle]:!max-h-full [&_.adsbygoogle]:!min-h-0"
        />
      </div>
    </div>
  );
}
