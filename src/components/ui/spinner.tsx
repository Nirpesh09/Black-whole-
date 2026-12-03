import { GooeyLoader } from "./gooey-loader";
import { cn } from "@/lib/utils";

// The shared spinner now renders the GooeyLoader — the old lucide spinner
// icon is gone. The gooey artwork is em-based, so the font-size scales the
// whole animation: call sites that used a bigger lucide icon get a
// proportionally bigger goo. The old size/spin classes (h-4, w-4,
// animate-spin, …) described the icon, not the loader, so they are dropped
// here and only the remaining classes (colour, alignment, …) are kept.
const SIZE_CLASS_RE = /^(size|h|w|min-h|min-w)-.+$/;
const SPIN_CLASS_RE = /^animate-spin$/;

function spinnerFontSize(className?: string): number {
  if (!className) return 5;
  for (const token of className.split(/\s+/)) {
    const m = token.match(/^(?:size|h|w)-(\d+(?:\.\d+)?)$/);
    if (m) {
      // Tailwind spacing unit = 4px; the goo reads well at ~35% of the old icon size.
      const px = parseFloat(m[1]) * 4;
      return Math.min(9, Math.max(4, Math.round(px * 0.35)));
    }
  }
  return 5;
}

function Spinner({ className, style, ...props }: React.ComponentProps<"div">) {
  const kept = (className ?? "")
    .split(/\s+/)
    .filter(
      (t) =>
        t &&
        !SIZE_CLASS_RE.test(t) &&
        !SPIN_CLASS_RE.test(t) &&
        !t.startsWith("animate-["),
    )
    .join(" ");
  return (
    <GooeyLoader
      role="status"
      aria-label="Loading"
      className={cn("shrink-0", kept)}
      style={{ fontSize: spinnerFontSize(className), ...style }}
      {...props}
    />
  );
}

export { Spinner };
