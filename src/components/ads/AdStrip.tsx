import { AdUnit } from "@/components/ads/AdUnit";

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
  const height = placement === "panel" ? 60 : placement === "bar" ? 56 : 90;
  return (
    <div
      className={`w-full shrink-0 overflow-hidden border-t border-border/70 bg-secondary/30 ${className}`}
      aria-label="Advertisement"
    >
      <div className="mx-auto flex max-w-5xl items-center justify-center px-3 py-1.5">
        <AdUnit
          slot={slot}
          format="auto"
          style={{ maxHeight: height, width: "100%" }}
          className="w-full"
        />
      </div>
    </div>
  );
}
