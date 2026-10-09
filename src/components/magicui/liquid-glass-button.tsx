// LiquidGlassButton — a frosted-glass pill button: translucent white/10 surface
// with backdrop blur, a 1px light border, an inner top highlight, and a
// refraction sheen that sweeps across on hover.

import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

interface LiquidGlassButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: "sm" | "md" | "lg";
}

const SIZES = {
  sm: "px-4 py-2 text-sm",
  md: "px-6 py-3 text-sm",
  lg: "px-8 py-4 text-base",
} as const;

export function LiquidGlassButton({
  size = "md",
  className,
  children,
  type = "button",
  ...props
}: LiquidGlassButtonProps) {
  return (
    <button
      type={type}
      {...props}
      className={cn(
        "group relative inline-flex cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-full",
        "border border-white/20 bg-white/10 font-semibold text-foreground",
        "shadow-[inset_0_1px_0_rgba(255,255,255,0.25),inset_0_-1px_0_rgba(255,255,255,0.08),0_8px_32px_rgba(0,0,0,0.25)]",
        "backdrop-blur-xl transition-all duration-300",
        "hover:border-white/35 hover:bg-white/15 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_40px_rgba(0,0,0,0.3)]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        "disabled:cursor-not-allowed disabled:opacity-50",
        SIZES[size],
        className,
      )}
    >
      {/* Refraction sheen: sweeps across the glass on hover. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -translate-x-full bg-[linear-gradient(105deg,transparent_40%,rgba(255,255,255,0.35)_50%,transparent_60%)] transition-transform duration-700 ease-out group-hover:translate-x-full motion-reduce:hidden"
      />
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </button>
  );
}
