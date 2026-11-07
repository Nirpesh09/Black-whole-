/**
 * ThinkingIndicator — deliberately plain.
 *
 * The previous version reproduced a nine-dot diagonal sweep with a gradient
 * shimmer on the word "Thinking". It looked busy next to ordinary chat and it
 * rendered on every turn, so the whole page felt noisy. Nothing about the wait
 * is worth that much motion: three quiet dots and one word.
 *
 * `ActivityGrid` keeps its name and props because the build loader and status
 * line depend on it; it now renders the same three-dot pulse at two sizes.
 */

import { cn } from "@/lib/utils";

export function ActivityGrid({
  state = "working",
  size = "sm",
  className,
}: {
  state?: "working" | "idle";
  size?: "sm" | "lg";
  className?: string;
}) {
  const dot = size === "lg" ? "h-1.5 w-1.5" : "h-1 w-1";
  const gap = size === "lg" ? "gap-1.5" : "gap-1";
  // Idle reads calmer: slower pulse, dimmer dots.
  const idle = state === "idle";
  return (
    <span
      className={cn("inline-flex items-center", gap, className)}
      role="status"
      aria-label={idle ? "Idle" : "Working"}
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cn(
            "rounded-full bg-foreground motion-safe:animate-pulse",
            dot,
            idle ? "opacity-25 [animation-duration:2.4s]" : "opacity-70 [animation-duration:1.1s]",
          )}
          style={{ animationDelay: `${i * 160}ms` }}
        />
      ))}
    </span>
  );
}

export function ThinkingIndicator({
  label = "Thinking",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn("flex items-center gap-2 py-1 text-sm text-muted-foreground", className)}
      role="status"
      aria-live="polite"
    >
      <ActivityGrid />
      <span>{label}</span>
    </div>
  );
}
